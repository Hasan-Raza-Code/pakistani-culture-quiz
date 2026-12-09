# Verification record

Commands were run from the repository root on Windows (PowerShell) using
`npm.cmd` / `npx.cmd`. Results below are from the final working tree.

## Environment

| Item | Value |
| --- | --- |
| OS | Windows 11 (win32) |
| Node.js | 26.13.0 |
| Next.js | 16.5.1 (App Router, Turbopack) |
| React | 19.3.1 |
| Prisma | 7.10.1 (`@prisma/adapter-pg`) |
| PostgreSQL | 17.12, portable cluster on `localhost:5433` |
| Test DB | `pakistan_culture_quiz_test` |
| Playwright | Chromium (Chrome for Testing), Desktop Chrome + Pixel 7 |

Integration tests run the app on port **3100** with `RATE_LIMIT_PRESET=default`.
Playwright runs the app on port **3101** with `RATE_LIMIT_PRESET=e2e` and a
dedicated test database.

## Quality gates

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | Pass — no TypeScript errors |
| `npm.cmd run lint` | Pass — no ESLint findings |
| `npm.cmd run test:unit` | Pass — **7 files, 56 tests** |
| `npm.cmd run test:api` | Pass — **12 files, 59 tests** |
| `npx.cmd playwright test` | Pass — **22 tests** (20 desktop + 2 mobile, 1 worker) |
| `npm.cmd run build` | Pass — compiled, TypeScript-checked, 10 routes emitted |
| Production smoke (below) | Pass — hydration OK, no console/page errors |

## Test breakdown

### Unit (Vitest)

`tests/unit/`: `format`, `question-bank`, `rate-limit`, `scoring`, `token`,
`validation`, `violations`.

Highlights:

- Pass boundary: 10/20 correct = 50 marks → pass; 9/20 = 45 → fail.
- Invalidated attempts score zero; time is clamped to the 900 s window.
- 20 questions, four distinct options each, correct category distribution
  (History 4, Food 3, Culture 4, Places 3, Languages 2, Festivals 2,
  Symbols 2).
- Strict Zod schemas reject extra keys and out-of-range options.
- Timing-safe token comparison and malformed-cookie handling.

### API integration (Vitest + real server + PostgreSQL)

`tests/integration/`: `answer`, `authz`, `csrf`, `health`, `leakage`,
`rate-limit`, `result`, `session`, `start`, `submit`, `timer`, `violation`.

Highlights:

- `start` returns 201 with `HttpOnly`/`SameSite=Lax` cookies and a 900 s window;
  a second start resumes (`resumed: true`) without moving the deadline.
- Every session response contains 20 questions × 4 options and no
  `correctAnswer`, `explanation` or `isCorrect` keys.
- 2 × `TAB_SWITCH` and 2 × `FULLSCREEN_EXIT` invalidate; copy/context-menu and
  DevTools shortcuts log without invalidating; `(sessionId, eventId)` dedupes.
- Duplicate submit → `409 DUPLICATE_SUBMISSION`; expired submit finalizes as
  `EXPIRED` and keeps earned marks; invalidated submit returns zeroed
  aggregates.
- Unknown/tampered/foreign session credentials → `404 SESSION_NOT_FOUND`.
- Bad origin / missing or mismatched CSRF header → `403`.
- Start limiter returns `429` with `Retry-After` on the sixth request from one
  IP in a minute.
- Leakage scan inspects every 2xx JSON body for forbidden keys and answer text.
- `/api/health` returns `200` only when env, `SELECT 1` and a seeded active quiz
  all pass; it returns variable names and Prisma codes, never secret values.

### End-to-end (Playwright)

| Spec | Coverage |
| --- | --- |
| `landing.spec.ts` | Hero, 20-question stat, CTA → rules, 10 rules, gated start, 404s, result URL without cookie → 404 |
| `quiz-flow.spec.ts` | One-question-at-a-time, previous/next, saved answer, confirm dialog (unanswered count), server score, no answer leak, replay blocked |
| `refresh.spec.ts` | Saved answers and running timer survive reload; `/quiz` without session → `/rules` |
| `timer.spec.ts` | Deadline auto-submits as `EXPIRED` with 15:00; expired attempt cannot resume; countdown ticks |
| `violation.spec.ts` | First tab switch warns, second invalidates and redirects; repeated fullscreen exit invalidates; copy/context-menu blocked and logged; F12 intercepted and logged |
| `a11y.spec.ts` | Skip link first, labelled checkbox/rules gate, labelled radiogroup, progressbar, timer live region, keyboard option selection, result H1 |
| `mobile.spec.ts` (Pixel 7) | No horizontal overflow on landing/rules/quiz, options tappable, palette below the card, dialog usable |

Result: **22 passed**.

## Production build and CSP smoke test

`npm.cmd run build` emits all routes as dynamic (`ƒ`), including `/`, `/quiz`
and `/rules`. This is required for nonce-based CSP: statically prerendered
pages cannot receive a per-request nonce, and with `'strict-dynamic'` the
un-nonced bootstrap scripts are blocked, breaking hydration.

The smoke test served the production build with `next start -p 3200` and ran a
real browser flow: landing → rules → accept → start → answer → submit → result.

Observed:

| Check | Result |
| --- | --- |
| `Content-Security-Policy` header present with per-request nonce | Pass |
| All `<script>` tags carry the matching nonce (13/13) | Pass |
| No CSP / console errors | Pass |
| No uncaught page errors | Pass |
| Hydration and client interactivity | Pass |
| Full quiz submission and result render | Pass |

The smoke test then truncated the attempt/answer/event tables in the
development database so the seeded state is clean.

> Note: `next/font/google` downloads fonts at build time. The reference build
> had network access; an offline build needs a font cache or self-hosted fonts.

### Build without secrets (Vercel parity)

A build machine has no database or runtime secrets at build time. Verified by
temporarily hiding `.env` and unsetting `DATABASE_URL` / `SESSION_PEPPER`:

```powershell
Move-Item .env .env.__buildcheck
Remove-Item Env:\DATABASE_URL, Env:\SESSION_PEPPER -ErrorAction SilentlyContinue
npm.cmd run build        # exit 0, all routes emitted as ƒ
```

`lib/env.ts` substitutes build-only placeholders while
`NEXT_PHASE=phase-production-build`, and `lib/db.ts` defers creating the
Prisma/pg client until first use, so "collect page data" no longer evaluates
the connection string. Outside the build phase the same module still throws
`Invalid server environment: …` on the first access, which is what a
misconfigured deployment surfaces at request time.

## Mandated scenario traceability

| # | Scenario | Where verified |
| --- | --- | --- |
| 1 | Quiz starts successfully | `start.spec.ts`, `quiz-flow.spec.ts` |
| 2 | Exactly 20 questions | `session.spec.ts`, `question-bank.test.ts` |
| 3 | Four options per question | `session.spec.ts`, `question-bank.test.ts` |
| 4 | Correct answers stay server-side | `leakage.spec.ts`, `quiz-flow.spec.ts`, build smoke |
| 5 | Refresh cannot reset the timer | `timer.spec.ts` (API + E2E), `refresh.spec.ts` |
| 6 | Tab-switch violations recorded | `violation.spec.ts` (API + E2E) |
| 7 | Repeated violations invalidate | `violation.spec.ts` (API + E2E) |
| 8 | Fullscreen exit detected | `violation.spec.ts` (API + E2E) |
| 9 | Duplicate submissions rejected | `submit.spec.ts` |
| 10 | Wrong sessions rejected | `authz.spec.ts` |
| 11 | Expired attempts cannot answer/submit | `timer.spec.ts`, `submit.spec.ts` |
| 12 | Server computes the score | `scoring.test.ts`, `submit.spec.ts` |
| 13 | Results are not exposed to others | `authz.spec.ts`, `landing.spec.ts` |
| 14 | Mobile interface works | `mobile.spec.ts` |

## Documented deviations from the specs

These are recorded here so the specs and the code stay reconcilable:

1. **Mobile palette** stacks below the question card instead of opening in a
   sheet. Updated in `specs/ui-ux.md` and `specs/testing.md`.
2. **Playwright server** uses `next dev` on port 3101 rather than
   `next build && next start`; the production build is verified separately by
   the smoke test above. Updated in `specs/testing.md`.
3. **`POST /api/quiz/start`** does not send or require a CSRF token because no
   session cookie exists yet; it still enforces an exact `Origin`/`Host` match.
4. **Violations against a finalized session** return `409` without inserting
   audit rows, keeping the audit trail immutable after submission.
5. **IP-based start limit** uses `x-forwarded-for`. In local tests each
   `ApiClient` sends a unique value; production must sit behind a trusted proxy
   that overwrites the header (see `docs/limitations.md`).
6. **Database port** is 5433 in the reference environment due to an unrelated
   system PostgreSQL service on 5432; any PostgreSQL 17 instance works.

## Reproduce

```powershell
npm.cmd install
npm.cmd run db:deploy
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run test:api
npx.cmd playwright test
npm.cmd run build
```

Prerequisites: PostgreSQL 17 reachable, `.env` and `.env.test` populated
(`TEST_DATABASE_URL` pointing at a dedicated test database), and Playwright
Chromium installed (`npx.cmd playwright install chromium`).
