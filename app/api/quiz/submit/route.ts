import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import { readSessionIdentity, requireSession } from "@/lib/auth/session";
import { assertCsrf } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { parseJson, submitSchema } from "@/lib/validation";
import { finalizeSubmission } from "@/lib/quiz/finalize";

export async function POST(request: Request) {
  try {
    const identity = await readSessionIdentity();
    if (!identity) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    enforceRateLimit("submit", identity.sessionId);
    await assertCsrf(request);

    await parseJson(request, submitSchema);

    const session = await requireSession(identity.sessionId);
    const result = await finalizeSubmission(session.id, session.quiz);

    return json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
