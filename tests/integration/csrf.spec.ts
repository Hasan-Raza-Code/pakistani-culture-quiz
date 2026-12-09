import { beforeAll, describe, expect, it } from "vitest";
import { resetSessions } from "../helpers/db";
import { ApiClient } from "../helpers/api";
import { startQuiz } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("CSRF and origin checks", () => {
  it("rejects a state-changing POST with no CSRF header", async () => {
    const { client, body } = await startQuiz();
    const response = await client.post(
      "/api/quiz/answer",
      { questionId: body.questions![0]!.id, selectedOption: 1 },
      { csrf: false },
    );
    expect(response.status).toBe(403);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("CSRF_FAILED");
  });

  it("rejects a mismatched CSRF header", async () => {
    const { client, body } = await startQuiz();
    const response = await client.post(
      "/api/quiz/answer",
      { questionId: body.questions![0]!.id, selectedOption: 1 },
      { headers: { "x-quiz-csrf": "definitely-wrong" } },
    );
    expect(response.status).toBe(403);
  });

  it("rejects a cross-origin request even with a valid CSRF token", async () => {
    const { client, body } = await startQuiz();
    const response = await client.post(
      "/api/quiz/answer",
      { questionId: body.questions![0]!.id, selectedOption: 1 },
      { origin: "https://evil.example" },
    );
    expect(response.status).toBe(403);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("BAD_ORIGIN");
  });

  it("accepts a same-origin request with a valid CSRF token", async () => {
    const { client, body } = await startQuiz();
    const origin = new URL(
      (process.env.APP_URL ?? "http://localhost:3100") + "/rules",
    ).origin;
    const response = await client.post(
      "/api/quiz/answer",
      { questionId: body.questions![0]!.id, selectedOption: 1 },
      { origin },
    );
    expect(response.status).toBe(200);
  });

  it("rejects cross-origin start requests", async () => {
    const client = new ApiClient();
    const response = await client.post(
      "/api/quiz/start",
      { acceptRules: true },
      { csrf: false, origin: "https://evil.example" },
    );
    expect(response.status).toBe(403);
  });
});
