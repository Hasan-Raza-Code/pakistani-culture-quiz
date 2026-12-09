# Implementation Plan — Pakistani Culture Quiz

Rules: complete tasks in order unless a dependency says otherwise. Each task ends with its checks. No task is "done" until its acceptance criteria and tests pass. Report at the end of each task.

---

## Task 1 — Project bootstrap and database provisioning

**Objective:** Runnable Next.js 16 + TypeScript strict skeleton connected to local PostgreSQL 17.

**Files:** `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.gitignore`, `.env.example`, `.env`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `prisma.config.ts`, `lib/env.ts`, `lib/db.ts`, `prisma/schema.prisma`

**Steps:**
1. `git init` (done), `.gitignore` (node_modules, .next, .env*, lib/generated, test-results, playwright-report).
2. Install pinned dependencies (next 16.5.1, react 19.3.1, tailwind 4.3.5, prisma 7.10.1 + adapter-pg + pg, zod 4.6.7, lucide-react, framer-motion, radix primitives, cva, clsx, tailwind-merge; dev: typescript, types, eslint 9, eslint-config-next, vitest, playwright, tsx, dotenv, @tailwindcss/postcss).
3. Install PostgreSQL 17 via winget (UAC), create `quiz_app` role + `pakistan_culture_quiz` DB, write `.env`.
4. Next config, Tailwind v4 globals, env validation, Prisma singleton with `PrismaPg` (5 s timeout), `server-only` import.

**Dependencies:** none.

**Expected output:** `npm.cmd run dev` serves a placeholder page; `prisma validate` passes.

**Acceptance:** app builds and starts; `DATABASE_URL` connects (`SELECT 1` via Prisma); `.env` is untracked; `tsc --noEmit` clean.

**Tests:** manual start; `typecheck`.

---

## Task 2 — Schema, migration, seed

**Objective:** Exact data model and verified 20-question bank.

**Files:** `prisma/schema.prisma`, `prisma/migrations/*`, `prisma/seed.ts`, `tests/unit/question-bank.test.ts`

**Dependencies:** Task 1.

**Steps:** enums + 5 models per `database.md`; migration; idempotent seed with validation (20 items, distribution, 4 distinct options, index range, unique text); npm scripts `db:migrate`, `db:generate`, `db:seed`, `db:reset`.

**Acceptance:** clean DB → migrate + seed gives 1 quiz, 20 questions, counts 4/3/4/3/2/2/2; correct answers match `database.md` §5; unique constraints present.

**Tests:** seed-content unit test run against seeded DB (read-only) and pure fixture validation.

---

## Task 3 — Design system and shared UI

**Objective:** Tokens, fonts, primitives, brand shell used by all pages.

**Files:** `app/globals.css`, `app/layout.tsx`, `components/ui/*`, `components/brand/*`, `lib/utils.ts`

**Dependencies:** Task 1.

**Steps:** `@theme` tokens; Fraunces + Inter via `next/font`; Button/Card/Dialog/Progress/Badge/Checkbox/Alert/Skeleton; BrandMark; HeritagePattern SVG; reduced-motion provider; focus styles.

**Acceptance:** style guide route or landing preview renders all primitives; contrast tokens as specified; no inline hex outside tokens.

**Tests:** visual check; `lint`; `typecheck`; axe quick pass in E2E later.

---

## Task 4 — Landing and Rules pages

**Files:** `app/page.tsx`, `app/rules/page.tsx`, `components/landing/*`, `components/rules/StartPanel.tsx`

**Dependencies:** Task 3.

**Steps:** hero + stat strip + security notes + how-it-works + CTA; rules list of 10; acceptance checkbox; start panel that requests fullscreen in the click handler, then POSTs start, handles loading/error, routes to `/quiz`.

**Acceptance:** all FR-2.1–FR-2.8; start button gated by checkbox; fullscreen failure non-blocking; responsive at 360/768/1024/1440.

**Tests:** `landing.spec.ts`; manual responsive pass.

---

## Task 5 — Session core and start/session endpoints

**Objective:** Secure identity, cookies, start/resume, session read.

**Files:** `lib/auth/session.ts`, `lib/quiz/quiz-config.ts`, `lib/quiz/session-payload.ts`, `lib/quiz/finalize.ts` (expiry path), `lib/api/respond.ts`, `lib/validation.ts`, `lib/security/{rate-limit,csrf,log}.ts`, `app/api/quiz/start/route.ts`, `app/api/quiz/session/[id]/route.ts`, `proxy.ts`

**Dependencies:** Tasks 2, 3.

**Steps:** token mint/hash/timing-safe compare; cookie helpers; `requireSession`; start (resume logic, cookies, fingerprint); session GET with lazy finalization; rate limiter; CSRF/origin; error envelope; CSP nonce in proxy.

**Acceptance:** start 201 + cookies; resume 200 same id; foreign/tampered token 404; 20 questions with no key fields; expiry finalizes; headers present.

**Tests:** `start.spec.ts`, `session.spec.ts`, `authz.spec.ts` (partial), `leakage.spec.ts` (partial), `session-token.test.ts`, `validation.test.ts`.

---

## Task 6 — Quiz interface

**Objective:** Complete single-question quiz engine with autosave, palette, timer, submit.

**Files:** `app/quiz/page.tsx`, `components/quiz/*`, `app/result/[id]/page.tsx` (stub), `lib/utils.ts` additions

**Dependencies:** Task 5, Task 4.

**Steps:** fetch/resume; question card + option radiogroup; prev/next bounds; palette drawer on mobile; progress; server-offset countdown with auto-submit; autosave + offline queue; submit dialog; loading/skeleton/error states; result redirect on terminal payload.

**Acceptance:** FR-2.9–FR-2.17; refresh preserves answers and remaining time; keyboard operational; no correctness hints in DOM.

**Tests:** `quiz-flow.spec.ts`, `refresh.spec.ts`, `mobile.spec.ts`, `format.test.ts`, unit scoring where used client-side.

---

## Task 7 — Anti-cheating layer

**Objective:** Client deterrence + authoritative server policy.

**Files:** `lib/security/violations.ts`, `components/quiz/hooks/{useVisibility,useFullscreen,useClipboardGuard,useShortcutGuard}.ts`, `components/quiz/ViolationDialog.tsx`, `app/api/quiz/violation/route.ts`

**Dependencies:** Task 6.

**Steps:** visibility/fullscreen/clipboard/context-menu/shortcut listeners active only in `active` phase; UUID event ids; devtools heuristic log-only; server transaction with idempotency; warning → invalidation flow; listener teardown on final.

**Acceptance:** FR-5.1–FR-5.12, FR-5.14; counters and status responses; duplicate events ignored; copy never invalidates.

**Tests:** `violation.test.ts`, `violation.spec.ts` (API + E2E).

---

## Task 8 — Answer, submit, result endpoints

**Files:** `app/api/quiz/answer/route.ts`, `app/api/quiz/submit/route.ts`, `app/api/quiz/result/[id]/route.ts`, `lib/quiz/scoring.ts`, `lib/quiz/finalize.ts` (complete), `lib/quiz/result-service.ts`

**Dependencies:** Task 5; Task 6 for UI wiring.

**Steps:** answer upsert with server-side `isCorrect`; atomic submit with duplicate detection; aggregate builder; result service shared by API and server page; invalidated zeros.

**Acceptance:** FR-4.1–FR-4.8, FR-6.7; exact score math; second submit 409; expiry path; no question data in result.

**Tests:** `answer.spec.ts`, `submit.spec.ts`, `result.spec.ts`, `scoring.test.ts`, `leakage.spec.ts`.

---

## Task 9 — Result dashboard

**Files:** `app/result/[id]/page.tsx`, `components/result/*`, `app/not-found.tsx`

**Dependencies:** Task 8, Task 3.

**Steps:** server-guarded fetch via cookie; four status presentations; score ring; stat grid; retake/home; no review section.

**Acceptance:** FR-2.18–FR-2.21; unauthorized → not found; responsive; score animation respects reduced motion.

**Tests:** E2E result assertions; `authz.spec.ts` (result access); `a11y.spec.ts`.

---

## Task 10 — Security hardening pass

**Objective:** Close gaps found by adversarial review.

**Files:** `proxy.ts`, `next.config.ts`, `lib/api/respond.ts`, `lib/security/*`, `app/api/**`

**Steps:** verify CSP nonce actually applied to Next scripts; add missing headers; ensure `no-store`; production error redaction; rate-limit sweep; strict schemas audit; `server-only` boundaries; cookie flags in prod; log hygiene.

**Acceptance:** SEC-1–SEC-14 matrix passes; manual header inspection; `grep` for `$queryRaw` empty; `next build` output contains no canary.

**Tests:** `csrf.spec.ts`, `rate-limit.spec.ts`, `leakage.spec.ts` bundle scan, manual `curl`-style header check.

---

## Task 11 — Full automated suite

**Files:** `tests/**`, `vitest.config.ts`, `playwright.config.ts`, `tests/helpers/*`, `.env.test`

**Dependencies:** Tasks 1–10.

**Steps:** test DB + global setup; cookie jar helper; fixture builders; all unit/API/E2E files; wire npm scripts.

**Acceptance:** `test:unit`, `test:api`, `test:e2e` all pass from a clean checkout minus DB provisioning; flake-free on two consecutive runs.

**Tests:** the suite itself; coverage report reviewed (logic modules ≥ 90% lines).

---

## Task 12 — Documentation and release verification

**Files:** `README.md`, `.env.example`, `specs/api.md` (final sync), `docs/verification.md`, `docs/limitations.md`

**Steps:** install/run/test/deploy instructions for Windows and Vercel; env table; DB provisioning incl. fallback; verification matrix mapping FR → test → evidence; limitations from `security.md` §9; screenshots optional.

**Acceptance:** a second developer can go from clone to running app using only the README; every unmet requirement is documented with rationale; all quality gates green.

**Tests:** `typecheck`, `lint`, `test:*`, `build`; manual smoke on production build.

---

## Task 13 — Final QA and report

**Steps:** full clean run (`db:reset` → seed → build → start → suites); responsive screenshots at four widths; adversarial checklist replay; dependency audit; final summary of what works, what is deterrence-only, and known limits.

**Acceptance:** Definition of Done in `overview.md` §8 satisfied; no critical/high issues open.

---

## Dependency Graph

```
T1 → T2 → T5 → T6 → T7 → T8 → T9
  └→ T3 → T4 ┘         └────────┘
T10 after T8/T9
T11 after T1–T10
T12 after T11
T13 last
```

## Reporting Format (after each task)

1. What changed (files, key decisions).
2. Checks run + results (`typecheck`, `lint`, relevant tests).
3. Acceptance criteria status (met / partial + reason).
4. Deviations from spec (must be explicit) and next task.
