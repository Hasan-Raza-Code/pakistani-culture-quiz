import { describe, expect, it } from "vitest";
import {
  computeScore,
  computeTimeTakenSeconds,
  zeroSummary,
} from "@/lib/quiz/scoring";

const config = {
  totalQuestions: 20,
  marksPerQuestion: 5,
  passingScore: 50,
};

describe("computeScore", () => {
  it("scores an empty attempt as zero with 20 unanswered", () => {
    const result = computeScore(0, 0, config);
    expect(result).toEqual({
      correct: 0,
      incorrect: 0,
      unanswered: 20,
      score: 0,
      percentage: 0,
      passed: false,
    });
  });

  it("passes exactly at the 50 mark boundary", () => {
    const result = computeScore(10, 10, config);
    expect(result.score).toBe(50);
    expect(result.percentage).toBe(50);
    expect(result.passed).toBe(true);
  });

  it("fails just below the passing mark", () => {
    const result = computeScore(9, 10, config);
    expect(result.score).toBe(45);
    expect(result.passed).toBe(false);
  });

  it("counts incorrect and unanswered separately", () => {
    const result = computeScore(13, 18, config);
    expect(result.correct).toBe(13);
    expect(result.incorrect).toBe(5);
    expect(result.unanswered).toBe(2);
    expect(result.score).toBe(65);
    expect(result.passed).toBe(true);
  });

  it("scores a perfect attempt at 100", () => {
    const result = computeScore(20, 20, config);
    expect(result.score).toBe(100);
    expect(result.percentage).toBe(100);
    expect(result.passed).toBe(true);
  });

  it("clamps impossible inputs instead of exceeding the maximum", () => {
    const result = computeScore(25, 25, config);
    expect(result.correct).toBe(20);
    expect(result.incorrect).toBe(0);
    expect(result.unanswered).toBe(0);
    expect(result.score).toBe(100);
  });

  it("never reports a negative incorrect count", () => {
    const result = computeScore(5, 0, config);
    expect(result.correct).toBe(0);
    expect(result.incorrect).toBe(0);
    expect(result.unanswered).toBe(20);
  });
});

describe("zeroSummary", () => {
  it("zeroes every field for invalidated attempts", () => {
    expect(zeroSummary(config)).toEqual({
      correct: 0,
      incorrect: 0,
      unanswered: 20,
      score: 0,
      percentage: 0,
      passed: false,
    });
  });
});

describe("computeTimeTakenSeconds", () => {
  const startedAt = new Date("2026-01-01T10:00:00.000Z");
  const expiresAt = new Date("2026-01-01T10:15:00.000Z");

  it("reports elapsed seconds for an early submission", () => {
    const submittedAt = new Date("2026-01-01T10:08:32.000Z");
    expect(computeTimeTakenSeconds(startedAt, submittedAt, expiresAt)).toBe(512);
  });

  it("clamps to the full duration when submitted late", () => {
    const submittedAt = new Date("2026-01-01T10:20:00.000Z");
    expect(computeTimeTakenSeconds(startedAt, submittedAt, expiresAt)).toBe(900);
  });

  it("never returns a negative duration", () => {
    const submittedAt = new Date("2026-01-01T09:59:00.000Z");
    expect(computeTimeTakenSeconds(startedAt, submittedAt, expiresAt)).toBe(0);
  });
});
