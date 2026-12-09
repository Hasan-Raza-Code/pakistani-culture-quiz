import { beforeAll, describe, expect, it } from "vitest";
import { resetSessions } from "../helpers/db";
import { ApiClient } from "../helpers/api";
import {
  answer,
  assertNoAnswerLeak,
  questionKeys,
  startQuiz,
  type SessionPayload,
} from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("GET /api/quiz/session/[id]", () => {
  it("returns exactly 20 questions with four distinct options each", async () => {
    const { client, body } = await startQuiz();
    const response = await client.get(`/api/quiz/session/${body.sessionId}`);
    expect(response.status).toBe(200);

    const payload = await client.json<SessionPayload>(response);
    expect(payload.questions).toHaveLength(20);

    const orders = payload.questions!.map((question) => question.order);
    expect(orders).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));

    for (const question of payload.questions!) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.questionText.length).toBeGreaterThan(0);
      expect(questionKeys(question)).toEqual([
        "category",
        "id",
        "options",
        "order",
        "questionText",
      ]);
    }

    await assertNoAnswerLeak(payload);
    expect(payload.answers).toEqual({});
  });

  it("returns saved answers after autosave", async () => {
    const { client, body } = await startQuiz();
    const first = body.questions![0]!;

    const save = await answer(client, first.id, 2);
    expect(save.status).toBe(200);

    const payload = await client.sessionPayload();
    expect(payload.answers).toEqual({ [first.id]: 2 });
    expect(payload.answeredCount).toBe(1);
  });

  it("returns a terminal payload without questions after submission", async () => {
    const { client, body } = await startQuiz();
    const submit = await client.post("/api/quiz/submit", { reason: "user" });
    expect(submit.status).toBe(200);

    const response = await client.get(`/api/quiz/session/${body.sessionId}`);
    const payload = await client.json<{
      status: string;
      questions?: unknown;
      resultUrl: string;
    }>(response);

    expect(payload.status).toBe("SUBMITTED");
    expect(payload.questions).toBeUndefined();
    expect(payload.resultUrl).toBe(`/result/${body.sessionId}`);
    await assertNoAnswerLeak(payload);
  });

  it("rejects a foreign session id even with a valid cookie", async () => {
    const { body: victim } = await startQuiz();
    const attacker = new ApiClient();
    await attacker.start();

    const response = await attacker.get(`/api/quiz/session/${victim.sessionId}`);
    expect(response.status).toBe(404);
  });

  it("rejects requests with no session cookie", async () => {
    const { body } = await startQuiz();
    const anonymous = new ApiClient();

    const response = await anonymous.get(`/api/quiz/session/${body.sessionId}`);
    expect(response.status).toBe(404);
    const payload = await anonymous.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("SESSION_NOT_FOUND");
  });

  it("rejects an unknown session id", async () => {
    const { client } = await startQuiz();
    const response = await client.get("/api/quiz/session/does-not-exist");
    expect(response.status).toBe(404);
  });
});
