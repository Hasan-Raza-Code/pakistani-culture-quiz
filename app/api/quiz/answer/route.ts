import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import { readSessionIdentity, requireSession } from "@/lib/auth/session";
import { assertCsrf } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { answerSchema, parseJson } from "@/lib/validation";
import { ensureFinalized } from "@/lib/quiz/finalize";

export async function POST(request: Request) {
  try {
    const identity = await readSessionIdentity();
    if (!identity) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    enforceRateLimit("answer", identity.sessionId);
    await assertCsrf(request);

    const body = await parseJson(request, answerSchema);
    const session = await requireSession(identity.sessionId);

    await ensureFinalized(session.id, session.quiz);

    const fresh = await prisma.quizSession.findUnique({
      where: { id: session.id },
      select: { status: true },
    });

    if (!fresh) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    if (fresh.status === "EXPIRED") {
      throw new ApiError(
        409,
        "SESSION_EXPIRED",
        "Time is up. This attempt can no longer accept answers.",
        { extra: { resultUrl: `/result/${session.id}` } },
      );
    }

    if (fresh.status !== "ACTIVE") {
      throw new ApiError(
        409,
        "SESSION_FINALIZED",
        "This attempt has already been finalized.",
        { extra: { resultUrl: `/result/${session.id}` } },
      );
    }

    const question = await prisma.question.findFirst({
      where: { id: body.questionId, quizId: session.quizId },
      select: { id: true, correctAnswer: true },
    });

    if (!question) {
      throw new ApiError(404, "QUESTION_NOT_FOUND", "Question not found.");
    }

    const isCorrect = question.correctAnswer === body.selectedOption;

    await prisma.quizAnswer.upsert({
      where: {
        sessionId_questionId: {
          sessionId: session.id,
          questionId: question.id,
        },
      },
      create: {
        sessionId: session.id,
        questionId: question.id,
        selectedOption: body.selectedOption,
        isCorrect,
      },
      update: {
        selectedOption: body.selectedOption,
        isCorrect,
        answeredAt: new Date(),
      },
    });

    const answeredCount = await prisma.quizAnswer.count({
      where: { sessionId: session.id },
    });

    return json({
      ok: true,
      savedAt: new Date().toISOString(),
      answeredCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
