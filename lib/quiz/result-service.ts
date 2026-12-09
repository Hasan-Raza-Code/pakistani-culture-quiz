import "server-only";
import { ApiError } from "@/lib/api/errors";
import { loadAnswerCounts } from "./finalize";
import { buildResultPayload } from "./session-payload";
import type { ActiveQuiz } from "./quiz-config";

export type ResultSession = {
  id: string;
  status: string;
  startedAt: Date;
  expiresAt: Date;
  submittedAt: Date | null;
  score: number | null;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  quiz: ActiveQuiz;
};

export async function getResultPayload(session: ResultSession) {
  if (session.status === "ACTIVE") {
    throw new ApiError(
      409,
      "SESSION_ACTIVE",
      "This attempt is still in progress.",
      { extra: { quizUrl: "/quiz" } },
    );
  }

  const { correct, answered } = await loadAnswerCounts(
    session.id,
    session.status === "EXPIRED" ? session.expiresAt : undefined,
  );
  return buildResultPayload(session, session.quiz, correct, answered);
}
