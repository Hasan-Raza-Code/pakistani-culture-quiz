import { execSync, spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";

loadEnv();
loadEnv({ path: ".env.test", override: true });

export const API_PORT = 3100;
export const API_BASE_URL = `http://localhost:${API_PORT}`;

function requireTestUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Create .env.test (see .env.example) and make sure " +
        "PostgreSQL is running with the pakistan_culture_quiz_test database.",
    );
  }
  return url;
}

function killPort(port: number): void {
  try {
    execSync(
      `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"`,
      { stdio: "ignore" },
    );
  } catch {
    // Nothing was listening.
  }
}

async function waitForServer(child: ChildProcess, logFile: string): Promise<void> {
  const deadline = Date.now() + 180_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Next.js test server exited early (code ${child.exitCode}). See ${logFile}.`,
      );
    }
    try {
      const response = await fetch(API_BASE_URL, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // Not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`Next.js test server did not become ready. See ${logFile}.`);
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const testUrl = requireTestUrl();
  const pepper =
    process.env.SESSION_PEPPER ?? "test-pepper-0123456789abcdef0123456789abcdef";

  const migrationEnv = {
    ...process.env,
    DATABASE_URL: testUrl,
    TEST_DATABASE_URL: testUrl,
    SESSION_PEPPER: pepper,
  };

  execSync("npx.cmd prisma migrate deploy", {
    env: migrationEnv,
    stdio: "inherit",
  });
  execSync("npx.cmd tsx prisma/seed.ts", {
    env: migrationEnv,
    stdio: "inherit",
  });

  killPort(API_PORT);

  const logDir = path.resolve("test-results");
  mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, "api-server.log");
  const logStream = createWriteStream(logFile, { flags: "w" });

  const { NODE_ENV: _nodeEnv, ...inheritedEnv } = process.env;
  void _nodeEnv;
  const serverEnv = {
    ...inheritedEnv,
    DATABASE_URL: testUrl,
    TEST_DATABASE_URL: testUrl,
    SESSION_PEPPER: pepper,
    RATE_LIMIT_PRESET: "default",
  } as unknown as NodeJS.ProcessEnv;

  const child = spawn(
    "npx.cmd",
    ["next", "dev", "-p", String(API_PORT)],
    {
      env: serverEnv,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );

  child.stdout?.pipe(logStream);
  child.stderr?.pipe(logStream);

  await waitForServer(child, logFile);

  return async () => {
    try {
      if (child.pid) {
        execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: "ignore" });
      }
    } catch {
      // Process already gone.
    }
    logStream.end();
  };
}
