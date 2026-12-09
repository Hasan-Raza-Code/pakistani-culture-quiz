import { describe, expect, it } from "vitest";
import { ApiClient } from "../helpers/api";

describe("rate limiting", () => {
  it("returns 429 with Retry-After after the start burst is exhausted", async () => {
    const client = new ApiClient("203.0.113.77");

    for (let i = 0; i < 5; i += 1) {
      const response = await client.start();
      expect([200, 201]).toContain(response.status);
    }

    const limited = await client.start();
    expect(limited.status).toBe(429);

    const retryAfter = Number(limited.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);

    const payload = await client.json<{
      error: { code: string; retryAfter: number };
    }>(limited);
    expect(payload.error.code).toBe("RATE_LIMITED");
    expect(payload.error.retryAfter).toBeGreaterThan(0);
  });
});
