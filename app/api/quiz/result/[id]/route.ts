import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import { requireSession } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { ensureFinalized } from "@/lib/quiz/finalize";
import { getResultPayload } from "@/lib/quiz/result-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    enforceRateLimit("result", id);

    const session = await requireSession(id);
    await ensureFinalized(session.id, session.quiz);

    const fresh = await prisma.quizSession.findUnique({
      where: { id },
      include: { quiz: true },
    });

    if (!fresh) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    const result = await getResultPayload(fresh);
    return json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
