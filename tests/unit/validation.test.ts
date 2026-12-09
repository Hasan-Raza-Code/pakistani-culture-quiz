import { describe, expect, it } from "vitest";
import {
  answerSchema,
  startSchema,
  submitSchema,
  violationSchema,
} from "@/lib/validation";

const uuid = "8c1a8f4e-6f8b-4a0e-9d43-1b2f0f0f9a11";

describe("startSchema", () => {
  it("accepts an explicit acceptance", () => {
    expect(startSchema.safeParse({ acceptRules: true }).success).toBe(true);
  });

  it("rejects acceptance false", () => {
    expect(startSchema.safeParse({ acceptRules: false }).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(
      startSchema.safeParse({ acceptRules: true, startedAt: "2026-01-01" })
        .success,
    ).toBe(false);
  });
});

describe("answerSchema", () => {
  it("accepts an option index between 0 and 3", () => {
    for (const option of [0, 1, 2, 3]) {
      expect(
        answerSchema.safeParse({ questionId: "q1", selectedOption: option })
          .success,
      ).toBe(true);
    }
  });

  it("rejects out-of-range or fractional options", () => {
    for (const option of [-1, 4, 1.5]) {
      expect(
        answerSchema.safeParse({ questionId: "q1", selectedOption: option })
          .success,
      ).toBe(false);
    }
  });

  it("rejects a client-provided score", () => {
    expect(
      answerSchema.safeParse({
        questionId: "q1",
        selectedOption: 1,
        score: 100,
      }).success,
    ).toBe(false);
  });

  it("rejects an empty question id", () => {
    expect(
      answerSchema.safeParse({ questionId: "", selectedOption: 1 }).success,
    ).toBe(false);
  });
});

describe("violationSchema", () => {
  it("accepts a valid event", () => {
    expect(
      violationSchema.safeParse({
        eventId: uuid,
        type: "TAB_SWITCH",
        metadata: { hidden: true },
      }).success,
    ).toBe(true);
  });

  it("rejects a non-uuid event id", () => {
    expect(
      violationSchema.safeParse({ eventId: "evt-1", type: "TAB_SWITCH" })
        .success,
    ).toBe(false);
  });

  it("rejects an unknown event type", () => {
    expect(
      violationSchema.safeParse({ eventId: uuid, type: "SCREENSHOT" }).success,
    ).toBe(false);
  });

  it("rejects metadata larger than 1 KB", () => {
    const metadata = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [
        `key${index}`,
        "x".repeat(40),
      ]),
    );
    expect(
      violationSchema.safeParse({ eventId: uuid, type: "COPY", metadata })
        .success,
    ).toBe(false);
  });

  it("rejects nested metadata objects", () => {
    expect(
      violationSchema.safeParse({
        eventId: uuid,
        type: "COPY",
        metadata: { nested: { a: 1 } },
      }).success,
    ).toBe(false);
  });
});

describe("submitSchema", () => {
  it("accepts the allowed reasons", () => {
    expect(submitSchema.safeParse({ reason: "user" }).success).toBe(true);
    expect(submitSchema.safeParse({ reason: "timeout" }).success).toBe(true);
  });

  it("rejects a forged score or status", () => {
    expect(
      submitSchema.safeParse({ reason: "user", score: 100 }).success,
    ).toBe(false);
    expect(
      submitSchema.safeParse({ reason: "user", status: "SUBMITTED" }).success,
    ).toBe(false);
  });

  it("rejects an unknown reason", () => {
    expect(submitSchema.safeParse({ reason: "cheat" }).success).toBe(false);
  });
});
