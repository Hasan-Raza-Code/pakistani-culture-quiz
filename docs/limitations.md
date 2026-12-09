# Known limitations

This document records deliberate scope boundaries and weaknesses that a
reviewer should know about. None of them affect the server-side guarantees for
timing, ownership or scoring; they are listed so the threat model is honest.

## 1. Browser-reported anti-cheat signals are bypassable

Tab switching (`visibilitychange`), fullscreen exit, copy/paste/cut, context
menu, keyboard shortcuts and DevTools heuristics are detected in the browser
and reported to the server. A determined user can:

- suppress or forge the events from the console or an extension,
- disable JavaScript entirely,
- block the `/api/quiz/violation` requests,
- use a second device or a screen reader/OCR tool to read questions.

The server rate-limits, deduplicates (unique `(sessionId, eventId)`) and
counts these events, and it never trusts them for scoring. It cannot prove
that a reported event occurred, nor detect events that were never reported.
DevTools detection is explicitly log-only and should be treated as a
deterrent, not a control.

## 2. In-memory rate limiter

Rate limiting uses token buckets held in a `Map` inside the Node.js process.

- Limits are **per process**. Running multiple instances or a serverless
  deployment multiplies the effective limits.
- Buckets are lost on restart or deploy, briefly resetting quotas.
- The limiter does not coordinate across regions or hosts.
- The client IP is read from `x-forwarded-for`. Behind a proxy that does not
  overwrite this header, a client can spoof it and evade per-IP limits. Deploy
  behind a trusted proxy that sets/sanitises the header.

The limiter is intentionally behind a small interface so it can be replaced
with a shared store (Redis, etc.) without touching route handlers.

## 3. Fullscreen API differences

- iOS Safari does not support the Fullscreen API for arbitrary elements, so
  the fullscreen request is best-effort and the exit monitor is inert there.
- Browsers require a user gesture and may reject the request; failure is
  non-blocking and does not penalise the user.
- Users can exit fullscreen through OS-level controls that may not emit a
  `fullscreenchange` event.

## 4. Guest-only, no accounts or recovery

- Attempts are tied to a signed cookie, not an account. Clearing cookies,
  using private browsing or switching browsers starts from scratch and loses
  access to the previous result.
- There is no password reset, profile, leaderboard or cross-device history.
- The result page is available only to the browser holding the session cookie;
  sharing the URL does not grant access.

## 5. Score summary only

The result dashboard intentionally shows aggregates (score, percentage,
correct/incorrect/unanswered, time taken, violations). It does not expose a
per-question review, the selected options, correct answers or explanations,
because those would leak answer-key data and enable replay across attempts.
Explanations are seeded in the database but are never returned by any API.

## 6. Environment specifics of the reference setup

- The machine also runs a `postgresql-x64-17` Windows service on port 5432
  whose superuser password is unknown. The app therefore uses a separate
  portable cluster on port 5433. This is an environment detail, not an
  application requirement; any PostgreSQL 17 instance works.
- Migrations were authored with Prisma 7, which stores UTC wall-clock values in
  `timestamp(3)` columns. Raw `pg` clients must send ISO-8601 UTC strings for
  date parameters; passing local `Date` objects shifts the deadline by the
  server's UTC offset (Asia/Karachi, +5 h in the reference setup).
- Test servers use fixed ports 3100 (integration) and 3101 (Playwright).
  Free those ports before running the suites.
- `next/font/google` fetches fonts during the build, so a fully offline
  production build can fail. Use a font cache or self-hosted fonts if offline
  builds are required.

## 7. Operational semantics worth documenting

- `POST /api/quiz/start` does not require the CSRF header because no session
  cookie exists yet. It does require an exact `Origin`/`Host` match and refuses
  cross-site creation.
- Violations reported against an already finalized session return `409`
  without inserting audit rows. This keeps the audit table immutable after
  finalization but means late client reports are discarded.
- Expiry is finalized lazily: an expired `ACTIVE` session is transitioned on
  the next read (session fetch, submit or result). If nobody reads it, the row
  stays `ACTIVE` until the next access; its effective status is still expired
  and it cannot be resumed.
- `timeTakenSeconds` is clamped to the quiz duration, so an attempt finalized
  well after its deadline still reports 15:00 rather than a longer wall time.
- The in-memory limiter and audit tables grow with traffic. A production
  deployment should add a scheduled cleanup for old sessions/events.

## 8. Out of scope

- Accounts, OAuth, SSO, email.
- Question randomisation per attempt (a single fixed 20-question bank is used).
- Localisation / RTL layouts beyond English.
- PDF certificates, email delivery, analytics dashboards.
- Horizontal scaling, CI/CD configuration and infrastructure-as-code.
