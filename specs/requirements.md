# Requirements — Pakistani Culture Quiz

Priority: **M** = must, **S** = should, **C** = could. Every must-have has an acceptance criterion that a test can check.

## 1. Content

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-1.1 | M | Exactly 20 questions in the active quiz | `Question.count({quizId, activeQuiz}) === 20` after seed |
| FR-1.2 | M | Category distribution: History 4, Food 3, Culture 4, Places 3, Languages 2, Festivals 2, Symbols 2 | Seed assertion per category; test fails otherwise |
| FR-1.3 | M | Each question has exactly 4 distinct non-empty options | Seed validation asserts `options.length === 4` and `new Set(options).size === 4` |
| FR-1.4 | M | Exactly one correct option, stored as index 0–3 | Seed asserts `correctAnswer ∈ {0,1,2,3}` |
| FR-1.5 | M | Every question has a non-empty explanation | Seed asserts non-empty |
| FR-1.6 | M | Questions are unique, factual and non-controversial | Content review checklist recorded in `database.md` appendix; no duplicate `questionText` |
| FR-1.7 | M | Options are shuffled per session? **No** — fixed A–D order for reproducibility | Session payload returns options in seeded order; answer index maps directly |

## 2. Pages

### Landing (`/`)

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-2.1 | M | Shows title "Pakistani Culture Quiz", short introduction, 20 questions, 15 minutes, 100 marks, 50 pass mark | Rendered text assertions in E2E |
| FR-2.2 | M | States security monitoring and rules summary | Visible security note list |
| FR-2.3 | M | Single primary CTA "Start Quiz" navigating to `/rules` | Click navigates |
| FR-2.4 | S | Responsive hero, cultural pattern background, no layout shift | Visual check at 360/768/1440 |

### Rules (`/rules`)

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-2.5 | M | Lists all 10 rules from the brief verbatim in meaning | All 10 present |
| FR-2.6 | M | Requires explicit acceptance checkbox before start | Start button disabled until checked |
| FR-2.7 | M | Start requests fullscreen (best-effort) then calls start API | Fullscreen requested in click handler; failure does not block start |
| FR-2.8 | M | Failed start shows actionable error and allows retry | Error banner + retry button |

### Quiz (`/quiz`)

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-2.9 | M | One question at a time, 4 options, selectable | Only one selected per question |
| FR-2.10 | M | Previous / Next navigation with bounds | Prev disabled at Q1, Next disabled at Q20 (Submit instead) |
| FR-2.11 | M | Question palette shows answered/unanswered/current | Badge states reflect saved answers |
| FR-2.12 | M | Progress indicator: answered count and % progress | Updates immediately on selection |
| FR-2.13 | M | Countdown `mm:ss`, server-derived, warns under 60 s | Turns warning colour ≤ 60 s; `aria-live="polite"` |
| FR-2.14 | M | Submit button opens confirmation dialog listing unanswered count | Dialog blocks until confirm/cancel |
| FR-2.15 | M | No correct answers, correctness hints, or explanations visible | DOM/response inspection test |
| FR-2.16 | M | Refresh resumes same session and remaining time | Reload test: same answers, time not reset |
| FR-2.17 | M | Auto-submit at 00:00 with a "Time is up" transition | E2E with short-duration fixture session |

### Result (`/result/[id]`)

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-2.18 | M | Shows score, percentage, correct, incorrect, unanswered, time taken, pass/fail | All fields rendered from server data |
| FR-2.19 | M | Distinct invalidated and expired presentations | Status-specific copy; no pass badge |
| FR-2.20 | M | Retake button starts a new attempt | Navigates to `/rules`, new session created |
| FR-2.21 | M | No per-question review, no answer keys, no explanations | Response/DOM assertions |

## 3. Timer and Session

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-3.1 | M | `startedAt` and `expiresAt` set server-side at start | DB row created with `expiresAt − startedAt = 900 s` |
| FR-3.2 | M | Client never supplies time | Zod rejects any client time fields (strict schema) |
| FR-3.3 | M | Answers rejected after `expiresAt` | API returns `409 SESSION_EXPIRED` and lazy-finalizes |
| FR-3.4 | M | Expired sessions cannot resume | `GET session` returns final state, not questions |
| FR-3.5 | M | Refresh / close does not reset timer | Reload returns same `expiresAt`; reopened page after expiry shows expired |
| FR-3.6 | M | One active session per browser: `POST /start` resumes an unexpired ACTIVE session instead of creating a second | Response has `resumed: true` and the same session id; no new DB row; a new attempt is only possible after a final state |
| FR-3.7 | M | Session cookie `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/` | Set-Cookie header assertions |
| FR-3.8 | M | Session ends at final state; no mutation after | All mutating endpoints reject final sessions |

## 4. Answers and Scoring

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-4.1 | M | Selecting an option saves it via API (autosave) | Row upserted; palette updates |
| FR-4.2 | M | Re-selecting updates the saved answer while ACTIVE | Single row per question (unique constraint) |
| FR-4.3 | M | Answer submit accepts only `questionId` of the active quiz and option 0–3 | Invalid IDs → `400`/`404` |
| FR-4.4 | M | `isCorrect` computed server-side at save time | Never sent to client |
| FR-4.5 | M | Score computed server-side at finalization from DB rows | Client-provided score ignored or rejected |
| FR-4.6 | M | Duplicate submit rejected | Second submit → `409 DUPLICATE_SUBMISSION` with result link |
| FR-4.7 | M | Unanswered questions score zero | Score equals correct × 5 |
| FR-4.8 | M | Score max 100, pass ≥ 50 | Boundary tests at 45/50/100 |

## 5. Security Behaviour

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-5.1 | M | Tab switch detected via Page Visibility; server records event | Event row + `tabSwitchCount` increment |
| FR-5.2 | M | 1st tab switch → warning modal; 2nd → invalidation | UI state + `status = INVALIDATED` |
| FR-5.3 | M | Fullscreen requested at start; exit detected | `fullscreenchange` handler posts event |
| FR-5.4 | M | 1st fullscreen exit → warning; 2nd → invalidation | As above |
| FR-5.5 | M | Copy/cut/paste blocked and logged, never invalidating | `copy`/`paste`/`cut` prevented; event logged |
| FR-5.6 | M | Right-click blocked during quiz and logged | `contextmenu` prevented |
| FR-5.7 | M | Common DevTools/save/print shortcuts blocked and logged | F12, Ctrl+Shift+I/J/C, Ctrl+U, Ctrl+S, Ctrl+P prevented |
| FR-5.8 | M | DevTools heuristics are log-only | No invalidation from heuristic events |
| FR-5.9 | M | Client cannot set session status | Violation/submit responses return server status; client renders only |
| FR-5.10 | M | Violation events are idempotent per `eventId` | Duplicate POST with same `eventId` does not increment counters |
| FR-5.11 | M | Text selection and drag disabled in quiz surface | `selectstart`/`dragstart` prevented; CSS `user-select: none` on question text |
| FR-5.12 | M | Unsupported fullscreen degrades gracefully | If API unavailable, no exit listener, no false violations |
| FR-5.13 | S | Network disconnect preserves session + saved answers; reconnect flushes queued answers | Offline banner; queued answers persisted in localStorage and flushed |
| FR-5.14 | M | Security events contain type, session id, server timestamp, metadata, running violation count | DB row assertions |
| FR-5.15 | M | Authorisation requires session ID **and** matching token cookie | Foreign ID with own cookie → `403`/`404` |

## 6. API and Data

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-6.1 | M | Six endpoints exactly as specified | Route files exist at documented paths |
| FR-6.2 | M | All input validated with Zod; unknown keys rejected | `400 VALIDATION_ERROR` with field issues |
| FR-6.3 | M | Rate limits applied per endpoint | 429 with `Retry-After` |
| FR-6.4 | M | Origin check + CSRF double-submit on all POSTs | Cross-origin POST rejected |
| FR-6.5 | M | Errors use a safe envelope; no stack traces in production | Prod response body has `code` + `message` only |
| FR-6.6 | M | Prisma used exclusively for data access (no raw concatenated SQL) | Code review + grep gate |
| FR-6.7 | M | Correct answer and explanation excluded from public projections | Response key scan test |
| FR-6.8 | M | Unique constraints prevent duplicate answers and duplicate security events | Migration DDL inspection + API test |
| FR-6.9 | M | Migrations + seed script committed and runnable | `prisma migrate deploy && prisma db seed` on clean DB |

## 7. UX States

| ID | Priority | Requirement |
|---|---|---|
| FR-7.1 | M | Loading, quiz-starting, active, warning, invalidated, expired, offline, submitting, submit success, submit failure, result states all designed and reachable |
| FR-7.2 | M | Every visible button performs an action; disabled states are justified |
| FR-7.3 | M | No dead ends: errors offer retry, final states offer retake |

## 8. Quality Gates

| ID | Priority | Requirement |
|---|---|---|
| FR-8.1 | M | TypeScript strict, no `any` in application code (`unknown` + narrowing allowed) |
| FR-8.2 | M | ESLint clean |
| FR-8.3 | M | Unit + API integration + E2E suites pass |
| FR-8.4 | M | Responsive verified at 360, 768, 1024, 1440 px |
| FR-8.5 | M | README, `.env.example`, API docs, security limitations documented |
| FR-8.6 | S | Lighthouse accessibility ≥ 90 on landing and quiz |
