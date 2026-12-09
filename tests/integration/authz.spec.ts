import { beforeAll, describe, expect, it } from "vitest";
import { resetSessions } from "../helpers/db";
import { ApiClient, tamperCookie } from "../helpers/api";
import { startQuiz } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

describe("authorization", () => {
  it("hides results from clients without a session cookie", async () => {
    const { client, body } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    const anonymous = new ApiClient();
    const api = await anonymous.get(`/api/quiz/result/${body.sessionId}`);
    expect(api.status).toBe(404);

    const page = await anonymous.get(`/result/${body.sessionId}`);
    expect(page.status).toBe(404);
  });

  it("hides results from a different valid session", async () => {
    const { client: owner, body } = await startQuiz();
    await owner.post("/api/quiz/submit", { reason: "user" });

    const other = new ApiClient();
    await other.start();

    const api = await other.get(`/api/quiz/result/${body.sessionId}`);
    expect(api.status).toBe(404);

    const page = await other.get(`/result/${body.sessionId}`);
    expect(page.status).toBe(404);
  });

  it("rejects a tampered token even when the session id is correct", async () => {
    const { client, body } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    const raw = client.sessionCookie!;
    client.cookies.set("qz_session", tamperCookie(raw));

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    expect(response.status).toBe(404);
  });

  it("rejects a token with no dot separator", async () => {
    const { client, body } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    client.cookies.set("qz_session", body.sessionId);

    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    expect(response.status).toBe(404);
  });

  it("refuses to expose a result while the attempt is still active", async () => {
    const { client, body } = await startQuiz();
    const response = await client.get(`/api/quiz/result/${body.sessionId}`);
    expect(response.status).toBe(409);

    const payload = await client.json<{ error: { code: string; quizUrl?: string } }>(
      response,
    );
    expect(payload.error.code).toBe("SESSION_ACTIVE");
    expect(payload.error.quizUrl).toBe("/quiz");
  });

  it("serves the result page to the owner after submission", async () => {
    const { client, body } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    const page = await client.get(`/result/${body.sessionId}`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Your score");
  });
});
