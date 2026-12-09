import { prisma } from "@/lib/db";
import { json, handleApiError } from "@/lib/api/respond";
import { ApiError } from "@/lib/api/errors";
import { readSessionIdentity, requireSession } from "@/lib/auth/session";
import { assertCsrf } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { parseJson, violationSchema } from "@/lib/validation";
import {
  MAX_FULLSCREEN_EXITS,
  MAX_TAB_SWITCHES,
} from "@/lib/quiz/violations";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

type Counters = {
  status: string;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
};

function toPayload(session: Counters, duplicate: boolean) {
  return {
    status: session.status,
    duplicate,
    violationCount: session.violationCount,
    tabSwitchCount: session.tabSwitchCount,
    fullscreenExitCount: session.fullscreenExitCount,
    remainingTabSwitches: Math.max(
      0,
      MAX_TAB_SWITCHES - session.tabSwitchCount,
    ),
    remainingFullscreenExits: Math.max(
      0,
      MAX_FULLSCREEN_EXITS - session.fullscreenExitCount,
    ),
    invalidated: session.status === "INVALIDATED",
    serverNow: new Date().toISOString(),
  };
}

async function readCounters(sessionId: string): Promise<Counters> {
  const row = await prisma.quizSession.findUnique({
    where: { id: sessionId },
    select: {
      status: true,
      violationCount: true,
      tabSwitchCount: true,
      fullscreenExitCount: true,
    },
  });

  if (!row) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
  }

  return row;
}

export async function POST(request: Request) {
  try {
    const identity = await readSessionIdentity();
    if (!identity) {
      throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
    }

    enforceRateLimit("violation", identity.sessionId);
    await assertCsrf(request);

    const body = await parseJson(request, violationSchema);
    const session = await requireSession(identity.sessionId);

    try {
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.quizSession.findUnique({
          where: { id: session.id },
          select: {
            status: true,
            violationCount: true,
            tabSwitchCount: true,
            fullscreenExitCount: true,
          },
        });

        if (!current) {
          throw new ApiError(
            404,
            "SESSION_NOT_FOUND",
            "Quiz session not found.",
          );
        }

        if (current.status !== "ACTIVE") {
          return { session: current, duplicate: false, alreadyFinal: true };
        }

        const duplicate = await tx.securityEvent.findUnique({
          where: {
            sessionId_eventId: {
              sessionId: session.id,
              eventId: body.eventId,
            },
          },
          select: { id: true },
        });

        if (duplicate) {
          return { session: current, duplicate: true, alreadyFinal: false };
        }

        await tx.securityEvent.create({
          data: {
            sessionId: session.id,
            eventId: body.eventId,
            eventType: body.type,
            metadata: body.metadata ?? undefined,
          },
        });

        const updated = await tx.quizSession.update({
          where: { id: session.id },
          data: {
            violationCount: { increment: 1 },
            ...(body.type === "TAB_SWITCH"
              ? { tabSwitchCount: { increment: 1 } }
              : {}),
            ...(body.type === "FULLSCREEN_EXIT"
              ? { fullscreenExitCount: { increment: 1 } }
              : {}),
          },
          select: {
            status: true,
            violationCount: true,
            tabSwitchCount: true,
            fullscreenExitCount: true,
          },
        });

        const invalidates =
          updated.status === "ACTIVE" &&
          ((body.type === "TAB_SWITCH" &&
            updated.tabSwitchCount >= MAX_TAB_SWITCHES) ||
            (body.type === "FULLSCREEN_EXIT" &&
              updated.fullscreenExitCount >= MAX_FULLSCREEN_EXITS));

        if (!invalidates) {
          return { session: updated, duplicate: false, alreadyFinal: false };
        }

        const invalidated = await tx.quizSession.update({
          where: { id: session.id },
          data: {
            status: "INVALIDATED",
            submittedAt: new Date(),
            score: 0,
          },
          select: {
            status: true,
            violationCount: true,
            tabSwitchCount: true,
            fullscreenExitCount: true,
          },
        });

        return { session: invalidated, duplicate: false, alreadyFinal: false };
      });

      const payload = toPayload(result.session, result.duplicate);

      if (result.alreadyFinal) {
        throw new ApiError(
          409,
          "SESSION_FINALIZED",
          "This attempt has already been finalized.",
          { extra: payload },
        );
      }

      return json(payload);
    } catch (error) {
      if (isUniqueViolation(error)) {
        const counters = await readCounters(session.id);
        return json(toPayload(counters, true));
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
