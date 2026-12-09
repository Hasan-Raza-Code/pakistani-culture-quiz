export type ScoreConfig = {
  totalQuestions: number;
  marksPerQuestion: number;
  passingScore: number;
};

export type ScoreSummary = {
  correct: number;
  incorrect: number;
  unanswered: number;
  score: number;
  percentage: number;
  passed: boolean;
};

export function computeScore(
  correct: number,
  answered: number,
  config: ScoreConfig,
): ScoreSummary {
  const safeAnswered = Math.max(
    0,
    Math.min(config.totalQuestions, Math.trunc(answered)),
  );
  const safeCorrect = Math.max(0, Math.min(safeAnswered, Math.trunc(correct)));
  const incorrect = safeAnswered - safeCorrect;
  const unanswered = Math.max(0, config.totalQuestions - safeAnswered);
  const score = safeCorrect * config.marksPerQuestion;
  const maxScore = config.totalQuestions * config.marksPerQuestion;
  const percentage = maxScore === 0 ? 0 : Math.round((score / maxScore) * 100);

  return {
    correct: safeCorrect,
    incorrect,
    unanswered,
    score,
    percentage,
    passed: score >= config.passingScore,
  };
}

export function computeTimeTakenSeconds(
  startedAt: Date,
  submittedAt: Date | null,
  expiresAt: Date,
): number {
  const end = submittedAt ?? expiresAt;
  const seconds = Math.floor((end.getTime() - startedAt.getTime()) / 1000);
  const maxSeconds = Math.max(
    0,
    Math.floor((expiresAt.getTime() - startedAt.getTime()) / 1000),
  );
  return Math.max(0, Math.min(maxSeconds, seconds));
}

export function zeroSummary(config: ScoreConfig): ScoreSummary {
  return {
    correct: 0,
    incorrect: 0,
    unanswered: config.totalQuestions,
    score: 0,
    percentage: 0,
    passed: false,
  };
}
