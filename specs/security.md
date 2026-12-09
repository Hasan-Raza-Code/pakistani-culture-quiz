# Security — Pakistani Culture Quiz

> **Honesty clause.** Browser-side controls (tab visibility, fullscreen, clipboard, DevTools detection) are *deterrence and logging*. A determined user with full control of their browser can skip them. Every **hard guarantee** in this product — answer confidentiality, timer, scoring, authorization, duplicate prevention — is enforced on the server. The UI must never claim that DevTools or Inspect Element can be blocked.

## 1. Assets and Threats

| Asset | Threat | Impact | Control (server unless noted) |
|---|---|---|---|
| Correct answers (`Question.correctAnswer`) | Scraping API, reading JS bundle, DOM inspection | Trivial 100% score | Column never selected in public queries; explicit response mapping; bundle scan test; no review page |
| Explanations | Same | Hint leakage | Server-only, never serialized |
| Score / pass status | Client-calculated score, forged submit body | Fake pass | Score derived from DB rows at finalization; client fields rejected |
| Session | ID guessing/enumeration, session fixation | Answer/steal another attempt | 32-byte token, SHA-256 hash stored, cookie-bound; `id + token` required |
| Session timer | Clock change, refresh, replay of start | Extra time | `startedAt`/`expiresAt` server-set; every request checks DB time; start is idempotent-resume |
| Result | IDOR on `/result/[id]` | Privacy breach | Ownership check via cookie token; 404 for non-owners |
| Submission | Double submit, replay | Inconsistent score/status | Atomic conditional `ACTIVE → SUBMITTED`; second attempt → 409 |
| API availability | Flooding answer/violation endpoints | DoS, log spam | Per-IP + per-session token buckets; violation idempotency |
| Content integrity | Forged violation to invalidate someone else | Griefing | Violations require that session's token; ids are unguessable |
| Cross-site request | CSRF on POST | State change for logged-in browser | `SameSite=Lax` + exact Origin/Host check + double-submit CSRF header/cookie |

Out of scope: physical access, malicious browser extensions, compromised server, DNS/TLS attacks on the host, and users creating their own second browser profile (they can always retake).

## 2. Session and Token Design

```
token        = base64url(randomBytes(32))            // 256-bit
tokenHash    = sha256(token)                          // stored in QuizSession.tokenHash (unique)
cookie value = `${sessionId}.${token}`
cookie attrs = HttpOnly; SameSite=Lax; Path=/; Max-Age=3600; Secure (production only)
```

Verification on every request:

1. Parse cookie; require exactly two dot-separated parts.
2. `sha256(token)` compared to `session.tokenHash` using `crypto.timingSafeEqual` on equal-length buffers.
3. Path/body `sessionId` must equal cookie `sessionId` (no cross-session access).
4. Session must exist, belong to the active quiz, and be in a state that allows the operation.

Failure responses do not distinguish "wrong token" from "unknown session": both return `404 SESSION_NOT_FOUND` to avoid an oracle. A valid token on a final session returns `409 SESSION_FINALIZED`.

Additionally, `fingerprint = sha256(ip + userAgent + SESSION_PEPPER)` is stored for abuse analytics only. It is **never** used to deny access (mobile networks change IPs).

## 3. Timer Model

- `expiresAt = startedAt + quiz.durationSeconds`, computed in one write at start.
- Clock source is `new Date()` on the server at query time (DB `now()` for defaults).
- Client receives `serverNow`, `startedAt`, `expiresAt`; it renders `expiresAt − (serverNow + elapsedSinceResponse)`.
- Any request after `expiresAt` on an `ACTIVE` session triggers **lazy finalization**: `EXPIRED`, score computed from saved answers, `submittedAt = expiresAt`.
- `POST /answer` after expiry → finalize + `409 SESSION_EXPIRED`; answer is not persisted.
- `POST /submit` after expiry finalizes as `EXPIRED` (score counts answers saved in time) and returns the result — this is the normal auto-submit path.
- Refresh cannot reset time because start returns the existing ACTIVE session and never rewrites timestamps.

## 4. Answer Confidentiality Pipeline

1. Prisma `select`/`omit` mapping in `lib/quiz/session-payload.ts` is the only place the client payload is built. It whitelists: `id`, `order`, `questionText`, `category`, `options`.
2. `isCorrect` is written to `QuizAnswer` at save time but never selected for client responses.
3. Result responses are aggregates only; they never include `questionId` correctness pairs.
4. Test gate: fetch every public endpoint during an active session and recursively assert no key matches `/correct|explanation|isCorrect/i`.
5. Build-time gate: scan `.next/static` output for a canary string from a seeded answer's explanation.

## 5. Authentication / Authorization Matrix

| Endpoint | Cookie token required | Ownership required | Allowed states |
|---|---|---|---|
| `POST /api/quiz/start` | No (creates) | n/a | n/a |
| `GET /api/quiz/session/[id]` | Yes | Yes | ACTIVE, or final (returns terminal view) |
| `POST /api/quiz/answer` | Yes | Yes | ACTIVE only, before expiry |
| `POST /api/quiz/violation` | Yes | Yes | ACTIVE only |
| `POST /api/quiz/submit` | Yes | Yes | ACTIVE (finalizes); final → 409 |
| `GET /api/quiz/result/[id]` | Yes | Yes | final states only; ACTIVE → 409 |

`/result/[id]` page uses the same guard in a server component; non-owners get `notFound()`.

## 6. Violation Policy (authoritative)

Event types: `TAB_SWITCH`, `FULLSCREEN_EXIT`, `COPY`, `PASTE`, `CUT`, `CONTEXT_MENU`, `DEVTOOLS_SHORTCUT`, `DEVTOOLS_HEURISTIC`, `DRAG`, `SELECT`, `NETWORK_OFFLINE`, `NETWORK_ONLINE`.

| Event | Counter | First occurrence | Second occurrence | Further |
|---|---|---|---|---|
| `TAB_SWITCH` | `tabSwitchCount` | warning (`remainingTabSwitches: 1`) | **invalidate** | n/a (final) |
| `FULLSCREEN_EXIT` | `fullscreenExitCount` | warning | **invalidate** | n/a (final) |
| `COPY`/`CUT`/`PASTE` | none | log only | log only | log only |
| `CONTEXT_MENU` | none | log only | log only | log only |
| `DEVTOOLS_SHORTCUT` | none | log only | log only | log only |
| `DEVTOOLS_HEURISTIC` | none | log only | log only | log only |
| `DRAG`/`SELECT` | none | log only | log only | log only |
| `NETWORK_*` | none | log only | log only | log only |

- `violationCount` increments for **every** accepted event, including non-invalidating ones (reporting), but only the two counters above can change status.
- Atomic semantics: a single transaction inserts the event (unique `[sessionId, eventId]`), increments counters conditionally with `status = ACTIVE`, then re-reads to compute the response. A duplicate `eventId` returns the previous state without incrementing.
- Invalidation sets `status = INVALIDATED`, `submittedAt = now`, `score = 0`; answers are retained.
- The server response is the only source of truth: `{ status, violationCount, tabSwitchCount, fullscreenExitCount, remainingTabSwitches, remainingFullscreenExits, invalidated, message }`.
- Client messaging: first violation → modal "This attempt has been flagged…"; second → blocking screen with "Attempt invalidated" and a retake link. Client never fabricates these states from local counters alone; it renders the server's `status`.

## 7. Browser-Side Controls (deterrence only)

| Control | Implementation | Failure mode |
|---|---|---|
| Tab switch | `visibilitychange` → `document.hidden`; ignore if submitted | Fires on legit alt-tab; warning wording acknowledges |
| Fullscreen | `requestFullscreen()` on user gesture in `/rules`; `fullscreenchange` when `!document.fullscreenElement` | iOS Safari unsupported → skip enforcement, mark capability `fullscreen: false` in session response |
| Copy/paste/cut | `copy`, `paste`, `cut` listeners with `preventDefault()` + log | Keyboard menu / OS-level copy may bypass; server cannot detect |
| Right-click | `contextmenu` preventDefault + log | Long-press menus on mobile |
| Shortcuts | keydown filter for F12, Ctrl+Shift+I/J/C, Ctrl+U, Ctrl+S, Ctrl+P + log | DevTools opened via menu |
| DevTools heuristics | viewport delta / `debugger` timing → log-only `DEVTOOLS_HEURISTIC` | False positives; therefore never invalidates |
| Selection/drag | CSS `user-select: none` on quiz body, `selectstart`/`dragstart` prevention | Accessibility trade-off documented; inputs remain selectable |

The quiz page must not mount these listeners before the session is loaded, and must tear them all down on final state, to avoid logging violations on the result screen.

## 8. API Hardening

- **Validation:** Zod objects with `.strict()`; option/answer enums; `eventId` UUID; `metadata` limited to primitives, ≤ 1 KB.
- **Rate limits (in-memory token bucket, per process):**

| Scope | Key | Limit |
|---|---|---|
| start | IP | 5 / min, 30 / hour |
| session read | session | 120 / min |
| answer | session | 90 / min |
| violation | session | 30 / min, burst 5 |
| submit | session | 5 / min |
| result | session | 30 / min |

  Exceed → `429 RATE_LIMITED` + `Retry-After`. Buckets are swept every 5 min; process restart resets them (documented limitation).
- **CSRF:** `POST /start` (no session cookie exists yet) requires an exact `Origin`/`Host` match but no CSRF header. All other POSTs require both the origin match and header `x-quiz-csrf` equal to the non-HttpOnly `qz_csrf` cookie (double submit). `GET` endpoints are side-effect-free by design; expiry finalization is idempotent and not state-changing from the user's perspective.
- **Headers (all responses):** CSP with per-request nonce (`default-src 'self'`, `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'unsafe-inline'` because Framer Motion emits inline styles, `img-src 'self' data: blob:`, `font-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`. Nonce-based CSP requires dynamic rendering: the root layout awaits `connection()` so every page is rendered per request and Next.js attaches the nonce to its scripts.
- **Caching:** quiz/result APIs send `Cache-Control: no-store`; result page is dynamic.
- **Errors:** `{ error: { code, message, details? } }`; logs include request id + session id hash, never tokens or full IPs. In production, unexpected errors return `500 INTERNAL_ERROR` with no stack.
- **Secrets:** `DATABASE_URL`, `SESSION_PEPPER`, `CSRF_SECRET` from env; `.env` gitignored; `.env.example` placeholders only.
- **SQL injection:** Prisma parameterized queries only; no `$queryRawUnsafe`.
- **Logging:** `SecurityEvent` is the audit trail; invalid tokens, rate-limit hits and CSRF failures are logged to stdout with a `[security]` prefix (no PII beyond hashed IP).

## 9. Explicit Limitations (must appear in README)

1. DevTools/Inspect Element cannot be blocked. Detection is best-effort; heuristics never invalidate.
2. Tab-switch and fullscreen events are client-reported; a user can disable JS handlers — the server still enforces timer, keys, scoring, authorization.
3. Clipboard blocking is best-effort; the page cannot prevent screenshotting or a second device.
4. In-memory rate limits are per-process and reset on restart; horizontal scaling needs a shared store (interface provided).
5. Fullscreen enforcement is unavailable on iPhone Safari; the app detects and degrades to warning-only for that session.
6. Question content is public knowledge by nature; security protects the *key mapping*, not the trivia.

## 10. Security Acceptance Tests

| ID | Test |
|---|---|
| SEC-1 | Session payload contains no `correctAnswer`/`explanation`/`isCorrect` |
| SEC-2 | Result payload has no question-level correctness |
| SEC-3 | Foreign session id with own cookie → 404; without cookie → 404 |
| SEC-4 | Token tampering (flip one char) → 404 |
| SEC-5 | Submit with forged `score` field → 400 (strict schema) |
| SEC-6 | Second submit → 409 `DUPLICATE_SUBMISSION` |
| SEC-7 | Answer after `expiresAt` → 409 `SESSION_EXPIRED`, no new row |
| SEC-8 | Duplicate violation `eventId` increments once |
| SEC-9 | Two tab switches → `INVALIDATED`, subsequent answers blocked |
| SEC-10 | Cross-origin POST rejected 403 `BAD_ORIGIN` |
| SEC-11 | Missing CSRF header rejected 403 `CSRF_FAILED` |
| SEC-12 | 429 after limit with `Retry-After` |
| SEC-13 | Production error body has no stack trace |
| SEC-14 | Built client bundle lacks explanation canary and key markers |
