import { beforeAll, describe, expect, it } from "vitest";
import { db, resetSessions } from "../helpers/db";
import { ApiClient } from "../helpers/api";
import { assertNoAnswerLeak, startQuiz } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

function cookieFlags(response: Response): string {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const values =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : [response.headers.get("set-cookie") ?? ""];
  return values.join("\n");
}

describe("POST /api/quiz/start", () => {
  it("creates a session with a 15 minute server-timed window", async () => {
    const client = new ApiClient();
    const response = await client.start();
    expect(response.status).toBe(201);

    const body = await client.json<{
      sessionId: string;
      status: string;
      startedAt: string;
      expiresAt: string;
      durationSeconds: number;
      totalQuestions: number;
      marksPerQuestion: number;
      questions: unknown[];
    }>(response);

    expect(body.status).toBe("ACTIVE");
    expect(body.durationSeconds).toBe(900);
    expect(body.totalQuestions).toBe(20);
    expect(body.marksPerQuestion).toBe(5);
    expect(body.questions).toHaveLength(20);
    expect(
      new Date(body.expiresAt).getTime() - new Date(body.startedAt).getTime(),
    ).toBe(900_000);
    await assertNoAnswerLeak(body);
  });

  it("sets HttpOnly, SameSite=Lax session and readable CSRF cookies", async () => {
    const client = new ApiClient();
    const response = await client.start();
    const flags = cookieFlags(response);

    expect(flags).toMatch(/qz_session=[^;]+/);
    expect(flags).toMatch(/HttpOnly/i);
    expect(flags).toMatch(/SameSite=Lax/i);
    expect(flags).toMatch(/Path=\//);
    expect(flags).toMatch(/qz_csrf=[^;]+/);
    expect(client.csrfToken.length).toBeGreaterThan(20);
  });

  it("rejects rules that were not accepted", async () => {
    const client = new ApiClient();
    const response = await client.post(
      "/api/quiz/start",
      { acceptRules: false },
      { csrf: false },
    );
    expect(response.status).toBe(400);
    const body = await client.json<{ error: { code: string } }>(response);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unknown fields such as a client-supplied start time", async () => {
    const client = new ApiClient();
    const response = await client.post(
      "/api/quiz/start",
      { acceptRules: true, startedAt: "2020-01-01T00:00:00.000Z" },
      { csrf: false },
    );
    expect(response.status).toBe(400);
  });

  it("resumes an existing active session without resetting the timer", async () => {
    const { client, body: first } = await startQuiz();
    const second = await client.start();
    expect(second.status).toBe(200);

    const body = await client.json<{ resumed: boolean; sessionId: string; expiresAt: string }>(
      second,
    );
    expect(body.resumed).toBe(true);
    expect(body.sessionId).toBe(first.sessionId);
    expect(body.expiresAt).toBe(first.expiresAt);
  });

  it("returns 404 when no quiz is active", async () => {
    const quiz = await db.quiz.findFirstOrThrow({ where: { isActive: true } });
    await db.quiz.update({ where: { id: quiz.id }, data: { isActive: false } });

    try {
      const client = new ApiClient();
      const response = await client.start();
      expect(response.status).toBe(404);
      const body = await client.json<{ error: { code: string } }>(response);
      expect(body.error.code).toBe("QUIZ_NOT_AVAILABLE");
    } finally {
      await db.quiz.update({ where: { id: quiz.id }, data: { isActive: true } });
    }
  });
});
