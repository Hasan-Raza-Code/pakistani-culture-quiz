# Testing — Pakistani Culture Quiz

## 1. Strategy

Three layers, each with a clear job:

| Layer | Tool | Scope | Needs DB |
|---|---|---|---|
| Unit | Vitest (node) | Pure logic: scoring, timer math, violation policy, token hashing, Zod schemas, formatters, rate-limit buckets | No |
| API integration | Vitest (node, `fetch`) | Real route handlers behind a running Next server, real Postgres, real cookies | Yes |
| E2E | Playwright | Browser flows, responsive layout, anti-cheat UI states, refresh persistence | Yes |

No component-testing library is added; the E2E layer covers interaction and the unit layer covers logic. This keeps dependencies minimal without losing coverage of the required behaviours.

## 2. Test Database

- Dedicated database `pakistan_culture_quiz_test` (same `quiz_app` role).
- `tests/helpers/global-setup.ts` runs `prisma migrate deploy` and the seed once, then spawns the real Next.js server on port **3100** with `RATE_LIMIT_PRESET=default`.
- `.env.test` (gitignored) holds `TEST_DATABASE_URL`, `SESSION_PEPPER`, and `RATE_LIMIT_PRESET=test`.
- Shared fixtures live in `tests/helpers/api.ts` (cookie-aware HTTP client), `db.ts` (raw `pg` helpers, expiry shifting) and `quiz.ts` (start/answer helpers). The Playwright suite keeps its own cookie/session helpers in `tests/e2e/helpers.ts` and truncates attempts in its global setup.
- If no test DB is reachable, the suite **fails with an actionable message** (it does not silently skip, because security tests are the point).

## 3. Mandated Scenarios → Concrete Tests

| # | Required scenario | Test | Layer |
|---|---|---|---|
| 1 | Quiz starts successfully | `start.spec.ts` → 201, cookies set, 900 s window | API |
| 2 | Exactly 20 questions load | `session.spec.ts` → `questions.length === 20`, unique orders 1–20 | API |
| 3 | Each question has four options | `session.spec.ts` → every `options.length === 4`, distinct | API |
| 4 | Correct answers stay server-side | `leakage.spec.ts` → recursive key scan + bundle canary scan | API + build |
| 5 | Refresh cannot reset timer | `timer.spec.ts` → same `expiresAt` after reload; start returns `resumed: true` | API + E2E |
| 6 | Tab-switch violations recorded | `violation.spec.ts` → event row + counters | API |
| 7 | Repeated violations invalidate | `violation.spec.ts` → 2× TAB_SWITCH → INVALIDATED; answer blocked | API |
| 8 | Fullscreen exit detected | `violation.spec.ts` + E2E mock of `fullscreenchange` | API + E2E |
| 9 | Duplicate submissions rejected | `submit.spec.ts` → second POST 409 `DUPLICATE_SUBMISSION` | API |
| 10 | Wrong session IDs rejected | `authz.spec.ts` → unknown id, foreign token, tampered token → 404 | API |
| 11 | Expired sessions cannot submit/answer | `timer.spec.ts` → answer 409, submit returns EXPIRED with earned score | API |
| 12 | Server calculates correct score | `scoring.spec.ts` → known answer pattern → exact score/counts | Unit + API |
| 13 | Result not accessible to unauthorized users | `authz.spec.ts` → result page/API 404 for other token | API + E2E |
| 14 | Mobile interface works | `mobile.spec.ts` (Pixel 7 viewport) → quiz flow, palette stacked below the card, no horizontal scroll | E2E |

## 4. Unit Tests

| File | Assertions |
|---|---|
| `scoring.test.ts` | 0/20 → 0 fail; 10/20 → 50 pass (boundary); 9 correct → 45 fail; 20/20 → 100; unanswered vs incorrect counts; invalidated → zeros; time clamp at 0 and at `expiresAt` |
| `violations.test.ts` | Each event type maps to correct counters; 1st tab → warning, 2nd → invalidate; copy never invalidates; heuristic never invalidates; idempotent duplicate returns unchanged |
| `token.test.ts` | 32-byte token, hash stable, timing-safe compare true/false, malformed cookie parsing |
| `validation.test.ts` | Strict schemas reject extra keys, out-of-range option, non-UUID event id, oversized metadata |
| `rate-limit.test.ts` | Bucket refill math, burst rejection, `Retry-After` derived, sweep removes stale keys |
| `question-bank.test.ts` | Exactly 20 questions, 4 distinct options each, category distribution, non-empty explanations |
| `format.test.ts` | `mm:ss` formatting (900 → 15:00, 59 → 00:59, 0 → 00:00), percentage rounding |

## 5. API Integration Tests

| File | Covers |
|---|---|
| `start.spec.ts` | accepts rules, creates session, sets HttpOnly/Lax cookie, resume behaviour, rejects `acceptRules: false`, rejects unknown fields, refuses when quiz inactive |
| `session.spec.ts` | 20 questions with 4 options, no key fields, saved answers map, terminal payload after submit, 404 on foreign cookie |
| `answer.spec.ts` | save, update same question (single row), invalid question, option 4 rejected, after expiry → 409, after submission → 409 |
| `violation.spec.ts` | counters, dedupe by eventId, first/second tab switch, fullscreen pair, copy/paste logged only, terminal session 409 |
| `submit.spec.ts` | score math, duplicate 409, timeout → EXPIRED, client-sent `score` rejected by strict schema, invalidated zeros |
| `authz.spec.ts` | no cookie, wrong token, tampered token, foreign session id, result of another session |
| `result.spec.ts` | aggregates only, no question data, ACTIVE → 409, EXPIRED finalizes first |
| `csrf.spec.ts` | bad origin, missing header, mismatched cookie |
| `rate-limit.spec.ts` | 6th start → 429 with Retry-After; violation burst |
| `leakage.spec.ts` | scans every 2xx JSON body for forbidden keys and for answer/explanation substrings |

## 6. E2E Tests (Playwright)

| File | Flow |
|---|---|
| `landing.spec.ts` | hero stats, CTA → rules, rules list has 10 items, checkbox gates start |
| `quiz-flow.spec.ts` | start → answer 20 → palette state → submit dialog → result score matches fixture |
| `refresh.spec.ts` | answer 5, reload, answers persist, timer not reset |
| `timer.spec.ts` | fixture session with 5 s expiry → auto-submit overlay → result `EXPIRED` |
| `violation.spec.ts` | dispatch `visibilitychange` with a stubbed `document.hidden` → warning; second → invalidated overlay; result shows invalidated |
| `mobile.spec.ts` | Pixel 7 viewport: no horizontal overflow, palette reachable below the card, options ≥ 44 px tall |
| `a11y.spec.ts` | skip link, focus ring on option, dialog focus trap, timer live region |

Playwright runs against `next dev` on port **3101** with `RATE_LIMIT_PRESET=e2e`, a dedicated test database and `reuseExistingServer: false`. The global setup applies migrations, reseeds and truncates attempts/events before each run. Desktop uses Desktop Chrome; `mobile.spec.ts` uses a Pixel 7 profile. Production behaviour (`next build && next start`) is verified separately as a build smoke test.

## 7. Security Bypass Attempts (explicit tests)

1. Read the session response with DevTools-style raw fetch → keys absent (SEC-1).
2. Submit `{ score: 100 }` or `{ status: 'SUBMITTED' }` → 400 validation error.
3. Replay the same submit 3× → one 200, two 409.
4. Use a valid session id with a different/empty cookie → 404.
5. Answer question ids from another quiz → 404.
6. Fire 2 tab-switch events with the same `eventId` → one increment.
7. Fire 2 tab-switch events with different ids → invalidated, further answer 409.
8. Call an endpoint after `expiresAt` → 409, no answer row created.
9. Cross-origin POST with `Origin: https://evil.test` → 403.
10. Grep `.next/static` for explanation canary → absent.
11. Instantiate `PrismaClient` in a client component build? Verified by `server-only` import guard: `lib/db.ts` imports `server-only`; build fails if imported client-side.
12. Refresh at T+10 min → same `expiresAt`; refresh at T+16 min → expired result, no resume.

## 8. Quality Gates and Commands

```powershell
npm.cmd run typecheck      # tsc --noEmit
npm.cmd run lint           # eslint .
npm.cmd run test:unit      # vitest run --config vitest.config.ts
npm.cmd run test:api       # vitest run --config vitest.integration.config.ts
npm.cmd run test:e2e       # playwright test
npm.cmd run build          # next build (Turbopack)
```

Exit criteria: all green, plus manual checks at 360/768/1024/1440 px and a Lighthouse accessibility pass on `/` and `/quiz`.

## 9. Traceability

Each FR in `requirements.md` must appear in at least one test name or assertion, either directly (e.g. `FR-2.13 timer`) or via a comment tag. The implementation plan tracks this per task. Unmapped must-have requirements block completion.

## 10. Known Test Limitations

- Page Visibility cannot be toggled by Playwright directly; tests stub `document.hidden` via `addInitScript` and dispatch the event, which exercises the same handler.
- Fullscreen is unavailable in headless Chromium by default; tests call the handler paths directly and assert capability degradation.
- Real DevTools cannot be opened by automation; shortcut blocking is tested by dispatching `keydown` and asserting `defaultPrevented`.
- In-memory limiter state is not shared across processes; tests pin a single server instance.
