import { describe, expect, it } from "vitest";
import {
  evaluateViolation,
  isInvalidatingType,
  MAX_FULLSCREEN_EXITS,
  MAX_TAB_SWITCHES,
} from "@/lib/quiz/violations";

const base = { tabSwitchCount: 0, fullscreenExitCount: 0 };

describe("evaluateViolation", () => {
  it("issues a warning on the first tab switch", () => {
    const outcome = evaluateViolation("TAB_SWITCH", base);
    expect(outcome.tabSwitchCount).toBe(1);
    expect(outcome.remainingTabSwitches).toBe(MAX_TAB_SWITCHES - 1);
    expect(outcome.invalidates).toBe(false);
  });

  it("invalidates on the second tab switch", () => {
    const outcome = evaluateViolation("TAB_SWITCH", {
      ...base,
      tabSwitchCount: 1,
    });
    expect(outcome.tabSwitchCount).toBe(2);
    expect(outcome.remainingTabSwitches).toBe(0);
    expect(outcome.invalidates).toBe(true);
  });

  it("invalidates on the second fullscreen exit", () => {
    const outcome = evaluateViolation("FULLSCREEN_EXIT", {
      ...base,
      fullscreenExitCount: 1,
    });
    expect(outcome.fullscreenExitCount).toBe(MAX_FULLSCREEN_EXITS);
    expect(outcome.invalidates).toBe(true);
  });

  it("never invalidates for clipboard violations", () => {
    for (const type of ["COPY", "PASTE", "CUT"] as const) {
      const outcome = evaluateViolation(type, {
        tabSwitchCount: 1,
        fullscreenExitCount: 1,
      });
      expect(outcome.invalidates).toBe(false);
      expect(outcome.tabSwitchCount).toBe(1);
      expect(outcome.fullscreenExitCount).toBe(1);
    }
  });

  it("never invalidates for devtools or network events", () => {
    for (const type of [
      "DEVTOOLS_SHORTCUT",
      "DEVTOOLS_HEURISTIC",
      "CONTEXT_MENU",
      "NETWORK_OFFLINE",
    ] as const) {
      expect(evaluateViolation(type, base).invalidates).toBe(false);
    }
  });

  it("keeps tab and fullscreen strikes independent", () => {
    const outcome = evaluateViolation("FULLSCREEN_EXIT", {
      tabSwitchCount: 1,
      fullscreenExitCount: 0,
    });
    expect(outcome.tabSwitchCount).toBe(1);
    expect(outcome.fullscreenExitCount).toBe(1);
    expect(outcome.invalidates).toBe(false);
  });
});

describe("isInvalidatingType", () => {
  it("only classifies tab switch and fullscreen exit as invalidating", () => {
    expect(isInvalidatingType("TAB_SWITCH")).toBe(true);
    expect(isInvalidatingType("FULLSCREEN_EXIT")).toBe(true);
    expect(isInvalidatingType("COPY")).toBe(false);
    expect(isInvalidatingType("DEVTOOLS_HEURISTIC")).toBe(false);
  });
});
