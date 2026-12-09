import { expect } from "vitest";
import { ApiClient, collectKeys } from "./api";

export type QuestionPayload = {
  id: string;
  order: number;
  category: string;
  questionText: string;
  options: string[];
};

export type SessionPayload = {
  sessionId: string;
  resumed: boolean;
  status: string;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  durationSeconds: number;
  totalQuestions: number;
  marksPerQuestion: number;
  passingScore: number;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  remainingTabSwitches: number;
  remainingFullscreenExits: number;
  questions?: QuestionPayload[];
  answers?: Record<string, number>;
};

export type ResultPayload = {
  sessionId: string;
  status: string;
  invalidated: boolean;
  score: number;
  percentage: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  totalQuestions: number;
  marksPerQuestion: number;
  passingScore: number;
  passed: boolean;
  timeTakenSeconds: number;
  violationCount: number;
  startedAt: string;
  submittedAt: string | null;
  expiresAt: string;
  resultUrl: string;
};

export async function startQuiz(client: ApiClient = new ApiClient()): Promise<{
  client: ApiClient;
  body: SessionPayload;
}> {
  const response = await client.start();
  expect(response.status).toBe(201);
  const body = await client.json<SessionPayload>(response);
  expect(body.status).toBe("ACTIVE");
  expect(body.questions).toHaveLength(20);
  return { client, body };
}

export async function answer(
  client: ApiClient,
  questionId: string,
  selectedOption: number,
): Promise<Response> {
  return client.post("/api/quiz/answer", { questionId, selectedOption });
}

export function forbiddenKey(keys: Set<string>): string | null {
  for (const key of keys) {
    if (
      /correctAnswer|correctOption|correctIndex|answerKey|explanation|isCorrect/i.test(
        key,
      )
    ) {
      return key;
    }
  }
  return null;
}

export async function assertNoAnswerLeak(body: unknown): Promise<void> {
  const keys = collectKeys(body);
  const leaked = forbiddenKey(keys);
  expect(leaked, `Response leaked key "${leaked}"`).toBeNull();
}

export function questionKeys(question: QuestionPayload): string[] {
  return Object.keys(question).sort();
}
