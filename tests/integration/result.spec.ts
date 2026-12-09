import { beforeAll, describe, expect, it } from "vitest";
import {
  correctAnswerByOrder,
  expireSession,
  resetSessions,
} from "../helpers/db";
import {
  answer,
  assertNoAnswerLeak,
  startQuiz,
  type ResultPayload,
} from "../helpers/quiz";
import { collectKeys } from "../helpers/api";

beforeAll(async () => {
  await resetSessions();
});

describe("GET /api/quiz/result/[id]", () => {
  it("returns the exact aggregate breakdown for a mixed attempt", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();

    for (const question of body.questions!) {
      const correct = keys.get(question.order)!;
      if (question.order <= 13) {
        await answer(client, question.id, correct);
      } else if (question.order <= 18) {
        await answer(client, question.id, (correct + 1) % 4);
      }
    }

    const submit = await client.post("/api/quiz/submit", { reason: "user" });
    const submitted = await client.json<ResultPayload>(submit);

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    expect(response.status).toBe(200);
    const result = await client.json<ResultPayload>(response);

    expect(result.score).toBe(65);
    expect(result.percentage).toBe(65);
    expect(result.correct).toBe(13);
    expect(result.incorrect).toBe(5);
    expect(result.unanswered).toBe(2);
    expect(result.passed).toBe(true);
    expect(result.timeTakenSeconds).toBe(submitted.timeTakenSeconds);
  });

  it("never exposes question-level correctness", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    await answer(client, body.questions![0]!.id, keys.get(1)!);
    await client.post("/api/quiz/submit", { reason: "user" });

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    const result = await client.json<Record<string, unknown>>(response);

    await assertNoAnswerLeak(result);
    const keysFound = collectKeys(result);
    for (const forbidden of [
      "questions",
      "questionId",
      "answers",
      "selectedOption",
      "isCorrect",
      "correctAnswer",
      "explanation",
      "answerKey",
    ]) {
      expect(keysFound.has(forbidden), `result leaked "${forbidden}"`).toBe(false);
    }
  });

  it("finalizes an expired attempt before returning it", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    await answer(client, body.questions![0]!.id, keys.get(1)!);
    await expireSession(body.sessionId);

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    expect(response.status).toBe(200);
    const result = await client.json<ResultPayload>(response);

    expect(result.status).toBe("EXPIRED");
    expect(result.score).toBe(5);
    expect(result.correct).toBe(1);
    expect(result.unanswered).toBe(19);
  });

  it("returns zeroed aggregates for an invalidated attempt", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    await answer(client, body.questions![0]!.id, keys.get(1)!);

    for (let i = 0; i < 2; i += 1) {
      await client.post("/api/quiz/violation", {
        eventId: crypto.randomUUID(),
        type: "TAB_SWITCH",
      });
    }

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    const result = await client.json<ResultPayload>(response);

    expect(result.status).toBe("INVALIDATED");
    expect(result.invalidated).toBe(true);
    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.correct).toBe(0);
    expect(result.unanswered).toBe(20);
  });
});
