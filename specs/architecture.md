# Architecture — Pakistani Culture Quiz

## 1. Stack (pinned)

| Layer | Choice | Version | Notes |
|---|---|---|---|
| Framework | Next.js App Router | 16.5.1 | Turbopack build, async request APIs |
| UI runtime | React | 19.3.1 | Client components only where interaction lives |
| Language | TypeScript | 5.x, `strict` | `noUncheckedIndexedAccess` on |
| Styling | Tailwind CSS | 4.3.5 | CSS-first tokens in `app/globals.css` |
| Components | shadcn/ui (Radix primitives) | current | Button, Card, Dialog, Progress, Badge, Checkbox, Tooltip |
| Icons | lucide-react | current | No icon fonts |
| Motion | framer-motion | 15 | Entrance + modal transitions only, respects `prefers-reduced-motion` |
| ORM | Prisma + `@prisma/adapter-pg` | 7.10.1 | ESM, generated client at `lib/generated/prisma` |
| DB | PostgreSQL | 17 (local) | Non-superuser role `quiz_app` |
| Validation | Zod | 4.6.7 | Strict schemas, shared types inferred |
| Unit/integration | Vitest | 5.1.2 | Node environment |
| E2E | Playwright | 1.65.2 | Chromium + mobile viewport projects |
| Lint | ESLint 9 + eslint-config-next | 16.5.1 | Flat config, run directly |

## 2. Rendering Strategy

| Route | Type | Why |
|---|---|---|
| `/` | Server component (static) | Content only; no session |
| `/rules` | Server shell + client start panel | Fullscreen must be requested from a user gesture |
| `/quiz` | Server shell → client quiz engine | All quiz interaction is client-side; data fetched from API |
| `/result/[id]` | Dynamic server component | Reads cookie + DB, calls `notFound()` for non-owners |
| APIs | Node runtime route handlers | Prisma requires Node |

The quiz is intentionally **not** streamed with answers in RSC payload; it fetches from `/api/quiz/session/[id]` after mount so the payload is uniformly authorized and cache-controlled.

## 3. Directory Layout

```
app/
  layout.tsx                 fonts, metadata, global shell
  globals.css                Tailwind v4 @theme tokens, patterns, utilities
  page.tsx                   Landing
  rules/page.tsx             Rules + accept + start
  quiz/page.tsx              Quiz shell (client engine)
  result/[id]/page.tsx       Result (server-guarded)
  not-found.tsx
  api/quiz/
    start/route.ts
    session/[id]/route.ts
    answer/route.ts
    violation/route.ts
    submit/route.ts
    result/[id]/route.ts
components/
  ui/                        shadcn primitives (button, card, dialog, progress, badge, checkbox, alert)
  brand/                     Logo, HeritagePattern, PageHeader
  landing/                   Hero, StatCard, SecurityNotes
  quiz/                      QuizEngine, QuestionCard, OptionButton, Timer, QuestionPalette, SubmitDialog, ViolationDialog, QuizSkeleton
  result/                    ScoreRing, ResultSummary, StatusBanner
  providers/                 ToastProvider (if needed), ReducedMotion
lib/
  db.ts                      PrismaClient singleton + PrismaPg adapter
  env.ts                     Zod-validated server env
  auth/session.ts            token mint/hash/compare, cookie helpers, guard
  quiz/quiz-config.ts        load active quiz + counts
  quiz/session-payload.ts    whitelist payload builders (session + result)
  quiz/finalize.ts           lazy finalization, scoring, submit transaction
  quiz/scoring.ts            pure functions (unit-tested)
  quiz/violations.ts         policy evaluation
  security/rate-limit.ts     token bucket store + endpoint policies
  security/csrf.ts           origin check + double-submit
  security/log.ts            structured security logging
  api/respond.ts             json helpers + error envelope + handler wrapper
  validation.ts              all Zod schemas
  utils.ts                   cn(), formatters (mm:ss, percent)
prisma/
  schema.prisma
  seed.ts
  migrations/
proxy.ts                     CSP nonce, security headers, request id
prisma.config.ts             Prisma 7 config (dotenv, schema, migrations, seed)
next.config.ts               typedRoutes, serverExternalPackages if needed
tests/
  unit/*.test.ts
  integration/*.test.ts
  e2e/*.spec.ts
  helpers/                   test-db reset, seeded fixtures, cookie jar
specs/
```

## 4. Module Contracts

### `lib/db.ts`
Creates one `PrismaPg` adapter with `{ connectionString, connectionTimeoutMillis: 5000 }` and a `PrismaClient` on `globalThis` in development to survive HMR. No query helpers with secrets.

### `lib/auth/session.ts`
```ts
type SessionIdentity = { sessionId: string; token: string };
mintSessionToken(): { token: string; tokenHash: string }
hashToken(token: string): string
readSessionCookie(): Promise<SessionIdentity | null>
setSessionCookie(id, token): Promise<void>
clearSessionCookie(): Promise<void>
requireSession(sessionIdFromRequest: string): Promise<{
  session: QuizSessionWithQuiz; token: string;
}>  // throws ApiError(404|409) — timing-safe compare
assertOwnership(sessionId): Promise<QuizSession>
```
All API routes go through `requireSession`; no route reads a session by id alone.

### `lib/quiz/finalize.ts`
```ts
ensureFinalized(sessionId): Promise<QuizSession>   // ACTIVE + expired → EXPIRED + score
finalizeSubmission(sessionId, reason: 'user' | 'timeout'): Promise<SubmitResult>
```
`finalizeSubmission` performs:
1. `updateMany({ where: { id, status: 'ACTIVE' }, data: { submittedAt, status } })`
2. If `count === 0` → re-read; throw `409 DUPLICATE_SUBMISSION` (final) or `409 SESSION_FINALIZED`.
3. Count answers, compute score from DB keys in one query (`select: { isCorrect: true }`).
4. Persist `score`; return aggregate.

### `lib/quiz/session-payload.ts`
Single source of client-visible data. Explicit object literals, no spread of Prisma rows. Session payload:
```json
{
  "sessionId": "…", "status": "ACTIVE",
  "startedAt": "…", "expiresAt": "…", "serverNow": "…",
  "durationSeconds": 900, "totalQuestions": 20, "marksPerQuestion": 5,
  "violationCount": 0, "tabSwitchCount": 0, "fullscreenExitCount": 0,
  "remainingTabSwitches": 2, "remainingFullscreenExits": 2,
  "capabilities": { "fullscreen": true },
  "questions": [{ "id": "…", "order": 1, "category": "HISTORY",
                  "questionText": "…", "options": ["…","…","…","…"] }],
  "answers": { "<questionId>": 2 }
}
```
Final statuses return a terminal payload (`status`, timestamps, `result` aggregate) with **no questions**.

### `lib/quiz/scoring.ts` (pure)
```ts
computeScore(isCorrectFlags: boolean[], marksPerQuestion: number, passingScore: number):
  { correct, incorrect, unanswered, score, percentage, passed }
computeTimeTaken(startedAt, submittedAt, expiresAt): number  // clamped seconds
```
Invalidated sessions bypass this and return zeroed aggregates.

### `lib/security/violations.ts` (pure policy + transactional apply)
`evaluateViolation(current, type)` returns `{ nextStatus, increments }`; the caller applies it inside a transaction with `status = ACTIVE` guard. Unit-tested independently of the DB.

## 5. Session State Machine

```
          start (new)                  submit / timeout
   ∅ ─────────────────► ACTIVE ──────────────────────► SUBMITTED
                          │  │
            2× tab switch │  │ 2× fullscreen exit     submit after deadline
                          ▼  ▼                            ▼
                     INVALIDATED                       EXPIRED
                          │                              │
                          └──────── terminal ────────────┘
```

- `ACTIVE → ACTIVE` on answer save / non-invalidating violation.
- Any terminal state rejects answer/violation writes with 409; session reads return a terminal payload.
- `POST /start` with a valid ACTIVE cookie returns that session (`resumed: true`).

## 6. Request Pipeline

```
Request
  → proxy.ts: nonce, CSP + headers, request id (x-request-id)
  → route handler wrapper (lib/api/respond.ts)
      1. rate limit
      2. CSRF/origin (POST only)
      3. Zod parse (strict)
      4. requireSession + ownership
      5. ensureFinalized
      6. state guard
      7. business logic (Prisma transaction)
      8. whitelist response mapping
      9. no-store headers
  → ApiError → { error: { code, message, details? } } (+ Retry-After on 429)
```

Error codes: `VALIDATION_ERROR`, `RATE_LIMITED`, `BAD_ORIGIN`, `CSRF_FAILED`, `SESSION_NOT_FOUND`, `SESSION_EXPIRED`, `SESSION_FINALIZED`, `DUPLICATE_SUBMISSION`, `QUESTION_NOT_FOUND`, `NOT_FOUND`, `INTERNAL_ERROR`.

## 7. Client Quiz Engine

`components/quiz/QuizEngine.tsx` (`"use client"`):

State: `phase: 'loading' | 'active' | 'submitting' | 'warning' | 'finalized' | 'error'`, `payload`, `currentIndex`, `pendingAnswers` (Map), `countdownMs`, `violationMessage`.

- On mount: `GET session` → if final, redirect to `/result/[id]`.
- Timer: `requestAnimationFrame`/1 s interval computing from `expiresAt - (serverNow + performance.now() offset)`; at ≤ 0 calls submit with `reason: 'timeout'`; shows "Time is up" overlay.
- Answer selection: optimistic UI + `POST answer`; failures queue in `localStorage` (`quiz:pending:<id>`) and retry on `online`.
- Violations: listeners registered only in `active` phase; each posts with a `crypto.randomUUID()` event id; server response drives modal/invalidation.
- Submit: dialog → `POST submit` → router push to `/result/[id]`.
- Accessibility: radio group semantics (`role="radiogroup"`, arrow keys), live region for timer and violation banner, focus trap in dialogs.

## 8. Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://quiz_app:…@localhost:5432/pakistan_culture_quiz?schema=public` |
| `SESSION_PEPPER` | yes | HMAC/pepper for fingerprint hashing (≥32 chars) |
| `NEXT_PUBLIC_APP_URL` | no | Absolute URL for metadata/README links |
| `NODE_ENV` | framework | `production` enables Secure cookies + strict CSP |

`lib/env.ts` validates with Zod at import time and throws a readable error if any required value is missing.

## 9. Architectural Decisions

| # | Decision | Rationale |
|---|---|---|
| AD-1 | Cookie token instead of NextAuth | Guest-only scope; no auth provider dependency; smaller attack surface |
| AD-2 | Fetch quiz via API, not RSC props | One authorization path for all quiz data; easier cache control and testing |
| AD-3 | Autosave every answer | Meets "network disconnect preserves answers"; enables correct scoring at expiry |
| AD-4 | Lazy finalization instead of cron | Serverless-friendly, no background worker, deterministic on next access |
| AD-5 | Start resumes ACTIVE session | Prevents timer reset by restarting and session farming |
| AD-6 | Result = aggregates only | Locked product decision; removes the largest answer-key leak vector |
| AD-7 | In-memory rate limiter behind interface | Zero external services; documented single-instance limit |
| AD-8 | `options String[]` in Postgres | Native array preserves order and is validated by seed + Zod |
| AD-9 | Correct answer as integer index | Avoids letter/index mismatch bugs; never leaves the server |
| AD-10 | Generated Prisma client gitignored | Prisma 7 output is build artifact; `postinstall` regenerates |
