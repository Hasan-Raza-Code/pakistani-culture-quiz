# Overview — Pakistani Culture Quiz

- **Status:** Approved for implementation
- **Version:** 1.0
- **Date:** 2026-12-08

## 1. Purpose

A production-quality, secure online quiz that tests knowledge of Pakistani culture: history, food, traditions, places, languages, festivals and national symbols. The product must look premium and heritage-inspired, behave correctly under adversarial input, and make every security-relevant decision on the server.

This document is the anchor for all other specs. When documents conflict, this one wins for scope, `security.md` wins for security rules, and `api.md` wins for wire formats.

## 2. Product Summary

| Attribute | Value |
|---|---|
| Questions | Exactly 20, single-choice (A–D) |
| Marks per question | 5 |
| Maximum score | 100 |
| Passing score | 50 (50%) |
| Duration | 15 minutes (900 seconds), server-controlled |
| Attempts | Unlimited retakes; each attempt is an independent session |
| Accounts | None. Guest-only via signed HttpOnly session cookie |
| Result detail | Aggregate summary only (score, %, correct, incorrect, unanswered, time, pass/fail) |
| Answer keys | Stored server-side only; never sent to the browser, never in client bundles |
| Platform | Next.js 16 App Router, TypeScript strict, PostgreSQL + Prisma 7 |

## 3. Goals

1. Deliver the four required pages (Landing, Rules, Quiz, Result) with complete, non-dead UI states.
2. Enforce the timer, scoring, authorization and duplicate-submission rules **entirely server-side**.
3. Implement the multi-layer anti-cheating system required by the brief, with an honest boundary between deterrence and enforcement.
4. Keep the correct answer and explanation columns out of every public response and every client bundle.
5. Meet WCAG-minded usability basics: keyboard navigation, visible focus, `aria-live` timer, contrast-checked palette.
6. Work well on desktop, laptop, tablet and mobile (≥ 320 px wide).
7. Ship with SDD documentation, migrations, a seed script, automated tests and a README.

## 4. Non-Goals

- User registration, login, profiles or cross-device attempt history.
- Admin CMS. Question content is seeded from a versioned script; changes require a migration/seed update.
- Per-question answer review or explanations on the result page (locked decision: summary only).
- Guaranteed blocking of browser DevTools or of any client-side observation. Not technically possible; the product deters and logs.
- Multi-tenant or multi-quiz support. The schema is quiz-scoped, but only one active quiz is seeded.
- Native mobile apps or offline-first quiz play. Offline behaviour is limited to preserving already-saved answers.

## 5. Personas

| Persona | Need | Design implication |
|---|---|---|
| Curious visitor | Understand the challenge quickly | Landing page states question count, time, marks, pass mark and security expectations above the fold |
| Quiz taker | Finish 20 questions without losing work | Autosave per answer, palette of answered/unanswered, timer that survives refresh |
| Honest-but-distracted user | Understand why the app warns them | Clear, non-accusatory warning modal on first violation; explicit "final warning" messaging |
| Adversary | Read answers, forge score, extend time, replay, access another result | Server-side keys, token-bound sessions, server clock, atomic submit, ownership checks |
| Evaluator/reviewer | Verify claims | Specs, tests, security test matrix, README verification steps |

## 6. User Journey

```
Landing (/)
  └─ Start Quiz → Rules (/rules)
        └─ Accept rules + request fullscreen → POST /api/quiz/start
              └─ Quiz (/quiz)
                    ├─ answer → POST /api/quiz/answer (autosave)
                    ├─ violation → POST /api/quiz/violation
                    ├─ timer hits 0 → POST /api/quiz/submit (auto)
                    └─ Submit → confirm dialog → POST /api/quiz/submit
                          └─ Result (/result/[id])
                                └─ Retake → /rules (new session)
```

A refresh during the quiz re-reads `GET /api/quiz/session/[id]`; the countdown is derived from `expiresAt` and server time, so no time is restored.

## 7. Scoring Model

- `correct` = answers whose `selectedOption` equals the question's `correctAnswer`, where the answer row exists and the session was finalized on or before the deadline.
- `incorrect` = answered rows where `selectedOption` is present and differs from the key.
- `unanswered` = 20 − (correct + incorrect).
- `score = correct × 5`; `percentage = score`; `passed = score >= 50`.
- Invalidated attempts: `score = 0`, `passed = false`, all answer rows retained for audit.
- Expired attempts: scored from answers saved before `expiresAt`.

## 8. Success Criteria (Definition of Done)

1. All functional requirements in `requirements.md` are implemented and demonstrably tested.
2. `tsc --noEmit`, `eslint .`, `vitest run`, and `playwright test` pass locally.
3. `next build` succeeds with Turbopack.
4. No public HTTP response or client bundle contains `correctAnswer`, `explanation`, or pre-submission correctness data.
5. A session ID without its matching cookie token cannot read, answer, or submit (verified by test).
6. The 15-minute timer cannot be reset by refresh, clock change, or page close (verified by test using a manipulated DB timestamp).
7. README lets a new developer install PostgreSQL, migrate, seed, run, and test in under 15 minutes.

## 9. Glossary

| Term | Meaning |
|---|---|
| Session | One quiz attempt, identified by `QuizSession.id` |
| Token | 32-byte random secret bound to a session, stored as SHA-256 hash |
| Final state | `SUBMITTED`, `EXPIRED`, or `INVALIDATED`; no further mutations allowed |
| Violation | A logged security event; only tab-switch and fullscreen-exit are invalidating |
| Lazy finalization | Server-side transition of an expired `ACTIVE` session on next access |
| Server-only field | Column excluded from every public projection (`correctAnswer`, `explanation`, `isCorrect`) |

## 10. Constraints

- Must run on Windows 11 with Node 26; `npm.ps1` is blocked by execution policy, so docs use `npm.cmd`.
- PostgreSQL 17 is installed locally by the project setup; app connects with a non-superuser role.
- Prisma 7 is ESM-only: `package.json` has `"type": "module"`, the client is generated to `lib/generated/prisma`, and a `PrismaPg` driver adapter is required.
- Next.js 16: Turbopack builds, async request APIs, `proxy.ts` (not `middleware.ts`), ESLint run directly (no `next lint`).
- No paid third-party services. Rate limiting is in-process.
