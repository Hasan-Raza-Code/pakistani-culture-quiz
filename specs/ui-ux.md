# UI/UX — Pakistani Culture Quiz

Design intent: **premium, calm, heritage-inspired**. Emerald and gold on a near-white canvas, generous whitespace, one accent per screen, geometric pattern used sparingly. No clutter, no gradient soup, no decorative noise competing with the quiz.

## 1. Design Tokens

Defined in `app/globals.css` via Tailwind v4 `@theme`:

| Token | Value | Usage |
|---|---|---|
| `--color-primary` | `#064E3B` | Primary buttons, active states, pass badge |
| `--color-primary-deep` | `#022C22` | Footer, hero backdrop, headings on light |
| `--color-accent` | `#D4AF37` | Focus ring, progress accent, score ring, dividers |
| `--color-accent-soft` | `#F5EBC8` | Accent chips, warning-adjacent highlights |
| `--color-surface` | `#FFFFFF` | Cards, dialog surfaces |
| `--color-canvas` | `#F8FAFC` | Page background |
| `--color-ink` | `#0F172A` | Body text |
| `--color-ink-muted` | `#64748B` | Secondary text, captions |
| `--color-border` | `#E2E8F0` | Card borders, separators |
| `--color-danger` | `#DC2626` | Errors, incorrect counts, invalidated |
| `--color-warning` | `#B45309` | Timer ≤ 60 s, warning modal accent |
| `--radius-card` | `1rem` | Cards |
| `--radius-control` | `0.75rem` | Buttons, options |
| `--shadow-card` | `0 1px 2px rgb(2 44 34 / .06), 0 12px 32px -12px rgb(2 44 34 / .18)` | Cards |

Contrast checked: `#0F172A` on `#FFFFFF` = 17.8:1; `#FFFFFF` on `#064E3B` = 10.4:1; `#D4AF37` on `#022C22` = 6.9:1. Gold is never used for small body text on white.

## 2. Typography

| Role | Font | Size / weight |
|---|---|---|
| Display | Fraunces (fallback Georgia) | 40–64 px, 600, tight leading |
| H2 | Fraunces | 28–32 px, 600 |
| Body | Inter (fallback system-ui) | 16 px, 400, 1.65 leading |
| UI label | Inter | 14 px, 500 |
| Numeric (timer/score) | Inter tabular | 28–56 px, 600, `font-variant-numeric: tabular-nums` |
| Caption | Inter | 12 px, 500, letter-spacing .04em, uppercase for eyebrows |

## 3. Layout System

- Max content width: `72rem` (quiz surface `56rem`).
- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96.
- Header: 64 px, surface with hairline border; brand left, session info right.
- Footer: deep green, three columns (about, security note, credits).
- Hero: deep-green panel with a low-opacity geometric SVG pattern (8-point star / jali lattice), gold hairline, content grid 7/5 at ≥ 1024 px.

## 4. Pages

### 4.1 Landing `/`

1. **Hero** — eyebrow "Heritage • History • Culture", H1 "Pakistani Culture Quiz", subcopy (2 lines), primary CTA `Start Quiz` (gold-on-deep or white-on-emerald), secondary "Read the rules".
2. **Stat strip** — four cards: `20` Questions · `15` Minutes · `100` Marks · `50` Pass mark.
3. **About** — short paragraph: 20 curated questions across history, food, culture, places, languages, festivals, symbols.
4. **Security notes** — 4 items with Lucide icons (`Eye`, `Maximize`, `ClipboardX`, `ShieldCheck`): tab switching monitored, fullscreen required, copy/paste disabled, server-verified scoring. One line beneath: "These measures protect fairness; they are deterrence, not a guarantee against a modified browser."
5. **How it works** — 3 steps (Accept rules → Answer 20 → Get score).
6. **CTA band** — repeated start button.

### 4.2 Rules `/rules`

- Centered card, max 40rem, H1 "Before you begin".
- Ordered list of the 10 rules, gold numerals, 8 px row gap.
- Callout: "Your timer starts when you press Start Quiz and cannot be paused or reset."
- Checkbox: "I have read and accept the rules." (36 px hit area, focus ring gold).
- Primary button `Start Quiz & Enter Fullscreen` disabled until accepted. Fullscreen requested synchronously in the click handler **before** the network call; failures are non-blocking.
- Starting state: button shows spinner + "Starting…", rules disabled. On error: inline alert with retry.

### 4.3 Quiz `/quiz`

Desktop layout (≥ 1024 px): two columns — main question card (2/3), sidebar (1/3) containing the progress palette and submission controls. The timer lives in the sticky header on every breakpoint.

**Header bar (sticky):** brand mark, "Question 7 of 20", timer pill (`14:32`) with clock icon, violation chip when > 0 (`1 flag`). Timer turns `--color-warning` at ≤ 60 s and pulses gently (disabled under reduced motion).

**Progress:** thin gold bar under the header, `answered / 20` with percentage.

**Question card:**
- Eyebrow: category label + "Question 7".
- Question text 20–24 px, weight 600, `user-select: none`.
- Options: full-width buttons, 56 px min height, letter badge A–D (32 px square, gold border), text left, `Check` icon when selected. Selected: emerald border 1.5 px + `bg-emerald-50`. Hover: border darkens. Keyboard: arrow keys move within `role="radiogroup"`, Space/Enter selects.
- No correctness colouring, ever.

**Navigation:** `Previous` (ghost, disabled at Q1) left; `Next` (primary) right; at Q20 the right button becomes `Submit Quiz` (gold). On mobile, buttons stick above the safe area.

**Sidebar:** Progress card (large `answered / 20` tabular count, percentage, palette grid 5×4 with numbers, mini legend); states: current (gold ring), answered (emerald fill), unanswered (surface + border). Clicking a cell jumps to that question. Submission card summarises unanswered questions, holds a full-width `Review & Submit` button and the muted line "Submission is final. Your score is calculated on the server."

**Mobile (< 768 px):** single column — the question card and its inline Previous/Next (or Submit Quiz) row come first, then the progress palette and submission cards stack below the card. The timer stays in the sticky header and the option list is one column.

### 4.4 Result `/result/[id]`

- Status banner at top:
  - `SUBMITTED` + passed → emerald tint, `Trophy` icon, "Congratulations — you passed".
  - `SUBMITTED` + failed → neutral/amber tint, `BookOpen`, "Keep exploring".
  - `EXPIRED` → amber, `Clock`, "Time expired — your saved answers were scored".
  - `INVALIDATED` → red tint, `ShieldAlert`, "Attempt invalidated — repeated security violations".
- Hero score block: large score ring (SVG, gold arc, emerald track) showing `65/100`, percentage beneath; pass badge.
- Stat grid (2×3 / 3×2): Correct, Incorrect, Unanswered, Time taken, Pass mark, Violations.
- Explanation line: how the score was computed; note that invalidated attempts score zero.
- Actions: `Retake Quiz` (primary), `Back to home` (ghost).
- No question list, no answers, no explanations.

## 5. State Matrix

| State | Where | Presentation |
|---|---|---|
| Loading session | Quiz | Skeleton card + shimmer timer; no layout shift |
| Starting | Rules | Button spinner, disabled controls, "Starting…" |
| Active | Quiz | Full interface, timer live |
| Offline | Quiz | Amber top banner "You're offline. Answers are saved and will sync." Persist queue |
| Answer saving | Quiz | Tiny inline "Saving…" near progress; failure → toast + queued |
| Warning (1st tab/fullscreen) | Quiz | Non-dismissable modal: `ShieldAlert`, "Security warning — leaving the quiz again will invalidate this attempt.", button "Return to quiz" |
| Invalidated | Quiz | Blocking overlay, countdown stops, button `View result` |
| Expired | Quiz | "Time is up" overlay → auto POST submit → result |
| Submitting | Quiz | Full-screen semi-transparent veil + spinner, inputs disabled |
| Submit failed | Quiz | Dialog with retry + "Your answers are saved" |
| Session not found | Quiz/Result | `not-found.tsx` style card with CTA to `/rules` |
| Network error (start) | Rules | Inline alert + Retry |
| Result | Result | See 4.4 |

Every state has a real trigger and a way forward; no disabled control lacks an explanation (tooltip or helper text).

## 6. Motion

- Framer Motion: page section fade-up (12 px, 240 ms, ease-out); question card cross-fade + 8 px slide on navigation; dialog scale .98→1 + fade (160 ms); score ring animates stroke-dashoffset over 700 ms.
- All motion wrapped by `useReducedMotion`; `prefers-reduced-motion: reduce` disables transforms and pulses.
- No animation on the timer digits other than colour.

## 7. Component Inventory

`Button`, `Card`, `Dialog` (Radix), `Progress`, `Badge`, `Checkbox`, `Alert`, `Skeleton`, `Toast` (minimal), `Timer`, `OptionButton`, `QuestionPalette`, `SubmitDialog`, `ViolationDialog`, `ScoreRing`, `StatTile`, `HeritagePattern` (inline SVG), `BrandMark`.

Rules: variants via `class-variance-authority`; no inline hex values (tokens only); every interactive component forwards `aria-*` props.

## 8. Accessibility

- Skip link to main content.
- Timer in `role="timer"` with `aria-live="polite"` and a visually hidden "5 minutes remaining" announcement at thresholds (5 min, 1 min, 30 s).
- Warning dialog: `role="alertdialog"`, initial focus on the safe action, Escape disabled when it must be acknowledged.
- Option buttons use a real `radiogroup` pattern with `aria-checked`.
- Focus visible: 2 px gold ring, 2 px offset, never removed.
- Motion respects reduced-motion; colour is never the only signal (icons + text).
- Target size ≥ 44×44 px on mobile.

## 9. Responsive Acceptance

| Width | Requirement |
|---|---|
| 360 px | No horizontal scroll; options full-width; sticky nav; single-column stats |
| 768 px | Two-column result stats; palette stacks inline below the question card |
| 1024 px | Quiz two-column with sticky sidebar |
| 1440 px | Content capped at 72rem, centered, generous margins |

## 10. Copy Tone

Confident, warm, concise. Security copy is factual, never threatening. Example: "Tab switching is monitored to keep things fair. You'll get one warning." Avoid gamified exclamation marks and avoid claims of unbreakable security.
