import { describe, expect, it } from "vitest";
import { formatPercentage, formatSeconds } from "@/lib/utils";

describe("formatSeconds", () => {
  it("formats a full 15 minute window", () => {
    expect(formatSeconds(900)).toBe("15:00");
  });

  it("pads seconds and minutes", () => {
    expect(formatSeconds(59)).toBe("00:59");
    expect(formatSeconds(0)).toBe("00:00");
    expect(formatSeconds(61)).toBe("01:01");
  });

  it("handles longer than an hour", () => {
    expect(formatSeconds(3601)).toBe("60:01");
  });

  it("clamps negative values and floors fractions", () => {
    expect(formatSeconds(-5)).toBe("00:00");
    expect(formatSeconds(10.9)).toBe("00:10");
  });
});

describe("formatPercentage", () => {
  it("rounds to the nearest whole percent", () => {
    expect(formatPercentage(65.4)).toBe("65%");
    expect(formatPercentage(65.6)).toBe("66%");
  });
});
