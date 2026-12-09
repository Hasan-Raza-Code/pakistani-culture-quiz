import { beforeAll, describe, expect, it } from "vitest";
import { correctAnswerByOrder, expireSession, resetSessions } from "../helpers/db";
import {
  answer,
  startQuiz,
  type ResultPayload,
  type SessionPayload,
} from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("server-authoritative timer", () => {
  it("keeps the same window across reloads and restarts", async () => {
    const { client, body } = await startQuiz();

    const first = (await client.sessionPayload()) as unknown as SessionPayload;
    const second = (await client.sessionPayload()) as unknown as SessionPayload;

    expect(first.expiresAt).toBe(body.expiresAt);
    expect(second.expiresAt).toBe(body.expiresAt);

    const resumed = await client.start();
    expect(resumed.status).toBe(200);
    const resumedBody = await client.json<SessionPayload>(resumed);
    expect(resumedBody.sessionId).toBe(body.sessionId);
    expect(resumedBody.expiresAt).toBe(body.expiresAt);
  });

  it("refuses to resume an expired session and returns a terminal payload", async () => {
    const { client, body } = await startQuiz();
    await expireSession(body.sessionId);

    const response = await client.get(`/api/quiz/session/${body.sessionId}`);
    const payload = await client.json<{
      status: string;
      questions?: unknown;
      resultUrl: string;
    }>(response);

    expect(payload.status).toBe("EXPIRED");
    expect(payload.questions).toBeUndefined();
    expect(payload.resultUrl).toBe(`/result/${body.sessionId}`);
  });

  it("starts a new attempt only after the previous one is final", async () => {
    const { client, body } = await startQuiz();
    await expireSession(body.sessionId);

    const resumed = await client.get(`/api/quiz/session/${body.sessionId}`);
    expect((await client.json<{ status: string }>(resumed)).status).toBe(
      "EXPIRED",
    );

    const fresh = await client.start();
    expect(fresh.status).toBe(201);
    const freshBody = await client.json<SessionPayload>(fresh);
    expect(freshBody.sessionId).not.toBe(body.sessionId);
    expect(freshBody.status).toBe("ACTIVE");
    expect(
      new Date(freshBody.expiresAt).getTime() -
        new Date(freshBody.startedAt).getTime(),
    ).toBe(900_000);
  });

  it("blocks answers after expiry even if the deadline passes mid-attempt", async () => {
    const { client, body } = await startQuiz();
    const keys = await correctAnswerByOrder();
    const question = body.questions![0]!;

    expect((await answer(client, question.id, keys.get(1)!)).status).toBe(200);
    await expireSession(body.sessionId);

    const blocked = await answer(client, body.questions![1]!.id, 0);
    expect(blocked.status).toBe(409);
    const payload = await client.json<{ error: { code: string } }>(blocked);
    expect(payload.error.code).toBe("SESSION_EXPIRED");
  });

  it("scores a timeout submit at the deadline", async () => {
    const { client, body } = await startQuiz();
    await expireSession(body.sessionId);

    const response = await client.post("/api/quiz/submit", { reason: "timeout" });
    const result = await client.json<ResultPayload>(response);

    expect(result.status).toBe("EXPIRED");
    expect(result.timeTakenSeconds).toBe(900);
    expect(result.submittedAt).not.toBeNull();
  });
});
