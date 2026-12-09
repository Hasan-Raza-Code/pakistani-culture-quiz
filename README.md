# Pakistani Culture Quiz

A production-quality, server-authoritative culture quiz built with Next.js 16, TypeScript, Prisma 7 and PostgreSQL 17. Visitors answer 20 multiple-choice questions in 15 minutes; timing, scoring and answer validity are enforced on the server.

- 20 questions × 5 marks = 100 marks, pass mark 50.
- One question at a time with previous/next navigation, progress palette and confirmation dialog.
- Server-side deadline (`startedAt` / `expiresAt`) that survives refresh, navigation and browser restarts.
- Correct answers and explanations never reach the browser.
- Multi-layer anti-cheat with a tamper-resistant audit trail.
- Responsive, accessible UI (desktop and mobile) in an emerald/gold palette.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, async request APIs) |
| Language | TypeScript 6, strict mode |
| UI | Tailwind CSS 4, Radix UI primitives, Lucide icons, Framer Motion |
| Data | Prisma 7 + `@prisma/adapter-pg`, PostgreSQL 17 |
| Validation | Zod 4 |
| Unit/integration tests | Vitest 5 |
| End-to-end tests | Playwright 1.65 (Chromium, desktop + Pixel 7) |

## Requirements

- Node.js 22+ and npm.
- PostgreSQL 17 reachable over TCP.
- Windows note: run scripts with `npm.cmd` / `npx.cmd` (PowerShell execution policy blocks the `.ps1` shims).

## Quick start

```powershell
# 1. Install dependencies (runs prisma generate)
npm.cmd install

# 2. Create the databases and role (as a PostgreSQL superuser)
#    psql -U postgres -c "CREATE ROLE quiz_app LOGIN PASSWORD '...';"
#    psql -U postgres -c "CREATE DATABASE pakistan_culture_quiz OWNER quiz_app;"
#    psql -U postgres -c "CREATE DATABASE pakistan_culture_quiz_test OWNER quiz_app;"

# 3. Configure environment
Copy-Item .env.example .env
#    Edit DATABASE_URL, TEST_DATABASE_URL and SESSION_PEPPER

# 4. Apply the schema and seed the question bank
npm.cmd run db:deploy
npm.cmd run db:seed

# 5. Run the app
npm.cmd run dev
# http://localhost:3000
```

### Local PostgreSQL 17 on port 5433

The reference environment runs a portable PostgreSQL 17.12 cluster alongside an
unrelated system service on 5432. If you reproduce that setup:

```powershell
$pg   = "$env:LOCALAPPDATA\pgsql\17\pgsql"
$data = "$env:LOCALAPPDATA\pgsql\17\data"
$log  = "$env:LOCALAPPDATA\pgsql\17\server.log"

& "$pg\bin\pg_ctl.exe" -D $data -l $log -o "-p 5433" -w start
& "$pg\bin\pg_isready.exe" -h localhost -p 5433
```

Point `DATABASE_URL` and `TEST_DATABASE_URL` at `localhost:5433`. The role used
by the app needs `CREATEDB` only when running `prisma migrate dev` (shadow
database); production deployments can use `prisma migrate deploy`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Application database connection string. |
| `TEST_DATABASE_URL` | tests | Separate database used by integration and E2E suites. |
| `SESSION_PEPPER` | yes | ≥32-character secret mixed into session fingerprints. Rotating it invalidates all sessions. |
| `NEXT_PUBLIC_APP_URL` | no | Canonical app URL used in metadata. |
| `RATE_LIMIT_PRESET` | no | `default`, `test` or `e2e`. Raised limits are intended for tests only. |

Generate a pepper with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Deploying to Vercel

`next build` does not need real secrets: server modules fall back to build-only
placeholders during the Next.js build phase, so a clone with no `.env` still
compiles. Every request path still validates the environment strictly at
runtime, so the deployed app fails fast (with an explicit error) if the
dashboard variables are missing rather than silently misbehaving.

1. Create a hosted PostgreSQL database (Neon, Supabase, Vercel Postgres, …).
   Serverless runtimes open many short-lived connections, so prefer the
   provider's pooled connection string and keep it as `DATABASE_URL`.
2. Add these variables in **Project → Settings → Environment Variables** for
   both Production and Preview:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Pooled PostgreSQL connection string. |
   | `SESSION_PEPPER` | 32+ character random secret (see command above). |
   | `NEXT_PUBLIC_APP_URL` | Canonical URL, e.g. `https://<project>.vercel.app`. |

   Leave `RATE_LIMIT_PRESET` unset (or `default`) — raised presets are for tests.
3. Create the schema and seed content against the hosted database from your
   machine (migrations and seed are not run during the Vercel build):

   ```powershell
   $env:DATABASE_URL = "postgresql://…"
   npm.cmd run db:deploy
   npm.cmd run db:seed
   ```

4. Deploy (push to `main`, or `vercel --prod`). No build-time database access
   is required, so migrations may also be run after the first deploy.
5. Open `https://<project>.vercel.app/api/health`. It must return `200` with
   `checks.env`, `checks.database` and `checks.quiz` all `ok`. If it returns
   `503`, the failing check tells you whether env vars, connectivity or the
   migration/seed step is missing; it never prints secret values.

Rotating `SESSION_PEPPER` invalidates every in-flight session and cookie, which
is the intended way to force all guests to restart.

## Scripts

| Script | Description |
| --- | --- |
| `npm.cmd run dev` | Start the dev server (generates the Prisma client first). |
| `npm.cmd run build` | Production build (generates the Prisma client first). |
| `npm.cmd run start` | Serve the production build. |
| `npm.cmd run lint` | ESLint (Next.js flat config). |
| `npm.cmd run typecheck` | `tsc --noEmit`. |
| `npm.cmd run test` | Unit + integration suites. |
| `npm.cmd run test:unit` | Vitest unit tests. |
| `npm.cmd run test:api` | Vitest integration tests against the running test database. |
| `npm.cmd run test:e2e` | Playwright end-to-end suite (starts its own server on port 3101). |
| `npm.cmd run db:deploy` | Apply committed migrations. |
| `npm.cmd run db:migrate` | Create/apply a development migration. |
| `npm.cmd run db:seed` | Idempotently seed the quiz and 20 questions. |
| `npm.cmd run db:reset` | Drop, migrate and reseed the database. |
| `npm.cmd run db:studio` | Open Prisma Studio. |

## API

All endpoints are JSON and send `Cache-Control: no-store`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/quiz/start` | Create or resume an attempt. |
| `GET` | `/api/quiz/session/[id]` | Fetch the whitelisted session state. |
| `POST` | `/api/quiz/answer` | Save/overwrite one answer. |
| `POST` | `/api/quiz/violation` | Record a security event. |
| `POST` | `/api/quiz/submit` | Finalize and score the attempt. |
| `GET` | `/api/quiz/result/[id]` | Read the result summary. |
| `GET` | `/api/health` | Deployment probe: env, database, seeded quiz. |

Full request/response contracts, status codes and rate limits live in
[`specs/api.md`](specs/api.md). OpenAPI-style examples are not generated.

## Security model (summary)

- **Guest session:** `qz_session = "<sessionId>.<token>"` cookie is `HttpOnly`,
  `SameSite=Lax`, `Secure` in production, 1-hour lifetime. Only
  `sha256(token)` is stored. Every request checks both the id and the token
  with a timing-safe comparison; failures return the same `404` (no oracle).
- **Server authority:** the client never receives `correctAnswer`,
  `explanation` or per-question correctness. Submission is scored from the
  database, and duplicate submissions are rejected atomically (`409`).
- **CSRF:** `POST /start` requires an exact `Origin`/`Host` match. All other
  mutations require both the origin check and a double-submit
  `x-quiz-csrf` header matching the `qz_csrf` cookie.
- **Validation:** Zod `.strict()` schemas reject unknown keys.
- **Rate limiting:** token-bucket limiter per IP/session with `Retry-After`.
  It is in-memory, so it is per-process; see
  [`docs/limitations.md`](docs/limitations.md).
- **Headers/CSP:** nonce-based Content Security Policy and hardening headers
  are applied in [`proxy.ts`](proxy.ts).
- **Audit trail:** `SecurityEvent` rows use unique `(sessionId, eventId)` keys
  so retries cannot inflate counters.
- **Violations:** two tab switches or two fullscreen exits invalidate the
  attempt. Copy/paste/cut/context-menu/DevTools shortcuts are blocked and
  logged. DevTools heuristics are log-only.

Anti-cheat signals sourced from the browser (visibility, fullscreen,
shortcuts, heuristics) are best-effort and bypassable by a determined user.
The hard guarantees are server-side timing, ownership and scoring. See
[`specs/security.md`](specs/security.md).

## Testing

```powershell
npm.cmd run test:unit        # 56 tests / 7 files
npm.cmd run test:api         # 57 tests / 11 files (needs PostgreSQL)
npm.cmd run test:e2e         # Playwright, desktop + mobile
```

- Unit tests cover scoring, violations, validation, token handling and the
  question bank.
- Integration tests boot the real Next.js server on port **3100** against
  `TEST_DATABASE_URL`, apply migrations, reseed, and exercise the API including
  auth, CSRF, expiry, duplicate submission and rate limiting.
- Playwright starts a dev server on port **3101** with `RATE_LIMIT_PRESET=e2e`
  and truncates attempts between runs.
- Both harnesses require `TEST_DATABASE_URL` to point at a dedicated database;
  never point it at production data.

Expected results for the reference environment are recorded in
[`docs/verification.md`](docs/verification.md).

### Test database setup

```powershell
psql -U postgres -c "CREATE DATABASE pakistan_culture_quiz_test OWNER quiz_app;"
$env:DATABASE_URL = "postgresql://quiz_app:...@localhost:5433/pakistan_culture_quiz_test?schema=public"
npm.cmd run db:deploy
npm.cmd run db:seed
```

## Project structure

```
app/                 App Router pages and API routes
  api/quiz/          start, session, answer, violation, submit, result
  quiz/              quiz interface
  result/[id]/       result dashboard
  rules/             rules + accept gate
components/          brand, landing, rules, quiz and result UI
lib/                 db, env, auth, validation, security and quiz services
prisma/              schema, migration, question bank, seed
proxy.ts             CSP nonce + security headers
specs/               spec-driven design documents
docs/                verification evidence and known limitations
tests/               unit, integration and e2e suites
```

## Documentation

- [Overview](specs/overview.md)
- [Requirements](specs/requirements.md)
- [Security](specs/security.md)
- [Architecture](specs/architecture.md)
- [Database](specs/database.md)
- [API](specs/api.md)
- [UI/UX](specs/ui-ux.md)
- [Testing](specs/testing.md)
- [Implementation plan](specs/implementation-plan.md)
- [Verification record](docs/verification.md)
- [Known limitations](docs/limitations.md)
