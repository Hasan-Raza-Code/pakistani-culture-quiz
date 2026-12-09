import { beforeAll, describe, expect, it } from "vitest";
import { countSessionRows, expireSession, resetSessions } from "../helpers/db";
import { answer, startQuiz } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("POST /api/quiz/answer", () => {
  it("saves a new answer", async () => {
    const { client, body } = await startQuiz();
    const question = body.questions![0]!;

    const response = await answer(client, question.id, 1);
    expect(response.status).toBe(200);
    const payload = await client.json<{ ok: boolean; answeredCount: number }>(
      response,
    );
    expect(payload.ok).toBe(true);
    expect(payload.answeredCount).toBe(1);
  });

  it("updates the same answer instead of duplicating the row", async () => {
    const { client, body } = await startQuiz();
    const question = body.questions![0]!;

    await answer(client, question.id, 1);
    await answer(client, question.id, 3);

    const payload = await client.sessionPayload();
    expect(payload.answers).toEqual({ [question.id]: 3 });
    expect((await countSessionRows(body.sessionId)).answers).toBe(1);
  });

  it("rejects an out-of-range option", async () => {
    const { client, body } = await startQuiz();
    const response = await answer(client, body.questions![0]!.id, 4);
    expect(response.status).toBe(400);
  });

  it("rejects a question that is not part of this quiz", async () => {
    const { client } = await startQuiz();
    const response = await answer(client, "not-a-real-question", 1);
    expect(response.status).toBe(404);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("QUESTION_NOT_FOUND");
  });

  it("rejects answers after the deadline and persists nothing", async () => {
    const { client, body } = await startQuiz();
    await expireSession(body.sessionId);

    const response = await answer(client, body.questions![0]!.id, 1);
    expect(response.status).toBe(409);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("SESSION_EXPIRED");
    expect((await countSessionRows(body.sessionId)).answers).toBe(0);
  });

  it("rejects answers after submission", async () => {
    const { client, body } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    const response = await answer(client, body.questions![0]!.id, 1);
    expect(response.status).toBe(409);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("SESSION_FINALIZED");
  });

  it("rejects answers with a mismatched CSRF header", async () => {
    const { client, body } = await startQuiz();
    const response = await client.post(
      "/api/quiz/answer",
      { questionId: body.questions![0]!.id, selectedOption: 1 },
      { csrf: false, headers: { "x-quiz-csrf": "wrong" } },
    );
    expect(response.status).toBe(403);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("CSRF_FAILED");
  });
});
