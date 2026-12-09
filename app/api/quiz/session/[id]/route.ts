import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import { requireSession } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getQuizQuestions, getSavedAnswers } from "@/lib/quiz/quiz-config";
import { ensureFinalized } from "@/lib/quiz/finalize";
import {
  buildSessionPayload,
  buildTerminalPayload,
} from "@/lib/quiz/session-payload";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    enforceRateLimit("session", id);

    const session = await requireSession(id);
    await ensureFinalized(session.id, session.quiz);

    const fresh = await prisma.quizSession.findUnique({ where: { id } });
    if (!fresh) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    if (fresh.status !== "ACTIVE") {
      return json(buildTerminalPayload(fresh));
    }

    const [questions, answers] = await Promise.all([
      getQuizQuestions(session.quizId),
      getSavedAnswers(fresh.id),
    ]);

    return json(buildSessionPayload(fresh, session.quiz, questions, answers));
  } catch (error) {
    return handleApiError(error);
  }
}
