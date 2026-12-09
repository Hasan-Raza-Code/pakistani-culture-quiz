import { describe, expect, it } from "vitest";
import {
  EXPECTED_DISTRIBUTION,
  QUESTIONS,
  validateSeedContent,
} from "../../prisma/question-bank";

describe("question bank", () => {
  it("contains exactly 20 questions", () => {
    expect(QUESTIONS).toHaveLength(20);
  });

  it("passes its own validation", () => {
    expect(() => validateSeedContent()).not.toThrow();
  });

  it("matches the required category distribution", () => {
    const counts = new Map<string, number>();
    for (const question of QUESTIONS) {
      counts.set(
        question.category,
        (counts.get(question.category) ?? 0) + 1,
      );
    }
    for (const [category, expected] of Object.entries(EXPECTED_DISTRIBUTION)) {
      expect(counts.get(category)).toBe(expected);
    }
  });

  it("has unique order values and unique question text", () => {
    expect(new Set(QUESTIONS.map((q) => q.order)).size).toBe(20);
    expect(new Set(QUESTIONS.map((q) => q.questionText)).size).toBe(20);
  });

  it("has four distinct options and a valid answer index per question", () => {
    for (const question of QUESTIONS) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect([0, 1, 2, 3]).toContain(question.correctAnswer);
      expect(question.explanation.trim().length).toBeGreaterThan(0);
    }
  });

  it("fails validation when a question is removed", () => {
    expect(() => validateSeedContent(QUESTIONS.slice(0, 19))).toThrow(
      /exactly 20 questions/,
    );
  });

  it("fails validation when options are duplicated", () => {
    const broken = [
      {
        ...QUESTIONS[0]!,
        options: ["A", "A", "B", "C"] as [string, string, string, string],
      },
      ...QUESTIONS.slice(1),
    ];
    expect(() => validateSeedContent(broken)).toThrow(/duplicate options/);
  });
});
