import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/security/client";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

type EnvCheck = {
  ok: boolean;
  missing?: string[];
  issues?: string[];
};

type DatabaseCheck = {
  ok: boolean;
  code?: string;
  category?: "unreachable" | "tls" | "schema" | "error";
};

type QuizCheck = {
  ok: boolean;
  activeQuizzes?: number;
  questions?: number;
  code?: string;
  category?: "unreachable" | "tls" | "schema" | "error";
};

function checkEnv(): EnvCheck {
  const missing: string[] = [];
  const issues: string[] = [];

  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");

  const pepper = process.env.SESSION_PEPPER ?? "";
  if (!pepper) {
    missing.push("SESSION_PEPPER");
  } else if (pepper.length < 32) {
    issues.push("SESSION_PEPPER is shorter than 32 characters");
  }

  const check: EnvCheck = { ok: missing.length === 0 && issues.length === 0 };
  if (missing.length > 0) check.missing = missing;
  if (issues.length > 0) check.issues = issues;
  return check;
}

function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

function classify(error: unknown): DatabaseCheck["category"] {
  const code = errorCode(error);
  if (code === "P1001" || code === "P1002" || code === "P1017") {
    return "unreachable";
  }
  if (code === "P2021" || code === "P2022") return "schema";

  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error);
  if (
    message.includes("self-signed") ||
    message.includes("ssl") ||
    message.includes("tls")
  ) {
    return "tls";
  }
  if (message.includes("does not exist") || message.includes("relation")) {
    return "schema";
  }
  if (
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("timeout")
  ) {
    return "unreachable";
  }
  return "error";
}

async function checkDatabase(): Promise<DatabaseCheck> {
  // Touch the validated env proxy first: an invalid environment is reported
  // by the env check, not as a misleading "unreachable" database.
  try {
    void env.DATABASE_URL;
  } catch {
    return { ok: false, category: "error" };
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  } catch (error) {
    const check: DatabaseCheck = { ok: false, category: classify(error) };
    const code = errorCode(error);
    if (code) check.code = code;
    return check;
  }
}

async function checkQuizContent(): Promise<QuizCheck> {
  try {
    const [activeQuizzes, questions] = await Promise.all([
      prisma.quiz.count({ where: { isActive: true } }),
      prisma.question.count(),
    ]);

    return {
      ok: activeQuizzes > 0 && questions > 0,
      activeQuizzes,
      questions,
    };
  } catch (error) {
    const check: QuizCheck = { ok: false, category: classify(error) };
    const code = errorCode(error);
    if (code) check.code = code;
    return check;
  }
}

export async function GET(request: Request) {
  try {
    enforceRateLimit("result", clientIp(request));

    const envCheck = checkEnv();
    const database = envCheck.ok
      ? await checkDatabase()
      : ({ ok: false, category: "error" } as DatabaseCheck);
    const quiz = database.ok
      ? await checkQuizContent()
      : ({ ok: false } as QuizCheck);

    const healthy = envCheck.ok && database.ok && quiz.ok;

    return json(
      {
        status: healthy ? "ok" : "degraded",
        checks: { env: envCheck, database, quiz },
      },
      { status: healthy ? 200 : 503 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
