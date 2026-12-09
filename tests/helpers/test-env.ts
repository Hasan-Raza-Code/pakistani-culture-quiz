const mutableEnv = process.env as Record<string, string | undefined>;
mutableEnv.NODE_ENV ??= "test";
process.env.DATABASE_URL ??=
  "postgresql://quiz_app:quiz_app@localhost:5432/pakistan_culture_quiz_test?schema=public";
process.env.TEST_DATABASE_URL ??= process.env.DATABASE_URL;
process.env.SESSION_PEPPER ??=
  "test-pepper-0123456789abcdef0123456789abcdef";
process.env.RATE_LIMIT_PRESET ??= "test";
