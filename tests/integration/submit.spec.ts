import { beforeAll, describe, expect, it } from "vitest";
import {
  correctAnswerByOrder,
  expireSession,
  resetSessions,
} from "../helpers/db";
import { answer, startQuiz, type ResultPayload } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("POST /api/quiz/submit", () => {
  it("scores a perfect attempt at 100 on the server", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();

    for (const question of body.questions!) {
      const correct = keys.get(question.order);
      expect(correct).toBeDefined();
      const save = await answer(client, question.id, correct!);
      expect(save.status).toBe(200);
    }

    const response = await client.post("/api/quiz/submit", { reason: "user" });
    expect(response.status).toBe(200);
    const result = await client.json<ResultPayload>(response);

    expect(result.status).toBe("SUBMITTED");
    expect(result.score).toBe(100);
    expect(result.percentage).toBe(100);
    expect(result.correct).toBe(20);
    expect(result.incorrect).toBe(0);
    expect(result.unanswered).toBe(0);
    expect(result.passed).toBe(true);
    expect(result.timeTakenSeconds).toBeGreaterThanOrEqual(0);
  });

  it("scores an all-wrong attempt at 0", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();

    for (const question of body.questions!) {
      const wrong = (keys.get(question.order)! + 1) % 4;
      await answer(client, question.id, wrong);
    }

    const response = await client.post("/api/quiz/submit", { reason: "user" });
    const result = await client.json<ResultPayload>(response);

    expect(result.score).toBe(0);
    expect(result.correct).toBe(0);
    expect(result.incorrect).toBe(20);
    expect(result.unanswered).toBe(0);
    expect(result.passed).toBe(false);
  });

  it("rejects a duplicate submission with a result link", async () => {
    const { client, body } = await startQuiz();
    const first = await client.post("/api/quiz/submit", { reason: "user" });
    expect(first.status).toBe(200);

    const second = await client.post("/api/quiz/submit", { reason: "user" });
    expect(second.status).toBe(409);
    const payload = await client.json<{
      error: { code: string; resultUrl?: string };
    }>(second);
    expect(payload.error.code).toBe("DUPLICATE_SUBMISSION");
    expect(payload.error.resultUrl).toBe(`/result/${body.sessionId}`);
  });

  it("rejects a forged score or status in the body", async () => {
    const { client } = await startQuiz();
    const response = await client.post("/api/quiz/submit", {
      reason: "user",
      score: 100,
      status: "SUBMITTED",
    });
    expect(response.status).toBe(400);
  });

  it("returns zeroed aggregates for an invalidated attempt", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    for (const question of body.questions!.slice(0, 5)) {
      await answer(client, question.id, keys.get(question.order)!);
    }

    await client.post("/api/quiz/violation", {
      eventId: crypto.randomUUID(),
      type: "TAB_SWITCH",
    });
    await client.post("/api/quiz/violation", {
      eventId: crypto.randomUUID(),
      type: "TAB_SWITCH",
    });

    const response = await client.post("/api/quiz/submit", { reason: "user" });
    expect(response.status).toBe(200);
    const result = await client.json<ResultPayload>(response);
    expect(result.status).toBe("INVALIDATED");
    expect(result.invalidated).toBe(true);
    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.correct).toBe(0);
  });

  it("finalizes an expired attempt as EXPIRED and keeps earned marks", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    const first = body.questions![0]!;
    await answer(client, first.id, keys.get(first.order)!);

    await expireSession(body.sessionId);

    const response = await client.post("/api/quiz/submit", { reason: "timeout" });
    expect(response.status).toBe(200);
    const result = await client.json<ResultPayload>(response);

    expect(result.status).toBe("EXPIRED");
    expect(result.score).toBe(5);
    expect(result.correct).toBe(1);
    expect(result.unanswered).toBe(19);
    expect(result.passed).toBe(false);
    expect(result.timeTakenSeconds).toBe(900);
  });

  it("requires authentication", async () => {
    const { client } = await startQuiz();
    const anonymous = new (await import("../helpers/api")).ApiClient();
    const response = await anonymous.post("/api/quiz/submit", {
      reason: "user",
    });
    expect(response.status).toBe(404);
    void client;
  });
});
