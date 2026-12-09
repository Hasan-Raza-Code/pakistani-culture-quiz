import { beforeAll, describe, expect, it } from "vitest";
import { resetSessions } from "../helpers/db";
import { ApiClient, collectKeys } from "../helpers/api";
import {
  answer,
  assertNoAnswerLeak,
  startQuiz,
  type SessionPayload,
} from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

function assertNoSecretKeys(body: unknown, label: string): void {
  const keys = collectKeys(body);
  for (const key of keys) {
    expect(
      /correctAnswer|explanation|isCorrect|answerKey/i.test(key),
      `${label} leaked key ${key}`,
    ).toBe(false);
  }
}

describe("answer confidentiality", () => {
  it("keeps answer keys out of every public response", async () => {
    const { client, body } = await startQuiz();
    assertNoSecretKeys(body, "start");

    const question = body.questions![0]!;

    const session = await client.get(`/api/quiz/session/${body.sessionId}`);
    assertNoSecretKeys(await client.json(session), "session");

    const save = await answer(client, question.id, 0);
    assertNoSecretKeys(await client.json<Record<string, unknown>>(save), "answer");

    const violation = await client.post("/api/quiz/violation", {
      eventId: crypto.randomUUID(),
      type: "COPY",
      metadata: { key: "c" },
    });
    assertNoSecretKeys(
      await client.json<Record<string, unknown>>(violation),
      "violation",
    );

    const submit = await client.post("/api/quiz/submit", { reason: "user" });
    const result = await client.json<Record<string, unknown>>(submit);
    assertNoSecretKeys(result, "submit");
    await assertNoAnswerLeak(result);

    const resultGet = await client.get(`/api/quiz/result/${body.sessionId}`);
    const resultBody = await client.json<Record<string, unknown>>(resultGet);
    assertNoSecretKeys(resultBody, "result");
    await assertNoAnswerLeak(resultBody);

    expect(resultBody.questions).toBeUndefined();
    expect(resultBody.answers).toBeUndefined();
  });

  it("does not include the answer key in resumed session payloads", async () => {
    const { client } = await startQuiz();
    const resumed = await client.start();
    const payload = await client.json<SessionPayload>(resumed);
    assertNoSecretKeys(payload, "resume");
  });

  it("returns 404 rather than leaking existence for unknown sessions", async () => {
    const client = new ApiClient();
    const response = await client.get("/api/quiz/session/unknown-session-id");
    expect(response.status).toBe(404);
    assertNoSecretKeys(await client.json(response), "error");
  });
});
