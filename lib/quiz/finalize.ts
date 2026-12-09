import "server-only";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api/errors";
import { buildResultPayload } from "./session-payload";
import { computeScore } from "./scoring";
import type { ActiveQuiz } from "./quiz-config";

export async function loadAnswerCounts(
  sessionId: string,
  answeredBefore?: Date,
): Promise<{ correct: number; answered: number }> {
  const where = {
    sessionId,
    ...(answeredBefore ? { answeredAt: { lte: answeredBefore } } : {}),
  };

  const [correct, answered] = await Promise.all([
    prisma.quizAnswer.count({ where: { ...where, isCorrect: true } }),
    prisma.quizAnswer.count({ where }),
  ]);

  return { correct, answered };
}

export async function ensureFinalized(
  sessionId: string,
  quiz: ActiveQuiz,
): Promise<void> {
  const session = await prisma.quizSession.findUnique({
    where: { id: sessionId },
    select: { id: true, status: true, expiresAt: true },
  });

  if (!session || session.status !== "ACTIVE") return;
  if (session.expiresAt.getTime() > Date.now()) return;

  const updated = await prisma.quizSession.updateMany({
    where: { id: sessionId, status: "ACTIVE" },
    data: { status: "EXPIRED", submittedAt: session.expiresAt },
  });

  if (updated.count === 0) return;

  const { correct, answered } = await loadAnswerCounts(
    sessionId,
    session.expiresAt,
  );
  const summary = computeScore(correct, answered, {
    totalQuestions: quiz.totalQuestions,
    marksPerQuestion: quiz.marksPerQuestion,
    passingScore: quiz.passingScore,
  });

  await prisma.quizSession.update({
    where: { id: sessionId },
    data: { score: summary.score },
  });
}

export async function finalizeSubmission(sessionId: string, quiz: ActiveQuiz) {
  const session = await prisma.quizSession.findUnique({
    where: { id: sessionId },
  });

  if (!session) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
  }

  if (session.status === "INVALIDATED") {
    const { correct, answered } = await loadAnswerCounts(session.id);
    return buildResultPayload(
      { ...session, status: "INVALIDATED", submittedAt: session.submittedAt },
      quiz,
      correct,
      answered,
    );
  }

  if (session.status !== "ACTIVE") {
    throw new ApiError(
      409,
      "DUPLICATE_SUBMISSION",
      "This attempt has already been submitted.",
      { extra: { resultUrl: `/result/${sessionId}` } },
    );
  }

  const now = new Date();
  const expired = now.getTime() > session.expiresAt.getTime();
  const status = expired ? "EXPIRED" : "SUBMITTED";
  const submittedAt = expired ? session.expiresAt : now;

  const updated = await prisma.quizSession.updateMany({
    where: { id: sessionId, status: "ACTIVE" },
    data: { status, submittedAt },
  });

  if (updated.count === 0) {
    throw new ApiError(
      409,
      "DUPLICATE_SUBMISSION",
      "This attempt has already been submitted.",
      { extra: { resultUrl: `/result/${sessionId}` } },
    );
  }

  const { correct, answered } = await loadAnswerCounts(
    sessionId,
    expired ? session.expiresAt : undefined,
  );
  const result = buildResultPayload(
    { ...session, status, submittedAt },
    quiz,
    correct,
    answered,
  );

  await prisma.quizSession.update({
    where: { id: sessionId },
    data: { score: result.score },
  });

  return result;
}
