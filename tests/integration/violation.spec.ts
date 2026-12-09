import { beforeAll, describe, expect, it } from "vitest";
import { countSessionRows, resetSessions } from "../helpers/db";
import { ApiClient } from "../helpers/api";
import { answer, startQuiz } from "../helpers/quiz";

beforeAll(async () => {
  await resetSessions();
});

type ViolationResponse = {
  status: string;
  duplicate: boolean;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  remainingTabSwitches: number;
  remainingFullscreenExits: number;
  invalidated: boolean;
};

async function postViolation(
  client: Awaited<ReturnType<typeof startQuiz>>["client"],
  type: string,
  eventId = crypto.randomUUID(),
  metadata?: Record<string, unknown>,
): Promise<Response> {
  return client.post("/api/quiz/violation", { eventId, type, metadata });
}

describe("POST /api/quiz/violation", () => {
  it("records the first tab switch as a warning", async () => {
    const { client, body } = await startQuiz();
    const response = await postViolation(client, "TAB_SWITCH", crypto.randomUUID(), {
      hidden: true,
    });
    expect(response.status).toBe(200);

    const payload = await client.json<ViolationResponse>(response);
    expect(payload.status).toBe("ACTIVE");
    expect(payload.violationCount).toBe(1);
    expect(payload.tabSwitchCount).toBe(1);
    expect(payload.remainingTabSwitches).toBe(1);
    expect(payload.invalidated).toBe(false);
    expect(await countSessionRows(body.sessionId)).toEqual({
      answers: 0,
      events: 1,
    });
  });

  it("is idempotent for a repeated event id", async () => {
    const { client, body } = await startQuiz();
    const eventId = crypto.randomUUID();

    const first = await postViolation(client, "TAB_SWITCH", eventId);
    expect((await client.json<ViolationResponse>(first)).violationCount).toBe(1);

    const replay = await postViolation(client, "TAB_SWITCH", eventId);
    const payload = await client.json<ViolationResponse>(replay);
    expect(replay.status).toBe(200);
    expect(payload.duplicate).toBe(true);
    expect(payload.violationCount).toBe(1);
    expect(payload.tabSwitchCount).toBe(1);
    expect((await countSessionRows(body.sessionId)).events).toBe(1);
  });

  it("invalidates the attempt on the second tab switch", async () => {
    const { client, body } = await startQuiz();
    await postViolation(client, "TAB_SWITCH");
    const second = await postViolation(client, "TAB_SWITCH");

    const payload = await client.json<ViolationResponse>(second);
    expect(payload.status).toBe("INVALIDATED");
    expect(payload.invalidated).toBe(true);
    expect(payload.tabSwitchCount).toBe(2);
    expect(payload.remainingTabSwitches).toBe(0);

    const blocked = await answer(client, body.questions![0]!.id, 1);
    expect(blocked.status).toBe(409);
  });

  it("treats the second fullscreen exit as invalidating", async () => {
    const { client } = await startQuiz();
    const first = await postViolation(client, "FULLSCREEN_EXIT");
    expect((await client.json<ViolationResponse>(first)).status).toBe("ACTIVE");

    const second = await postViolation(client, "FULLSCREEN_EXIT");
    const payload = await client.json<ViolationResponse>(second);
    expect(payload.status).toBe("INVALIDATED");
    expect(payload.fullscreenExitCount).toBe(2);
  });

  it("logs clipboard violations without invalidating", async () => {
    const { client } = await startQuiz();
    for (const type of ["COPY", "PASTE", "CUT", "CONTEXT_MENU"]) {
      const response = await postViolation(client, type);
      const payload = await client.json<ViolationResponse>(response);
      expect(payload.status).toBe("ACTIVE");
      expect(payload.invalidated).toBe(false);
    }

    const payload = await client.sessionPayload();
    expect(payload.violationCount).toBe(4);
    expect(payload.tabSwitchCount).toBe(0);
    expect(payload.fullscreenExitCount).toBe(0);
  });

  it("rejects violations on a finalized session", async () => {
    const { client } = await startQuiz();
    await client.post("/api/quiz/submit", { reason: "user" });

    const response = await postViolation(client, "TAB_SWITCH");
    expect(response.status).toBe(409);
    const payload = await client.json<{ error: { code: string } }>(response);
    expect(payload.error.code).toBe("SESSION_FINALIZED");
  });

  it("rejects unauthenticated violation posts", async () => {
    await startQuiz();
    const anonymous = new ApiClient();
    const response = await anonymous.post("/api/quiz/violation", {
      eventId: crypto.randomUUID(),
      type: "TAB_SWITCH",
    });
    expect(response.status).toBe(404);
  });
});
