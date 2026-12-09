import { prisma } from "@/lib/db";
import { json } from "@/lib/api/respond";

export const dynamic = "force-dynamic";

const REQUIRED = ["DATABASE_URL", "SESSION_PEPPER"] as const;

function prismaErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && /^P\d{4}$/.test(code)) return code;
  }
  return undefined;
}

/**
 * Deployment smoke check. Reports only booleans and public Prisma error codes
 * (never secrets or connection strings) so a misconfigured deployment can be
 * diagnosed from outside. Returns 200 only when the quiz can actually start.
 */
export async function GET() {
  const missing = REQUIRED.filter(
    (name) => (process.env[name] ?? "").trim() === "",
  );

  if (missing.length > 0) {
    return json(
      {
        ok: false,
        checks: { env: false, database: false, seeded: false },
        missing,
      },
      { status: 503 },
    );
  }

  try {
    const [quizzes, questions] = await Promise.all([
      prisma.quiz.count(),
      prisma.question.count(),
    ]);
    const seeded = quizzes > 0 && questions > 0;

    return json(
      {
        ok: seeded,
        checks: { env: true, database: true, seeded },
        questions,
      },
      { status: seeded ? 200 : 503 },
    );
  } catch (error) {
    return json(
      {
        ok: false,
        checks: { env: true, database: false, seeded: false },
        detail: prismaErrorCode(error) ?? "connection",
      },
      { status: 503 },
    );
  }
}
