import "server-only";
import { computeScore, computeTimeTakenSeconds, zeroSummary } from "./scoring";
import type { ActiveQuiz } from "./quiz-config";

export type ClientQuestion = {
  id: string;
  order: number;
  category: string;
  questionText: string;
  options: string[];
};

type SessionShape = {
  id: string;
  status: string;
  startedAt: Date;
  expiresAt: Date;
  submittedAt: Date | null;
  score: number | null;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
};

export function buildSessionPayload(
  session: SessionShape,
  quiz: ActiveQuiz,
  questions: ClientQuestion[],
  answers: Record<string, number>,
) {
  return {
    sessionId: session.id,
    resumed: false,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    serverNow: new Date().toISOString(),
    durationSeconds: quiz.durationSeconds,
    totalQuestions: quiz.totalQuestions,
    marksPerQuestion: quiz.marksPerQuestion,
    passingScore: quiz.passingScore,
    violationCount: session.violationCount,
    tabSwitchCount: session.tabSwitchCount,
    fullscreenExitCount: session.fullscreenExitCount,
    remainingTabSwitches: Math.max(0, 2 - session.tabSwitchCount),
    remainingFullscreenExits: Math.max(0, 2 - session.fullscreenExitCount),
    questions,
    answers,
    answeredCount: Object.keys(answers).length,
  };
}

export function buildTerminalPayload(session: SessionShape) {
  return {
    sessionId: session.id,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    submittedAt: session.submittedAt?.toISOString() ?? null,
    serverNow: new Date().toISOString(),
    resultUrl: `/result/${session.id}`,
  };
}

export function buildResultPayload(
  session: SessionShape,
  quiz: ActiveQuiz,
  correct: number,
  answered: number,
) {
  const config = {
    totalQuestions: quiz.totalQuestions,
    marksPerQuestion: quiz.marksPerQuestion,
    passingScore: quiz.passingScore,
  };

  const invalidated = session.status === "INVALIDATED";
  const summary = invalidated
    ? zeroSummary(config)
    : computeScore(correct, answered, config);

  return {
    sessionId: session.id,
    status: session.status,
    invalidated,
    ...summary,
    totalQuestions: quiz.totalQuestions,
    marksPerQuestion: quiz.marksPerQuestion,
    passingScore: quiz.passingScore,
    timeTakenSeconds: computeTimeTakenSeconds(
      session.startedAt,
      session.submittedAt,
      session.expiresAt,
    ),
    violationCount: session.violationCount,
    startedAt: session.startedAt.toISOString(),
    submittedAt: session.submittedAt?.toISOString() ?? null,
    expiresAt: session.expiresAt.toISOString(),
    resultUrl: `/result/${session.id}`,
  };
}
