import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import {
  fingerprintRequest,
  mintSessionToken,
  readSessionIdentity,
  setSessionCookies,
  tokensMatch,
} from "@/lib/auth/session";
import { parseJson, startSchema } from "@/lib/validation";
import { clientIp } from "@/lib/security/client";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin } from "@/lib/security/csrf";
import { getActiveQuiz, getQuizQuestions, getSavedAnswers } from "@/lib/quiz/quiz-config";
import { buildSessionPayload } from "@/lib/quiz/session-payload";

export async function POST(request: Request) {
  try {
    const ip = clientIp(request);
    enforceRateLimit("startMinute", ip);
    enforceRateLimit("startHour", ip);
    assertSameOrigin(request);
    await parseJson(request, startSchema);

    const quiz = await getActiveQuiz();
    if (!quiz) {
      throw new ApiError(
        404,
        "QUIZ_NOT_AVAILABLE",
        "No active quiz is available right now.",
      );
    }

    const identity = await readSessionIdentity();
    if (identity) {
      const existing = await prisma.quizSession.findUnique({
        where: { id: identity.sessionId },
      });

      const canResume =
        existing !== null &&
        existing.quizId === quiz.id &&
        existing.status === "ACTIVE" &&
        existing.expiresAt.getTime() > Date.now() &&
        tokensMatch(identity.token, existing.tokenHash);

      if (canResume) {
        const [questions, answers] = await Promise.all([
          getQuizQuestions(quiz.id),
          getSavedAnswers(existing.id),
        ]);

        return json({
          ...buildSessionPayload(existing, quiz, questions, answers),
          resumed: true,
        });
      }
    }

    const { token, tokenHash } = mintSessionToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + quiz.durationSeconds * 1000);

    const session = await prisma.quizSession.create({
      data: {
        quizId: quiz.id,
        tokenHash,
        fingerprint: fingerprintRequest(request),
        userAgent: request.headers.get("user-agent")?.slice(0, 256) ?? null,
        startedAt: now,
        expiresAt,
      },
    });

    await setSessionCookies(session.id, token);

    const questions = await getQuizQuestions(quiz.id);

    return json(
      {
        ...buildSessionPayload(session, quiz, questions, {}),
        resumed: false,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
