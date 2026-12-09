import { describe, expect, it } from "vitest";
import { ApiClient } from "../helpers/api";

describe("health endpoint", () => {
  it("reports a healthy environment, database and seeded quiz", async () => {
    const client = new ApiClient();
    const response = await client.get("/api/health");

    expect(response.status).toBe(200);

    const body = await client.json<{
      status: string;
      checks: {
        env: { ok: boolean; missing?: string[] };
        database: { ok: boolean };
        quiz: { ok: boolean; activeQuizzes?: number; questions?: number };
      };
    }>(response);

    expect(body.status).toBe("ok");
    expect(body.checks.env.ok).toBe(true);
    expect(body.checks.env.missing).toBeUndefined();
    expect(body.checks.database.ok).toBe(true);
    expect(body.checks.quiz.ok).toBe(true);
    expect(body.checks.quiz.questions).toBeGreaterThan(0);
  });

  it("never exposes connection strings or secret values", async () => {
    const client = new ApiClient();
    const response = await client.get("/api/health");
    const text = await response.text();

    expect(text).not.toContain("postgresql://");
    expect(text).not.toContain("postgres://");
  });
});
