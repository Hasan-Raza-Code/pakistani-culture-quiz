# Database — Pakistani Culture Quiz

PostgreSQL 17 + Prisma ORM 7.10.1. The generated client is emitted to `lib/generated/prisma` (ESM, driver adapter `PrismaPg`).

## 1. Local Provisioning (Windows)

```powershell
# 1. Install (UAC prompt). Unattended installer, dev password stored in .env
winget install --id PostgreSQL.PostgreSQL.17 --source winget `
  --accept-package-agreements --accept-source-agreements `
  --override "--mode unattended --unattendedmodeui none --serverport 5432 --servicename postgresql-x64-17 --superpassword <SUPER_PASSWORD>"

# 2. Create a least-privilege application role and database
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -c "CREATE ROLE quiz_app LOGIN PASSWORD '<APP_PASSWORD>';"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE pakistan_culture_quiz OWNER quiz_app;"

# 3. Apply schema + seed
npm.cmd run db:migrate
npm.cmd run db:seed
```

Fallback if the installer cannot elevate: portable PostgreSQL 17 binaries, data directory under `%LOCALAPPDATA%\pgsql-data`, port 5433, started with `pg_ctl`. Same role/database commands.

`.env` (gitignored):

```
DATABASE_URL="postgresql://quiz_app:<APP_PASSWORD>@localhost:5432/pakistan_culture_quiz?schema=public"
SESSION_PEPPER="<32+ random chars>"
```

## 2. Prisma Schema

```prisma
generator client {
  provider = "prisma-client"
  output   = "../lib/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum QuestionCategory {
  HISTORY
  FOOD
  CULTURE
  PLACES
  LANGUAGES
  FESTIVALS
  SYMBOLS
}

enum SessionStatus {
  ACTIVE
  SUBMITTED
  EXPIRED
  INVALIDATED
}

enum SecurityEventType {
  TAB_SWITCH
  FULLSCREEN_EXIT
  COPY
  PASTE
  CUT
  CONTEXT_MENU
  DEVTOOLS_SHORTCUT
  DEVTOOLS_HEURISTIC
  DRAG
  SELECT
  NETWORK_OFFLINE
  NETWORK_ONLINE
}

model Quiz {
  id               String        @id @default(cuid())
  slug             String        @unique @default("pakistani-culture")
  title            String
  description      String
  durationSeconds  Int           @default(900)
  totalQuestions   Int           @default(20)
  marksPerQuestion Int           @default(5)
  passingScore     Int           @default(50)
  isActive         Boolean       @default(true)
  createdAt        DateTime      @default(now())
  questions        Question[]
  sessions         QuizSession[]
}

model Question {
  id           String           @id @default(cuid())
  quizId       String
  quiz         Quiz             @relation(fields: [quizId], references: [id], onDelete: Cascade)
  order        Int
  questionText String
  category     QuestionCategory
  options      String[]
  correctAnswer Int             // 0..3 — SERVER ONLY
  explanation  String           // SERVER ONLY
  answers      QuizAnswer[]

  @@unique([quizId, order])
  @@index([quizId, category])
}

model QuizSession {
  id                  String        @id @default(cuid())
  quizId              String
  quiz                Quiz          @relation(fields: [quizId], references: [id], onDelete: Restrict)
  userId              String?       // reserved; guest sessions are null
  tokenHash           String        @unique
  fingerprint         String?
  userAgent           String?
  startedAt           DateTime      @default(now())
  expiresAt           DateTime
  submittedAt         DateTime?
  status              SessionStatus @default(ACTIVE)
  score               Int?
  violationCount      Int           @default(0)
  tabSwitchCount      Int           @default(0)
  fullscreenExitCount Int           @default(0)
  createdAt           DateTime      @default(now())
  answers             QuizAnswer[]
  events              SecurityEvent[]

  @@index([status, expiresAt])
  @@index([quizId, status])
  @@index([fingerprint, createdAt])
}

model QuizAnswer {
  id             String   @id @default(cuid())
  sessionId      String
  session        QuizSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  questionId     String
  question       Question @relation(fields: [questionId], references: [id], onDelete: Restrict)
  selectedOption Int?     // 0..3
  isCorrect      Boolean? // SERVER ONLY
  answeredAt     DateTime @default(now())

  @@unique([sessionId, questionId])
  @@index([sessionId])
  @@index([questionId])
}

model SecurityEvent {
  id         String            @id @default(cuid())
  sessionId  String
  session    QuizSession       @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  eventId    String            // client-generated UUID for idempotency
  eventType  SecurityEventType
  occurredAt DateTime          @default(now())
  metadata   Json?

  @@unique([sessionId, eventId])
  @@index([sessionId, occurredAt])
}
```

Notes:

- `datasource.url` intentionally lives in `prisma.config.ts` (Prisma 7 deprecates it in the schema).
- `correctAnswer` is an index, not a letter, so A/B/C/D rendering cannot desynchronise.
- `QuizAnswer.selectedOption` is nullable to allow an explicit skipped answer row; `unanswered` is derived from missing rows.
- `onDelete: Cascade` on answers/events keeps test cleanup cheap; `Restrict` protects questions referenced by answers.

## 3. Constraints and Index Rationale

| Constraint | Purpose |
|---|---|
| `Quiz.slug @unique` | One canonical quiz, idempotent seed |
| `Question @@unique([quizId, order])` | Stable ordering, no duplicate slots |
| `QuizSession.tokenHash @unique` | Token collision impossible; enables hash lookup |
| `QuizAnswer @@unique([sessionId, questionId])` | One answer per question; makes autosave an upsert |
| `SecurityEvent @@unique([sessionId, eventId])` | Retry-safe violation logging; prevents double invalidation |
| `@@index([status, expiresAt])` | Lazy-finalization sweep and expiry diagnostics |
| `@@index([sessionId, occurredAt])` | Ordered audit timeline per attempt |

Duplicate submissions are prevented by an atomic conditional update (`updateMany where status = ACTIVE`), because a partial unique index on `submittedAt` is not expressible in Prisma schema.

## 4. Migrations and Seeding

- `npm.cmd run db:migrate` → `prisma migrate dev` (creates migration, applies it).
- `npm.cmd run db:generate` → `prisma generate` (Prisma 7 no longer generates implicitly).
- `npm.cmd run db:seed` → `tsx prisma/seed.ts`.
- `npm.cmd run db:reset` → `prisma migrate reset --force` then explicit seed (Prisma 7 removed auto-seed).
- Seed is **idempotent**: upsert quiz by slug, upsert questions by `[quizId, order]`, and fail loudly if the resulting count ≠ 20 or category counts deviate.
- Seed validates: 4 unique options, index in range, non-empty explanation, unique question text, expected category distribution.

## 5. Seed Content (authoritative bank)

| # | Category | Question | Options (correct in bold) | Explanation |
|---|---|---|---|---|
| 1 | HISTORY | In which year did Pakistan gain independence? | 1945 / 1946 / **1947** / 1948 | Pakistan became independent on 14 August 1947. |
| 2 | HISTORY | Who is regarded as the founder of Pakistan? | **Muhammad Ali Jinnah** / Allama Iqbal / Liaquat Ali Khan / Sir Syed Ahmad Khan | Muhammad Ali Jinnah led the movement for a separate homeland and became Pakistan's first Governor-General. |
| 3 | HISTORY | The Lahore Resolution was passed in which year? | 1930 / **1940** / 1947 / 1956 | The resolution demanding independent states for Muslim-majority regions was passed at Lahore on 23 March 1940. |
| 4 | HISTORY | Which city served as Pakistan's first capital? | **Karachi** / Lahore / Islamabad / Peshawar | Karachi was the capital from 1947 until the capital moved north in the late 1950s. |
| 5 | FOOD | "Sarson ka saag" is mainly made from which leafy vegetable? | **Mustard greens** / Spinach / Fenugreek / Coriander | Sarson ka saag is a Punjabi dish built around mustard greens, often eaten with makki di roti. |
| 6 | FOOD | Which city is especially famous for chapli kebab? | **Peshawar** / Karachi / Multan / Quetta | Chapli kebab is a flat, spiced minced-meat kebab strongly associated with Peshawar. |
| 7 | FOOD | "Garam masala" is best described as what? | **A blend of ground spices** / A type of rice / A sweet dessert / A fermented drink | Garam masala is a warming spice blend used across Pakistani cooking. |
| 8 | CULTURE | What is the traditional dress worn by both men and women in Pakistan? | **Shalwar kameez** / Sari / Lungi / Sherwani | The shalwar kameez is the everyday traditional outfit across the country. |
| 9 | CULTURE | Which folk dance is traditionally associated with Punjab? | **Bhangra** / Attan / Khattak / Ho Jamalo | Bhangra is a energetic Punjabi folk dance tied to harvest celebrations. |
| 10 | CULTURE | Truck art is a popular form of decoration applied mainly to what? | **Trucks and buses** / Mosque domes / Carpets / Jewellery | Pakistani truck art covers vehicles with bright patterns, poetry and motifs. |
| 11 | CULTURE | The tradition of "mehndi" involves what? | **Applying henna designs** / Flying kites / Cooking rice / Wrestling | Mehndi is henna decoration applied to hands, especially at weddings and Eid. |
| 12 | PLACES | The Badshahi Mosque is located in which city? | **Lahore** / Karachi / Peshawar / Islamabad | The Badshahi Mosque, built under Emperor Aurangzeb, stands in Lahore. |
| 13 | PLACES | Mohenjo-daro is an ancient archaeological site in which province? | **Sindh** / Punjab / Balochistan / Khyber Pakhtunkhwa | Mohenjo-daro, a major Indus Valley Civilisation city, is in Sindh. |
| 14 | PLACES | K2, the world's second-highest mountain, lies in which range? | **Karakoram** / Himalayas / Hindu Kush / Sulaiman | K2 (8,611 m) is part of the Karakoram range in Gilgit-Baltistan. |
| 15 | LANGUAGES | What is the national language of Pakistan? | **Urdu** / Punjabi / Sindhi / Pashto | Urdu is the national language; many regional languages are also spoken. |
| 16 | LANGUAGES | Who is widely regarded as the national poet of Pakistan? | **Allama Muhammad Iqbal** / Faiz Ahmed Faiz / Mirza Ghalib / Ahmed Faraz | Allama Iqbal's poetry inspired the idea of a separate Muslim homeland. |
| 17 | FESTIVALS | The Shandur Polo Festival takes place at Shandur Pass, linking Chitral with which region? | **Gilgit** / Hunza / Swat / Skardu | Shandur Top connects Chitral with Ghizer district in Gilgit-Baltistan and hosts the famous polo festival. |
| 18 | FESTIVALS | Basant, the spring kite festival, is most associated with which city? | **Lahore** / Peshawar / Quetta / Karachi | Lahore is historically the centre of Basant kite flying. |
| 19 | SYMBOLS | What is the national animal of Pakistan? | **Markhor** / Snow leopard / Chukar / Ibex | The markhor, a wild mountain goat, is Pakistan's national animal. |
| 20 | SYMBOLS | What is the national tree of Pakistan? | **Deodar** / Neem / Banyan / Date palm | The deodar cedar (Cedrus deodara) is the national tree. |

Distribution: History 4, Food 3, Culture 4, Places 3, Languages 2, Festivals 2, Symbols 2 = 20.

Content rules applied: one unambiguous answer per item, no "national dish" or disputed figures, simple English, all options plausible but distinct, explanations 1 sentence.

## 6. Data Retention and Privacy

- No PII is required. IP and user agent are stored only as a salted fingerprint hash (and raw UA for debugging, truncated to 256 chars).
- Attempts and security events are retained indefinitely for a demo app; README documents a manual cleanup query.
- Deleting a quiz cascades questions; sessions reference the quiz with `Restrict`, so content changes require a new quiz record or explicit migration.

## 7. Acceptance Criteria

1. Clean database + `migrate deploy` + seed yields exactly: 1 quiz, 20 questions, correct category counts.
2. Seeded `correctAnswer` values match the table above.
3. `prisma migrate deploy` is reproducible from an empty database with no manual SQL.
4. App role `quiz_app` can DML but is not a superuser; migrations run with the same URL.
5. Unique constraints listed in §3 exist in the generated migration SQL.
