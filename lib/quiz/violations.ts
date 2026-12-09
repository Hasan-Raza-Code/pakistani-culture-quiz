import type { SecurityEventTypeInput } from "@/lib/validation";

export const MAX_TAB_SWITCHES = 2;
export const MAX_FULLSCREEN_EXITS = 2;

export type ViolationState = {
  tabSwitchCount: number;
  fullscreenExitCount: number;
};

export type ViolationOutcome = {
  tabSwitchCount: number;
  fullscreenExitCount: number;
  invalidates: boolean;
  remainingTabSwitches: number;
  remainingFullscreenExits: number;
};

export function evaluateViolation(
  type: SecurityEventTypeInput,
  current: ViolationState,
): ViolationOutcome {
  const tabSwitchCount =
    current.tabSwitchCount + (type === "TAB_SWITCH" ? 1 : 0);
  const fullscreenExitCount =
    current.fullscreenExitCount + (type === "FULLSCREEN_EXIT" ? 1 : 0);

  const invalidates =
    tabSwitchCount >= MAX_TAB_SWITCHES ||
    fullscreenExitCount >= MAX_FULLSCREEN_EXITS;

  return {
    tabSwitchCount,
    fullscreenExitCount,
    invalidates,
    remainingTabSwitches: Math.max(0, MAX_TAB_SWITCHES - tabSwitchCount),
    remainingFullscreenExits: Math.max(
      0,
      MAX_FULLSCREEN_EXITS - fullscreenExitCount,
    ),
  };
}

export function isInvalidatingType(type: SecurityEventTypeInput): boolean {
  return type === "TAB_SWITCH" || type === "FULLSCREEN_EXIT";
}
