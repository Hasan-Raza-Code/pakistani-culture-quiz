# API — Pakistani Culture Quiz

Base path: `/api/quiz`. All responses are JSON (`Cache-Control: no-store`). Timestamps are ISO-8601 UTC strings.

## 1. Conventions

### Authentication

Guest session cookie:

```
Set-Cookie: qz_session=<sessionId>.<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600[; Secure]
Set-Cookie: qz_csrf=<random>; Path=/; SameSite=Lax; Max-Age=3600[; Secure]
```

Every endpoint except `start` requires `qz_session`. The session id in the URL/body **and** the token must both validate (see `security.md` §2). Missing, malformed, tampered or mismatched credentials always yield `404 SESSION_NOT_FOUND` (no oracle).

### CSRF

- `POST /start`: exact `Origin`/`Host` match required; CSRF header not required (no session exists yet).
- All other POSTs: exact `Origin`/`Host` match **and** header `x-quiz-csrf` equal to the `qz_csrf` cookie.
- Failures: `403 BAD_ORIGIN`, `403 CSRF_FAILED`.

### Validation

Zod `.strict()` objects. Unknown keys are rejected with `400 VALIDATION_ERROR`:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request body",
             "details": [{ "path": ["selectedOption"], "message": "Expected 0, 1, 2 or 3" }] } }
```

### Errors

| HTTP | Codes |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 403 | `BAD_ORIGIN`, `CSRF_FAILED` |
| 404 | `SESSION_NOT_FOUND`, `QUESTION_NOT_FOUND`, `QUIZ_NOT_AVAILABLE` |
| 409 | `SESSION_EXPIRED`, `SESSION_FINALIZED`, `SESSION_ACTIVE`, `DUPLICATE_SUBMISSION` |
| 429 | `RATE_LIMITED` (+ `Retry-After` seconds) |
| 500 | `INTERNAL_ERROR` (no stack, production) |

### Rate limits

| Endpoint | Key | Limit |
|---|---|---|
| `start` | IP | 5/min, 30/h |
| `session` | session | 120/min |
| `answer` | session | 90/min |
| `violation` | session | 30/min (burst 5) |
| `submit` | session | 5/min |
| `result` | session | 30/min |

429 body: `{ "error": { "code": "RATE_LIMITED", "message": "Too many requests. Try again in 12s.", "retryAfter": 12 } }`.

---

## 2. POST `/api/quiz/start`

Creates an attempt, or resumes the browser's unexpired ACTIVE attempt.

**Request**

```json
{ "acceptRules": true }
```

**Behaviour**

1. Validate body; `acceptRules` must be `true`.
2. Load active quiz (`isActive: true`, ordered). If absent → `404 QUIZ_NOT_AVAILABLE`.
3. If `qz_session` token validates and session is `ACTIVE` and `expiresAt > now` → return **200** with `resumed: true` (no writes, timer untouched).
4. Otherwise create `QuizSession`:
   - `token = base64url(32 bytes)`, `tokenHash = sha256(token)`
   - `startedAt = now`, `expiresAt = now + durationSeconds`
   - `fingerprint = sha256(ip + userAgent + SESSION_PEPPER)`
5. Set `qz_session` + `qz_csrf` cookies.
6. Return **201** session payload (same shape as `GET /session/[id]` with `resumed: false`).

**Success 201/200**

```json
{
  "sessionId": "cm…",
  "resumed": false,
  "status": "ACTIVE",
  "startedAt": "2026-12-08T10:00:00.000Z",
  "expiresAt": "2026-12-08T10:15:00.000Z",
  "serverNow": "2026-12-08T10:00:00.120Z",
  "durationSeconds": 900,
  "totalQuestions": 20,
  "marksPerQuestion": 5,
  "passingScore": 50,
  "violationCount": 0,
  "tabSwitchCount": 0,
  "fullscreenExitCount": 0,
  "remainingTabSwitches": 2,
  "remainingFullscreenExits": 2,
  "capabilities": { "fullscreen": true },
  "questions": [
    { "id": "cm…", "order": 1, "category": "HISTORY",
      "questionText": "In which year did Pakistan gain independence?",
      "options": ["1945", "1946", "1947", "1948"] }
  ],
  "answers": {}
}
```

**Errors:** 400, 404, 429, 500.

---

## 3. GET `/api/quiz/session/[id]`

Resume payload for the quiz page.

**Behaviour**

1. `requireSession(id)` → ownership + token check.
2. `ensureFinalized(session)` → if `ACTIVE` and `now > expiresAt`, finalize as `EXPIRED`.
3. If `ACTIVE`: return questions + saved answers (`answers` map, `answeredCount`).
4. If final: return a **terminal payload** — no `questions`, no `answers`:

```json
{
  "sessionId": "cm…", "status": "EXPIRED", "serverNow": "…",
  "submittedAt": "…", "resultUrl": "/result/cm…"
}
```

**Success 200.** **Errors:** 404, 429, 500.

Safety: the query never selects `correctAnswer`, `explanation`, or `isCorrect`.

---

## 4. POST `/api/quiz/answer`

Autosaves one answer. Idempotent upsert per `(sessionId, questionId)`.

**Request**

```json
{ "questionId": "cm…", "selectedOption": 2 }
```

**Behaviour**

1. CSRF + ownership.
2. `ensureFinalized`; if expired → `409 SESSION_EXPIRED`.
3. If `status !== ACTIVE` → `409 SESSION_FINALIZED`.
4. Validate question belongs to this quiz and wasn't already answered after a status change.
5. Upsert `QuizAnswer` with `isCorrect = selectedOption === question.correctAnswer` (evaluated in the same query scope; value never returned).
6. Increment `updatedAt` semantics only via `answeredAt`.

**Success 200**

```json
{ "ok": true, "savedAt": "2026-12-08T10:03:11.000Z", "answeredCount": 7 }
```

**Errors:** 400, 403, 404 (`QUESTION_NOT_FOUND`), 409, 429, 500.

---

## 5. POST `/api/quiz/violation`

Records a security event and applies the violation policy.

**Request**

```json
{
  "eventId": "8c1a8f4e-6f8b-4a0e-9d43-1b2f0f0f9a11",
  "type": "TAB_SWITCH",
  "metadata": { "hidden": true }
}
```

`type` ∈ `TAB_SWITCH | FULLSCREEN_EXIT | COPY | PASTE | CUT | CONTEXT_MENU | DEVTOOLS_SHORTCUT | DEVTOOLS_HEURISTIC | DRAG | SELECT | NETWORK_OFFLINE | NETWORK_ONLINE`. `metadata` is optional, flat primitives, ≤ 1024 bytes serialized.

**Behaviour (single transaction)**

1. CSRF + ownership.
2. If session not `ACTIVE` → still attempt insert for audit (ignore unique conflicts), then `409 SESSION_FINALIZED` with current counters.
3. Insert `SecurityEvent`; on `eventId` conflict return the current counters unchanged (idempotent, `duplicate: true`).
4. Increment `violationCount`; increment `tabSwitchCount`/`fullscreenExitCount` when applicable.
5. If the incremented type counter reaches 2 → set `status = INVALIDATED`, `submittedAt = now`, `score = 0`.
6. Return authoritative counters.

**Success 200**

```json
{
  "status": "ACTIVE",
  "duplicate": false,
  "violationCount": 1,
  "tabSwitchCount": 1,
  "fullscreenExitCount": 0,
  "remainingTabSwitches": 1,
  "remainingFullscreenExits": 2,
  "invalidated": false,
  "serverNow": "2026-12-08T10:04:00.000Z"
}
```

On invalidation: `status: "INVALIDATED"`, `invalidated: true`, `tabSwitchCount: 2`. The UI must treat `status` as final and stop listeners.

**Errors:** 400, 403, 404, 409, 429, 500.

---

## 6. POST `/api/quiz/submit`

Finalizes the attempt and returns the result aggregate. Called by the submit dialog and by the client timer at zero.

**Request**

```json
{ "reason": "user" }
```

`reason` ∈ `user | timeout` (audit only; does not change scoring).

**Behaviour**

1. CSRF + ownership.
2. Atomic `updateMany({ where: { id, status: 'ACTIVE' }, data: { status, submittedAt } })` where `status = now > expiresAt ? 'EXPIRED' : 'SUBMITTED'`.
3. `count === 0` → re-read:
   - already final → `409 DUPLICATE_SUBMISSION` with `{ resultUrl }`
4. Compute aggregates from `QuizAnswer` rows (`isCorrect` only counts answers saved before `expiresAt`; writes after expiry are impossible).
5. Persist `score`; return payload.

**Success 200**

```json
{
  "sessionId": "cm…",
  "status": "SUBMITTED",
  "score": 65,
  "percentage": 65,
  "correct": 13,
  "incorrect": 5,
  "unanswered": 2,
  "totalQuestions": 20,
  "marksPerQuestion": 5,
  "passingScore": 50,
  "passed": true,
  "timeTakenSeconds": 512,
  "startedAt": "…",
  "submittedAt": "…",
  "expiresAt": "…",
  "resultUrl": "/result/cm…"
}
```

Invalidated sessions return zeros (`status: "INVALIDATED"`, `score: 0`, `passed: false`, `correct: 0`) with `invalidated: true`; the UI shows no pass badge. Auto-submit at deadline returns `EXPIRED` with the score earned up to the deadline.

**Errors:** 400, 403, 404, 409, 429, 500.

---

## 7. GET `/api/quiz/result/[id]`

Read-only aggregate for the result page. Optional; the server component uses the same service function directly.

**Success 200**

```json
{
  "sessionId": "cm…",
  "status": "SUBMITTED",
  "score": 65, "percentage": 65, "passed": true,
  "correct": 13, "incorrect": 5, "unanswered": 2,
  "totalQuestions": 20, "marksPerQuestion": 5, "passingScore": 50,
  "timeTakenSeconds": 512,
  "startedAt": "…", "submittedAt": "…", "expiresAt": "…",
  "violationCount": 1
}
```

- `ACTIVE` (not expired) → `409 SESSION_ACTIVE` with `{ quizUrl: "/quiz" }`.
- Expired ACTIVE is finalized first, then returned as `EXPIRED`.
- No question-level correctness, no explanations, ever.

**Errors:** 404, 409, 429, 500.

---

## 8. GET `/api/health`

Unauthenticated, read-only deployment probe. Runs three checks and returns
`200` only when all pass, otherwise `503`. It never returns connection strings,
secret values or raw database messages.

**Healthy 200**

```json
{
  "status": "ok",
  "checks": {
    "env": { "ok": true },
    "database": { "ok": true },
    "quiz": { "ok": true, "activeQuizzes": 1, "questions": 20 }
  }
}
```

**Degraded 503 (examples)**

```json
{
  "status": "degraded",
  "checks": {
    "env": { "ok": false, "missing": ["DATABASE_URL", "SESSION_PEPPER"] },
    "database": { "ok": false, "category": "error" },
    "quiz": { "ok": false }
  }
}
```

```json
{
  "status": "degraded",
  "checks": {
    "env": { "ok": true },
    "database": { "ok": false, "code": "P1001", "category": "unreachable" },
    "quiz": { "ok": false }
  }
}
```

- `env` reports only variable names (`DATABASE_URL`, `SESSION_PEPPER`) and
  whether the pepper is long enough.
- `database` runs `SELECT 1`; `category` is `unreachable`, `tls`, `schema` or
  `error`, with the Prisma `code` when present.
- `quiz` counts active quizzes and questions (empty database → `ok: false`).
- Rate-limited by the shared `result` policy.

**Errors:** 429, 500.

---

## 9. Test Fixtures and Helpers

- `POST /api/quiz/start` accepts an internal-only test header? **No.** Tests use real cookies.
- Expiry tests mutate `expiresAt` directly through Prisma (test-only DB client), never through the API.
- Rate-limit tests set `RATE_LIMIT_PRESET=test` (higher limits) except the dedicated 429 test, which uses `default`.
- A cookie jar helper stores `qz_session` and `qz_csrf` across requests and can deliberately corrupt the token.

## 10. Endpoint Checklist (definition of done)

- [ ] Zod schema strict; unknown fields rejected
- [ ] Rate limit policy attached
- [ ] Origin/CSRF enforced where required
- [ ] Ownership via `requireSession`
- [ ] Expiry/finalization check
- [ ] Response built from whitelist only
- [ ] `Cache-Control: no-store`
- [ ] Typed error codes; no internals leaked
- [ ] Integration test covers success + at least two failure modes
