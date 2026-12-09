import { execSync } from "node:child_process";
import { Client } from "pg";
import { config as loadEnv } from "dotenv";

loadEnv();
loadEnv({ path: ".env.test", override: true });

function requireTestUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Create .env.test and ensure PostgreSQL is running.",
    );
  }
  return url;
}

export default async function globalSetup(): Promise<void> {
  const testUrl = requireTestUrl();
  const env = {
    ...process.env,
    DATABASE_URL: testUrl,
    TEST_DATABASE_URL: testUrl,
  } as unknown as NodeJS.ProcessEnv;

  execSync("npx.cmd prisma migrate deploy", { env, stdio: "inherit" });
  execSync("npx.cmd tsx prisma/seed.ts", { env, stdio: "inherit" });

  // Start every run from a clean slate of attempts and audit events.
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await client.query(
      'TRUNCATE TABLE "SecurityEvent", "QuizAnswer", "QuizSession" CASCADE',
    );
  } finally {
    await client.end();
  }
}
