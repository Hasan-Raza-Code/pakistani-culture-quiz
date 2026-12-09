import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit, resetRateLimiter } from "@/lib/security/rate-limit";

const START = Date.UTC(2026, 0, 1, 10, 0, 0);

describe("in-memory rate limiter", () => {
  beforeEach(() => {
    resetRateLimiter();
  });

  it("allows the configured burst and rejects the next request with Retry-After", () => {
    for (let i = 0; i < 5; i += 1) {
      expect(() =>
        enforceRateLimit("startMinute", "1.2.3.4", START),
      ).not.toThrow();
    }

    let caught: unknown;
    try {
      enforceRateLimit("startMinute", "1.2.3.4", START);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.status).toBe(429);
    expect(apiError.code).toBe("RATE_LIMITED");
    expect(apiError.retryAfter).toBeGreaterThan(0);
  });

  it("refills tokens over time", () => {
    for (let i = 0; i < 5; i += 1) {
      enforceRateLimit("startMinute", "5.6.7.8", START);
    }
    expect(() => enforceRateLimit("startMinute", "5.6.7.8", START)).toThrow();

    // 5 tokens per 60 s = one token every 12 s.
    expect(() =>
      enforceRateLimit("startMinute", "5.6.7.8", START + 12_500),
    ).not.toThrow();
  });

  it("keys buckets independently per client", () => {
    for (let i = 0; i < 5; i += 1) {
      enforceRateLimit("startMinute", "9.9.9.9", START);
    }
    expect(() =>
      enforceRateLimit("startMinute", "9.9.9.10", START),
    ).not.toThrow();
  });

  it("keys policies independently", () => {
    for (let i = 0; i < 5; i += 1) {
      enforceRateLimit("submit", "session-1", START);
    }
    expect(() => enforceRateLimit("submit", "session-1", START)).toThrow();
    expect(() =>
      enforceRateLimit("answer", "session-1", START),
    ).not.toThrow();
  });

  it("rejects a violation burst after the policy capacity", () => {
    for (let i = 0; i < 30; i += 1) {
      enforceRateLimit("violation", "session-2", START);
    }
    expect(() =>
      enforceRateLimit("violation", "session-2", START),
    ).toThrow();
  });
});
