import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { env, isProduction } from "@/lib/env";
import { ApiError } from "@/lib/api/errors";
import { requestUserAgent } from "@/lib/security/client";
import { hashToken, mintSessionToken, tokensMatch } from "./token";

export { hashToken, mintSessionToken, tokensMatch };

export const SESSION_COOKIE = "qz_session";
export const CSRF_COOKIE = "qz_csrf";
export const SESSION_TTL_SECONDS = 60 * 60;

export type SessionIdentity = {
  sessionId: string;
  token: string;
};

export function fingerprintRequest(request: Request): string {
  const ip = request.headers.get("x-forwarded-for") ?? "127.0.0.1";
  const ua = requestUserAgent(request);
  return createHash("sha256")
    .update(`${ip}|${ua}|${env.SESSION_PEPPER}`, "utf8")
    .digest("hex");
}

export async function readSessionIdentity(): Promise<SessionIdentity | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;

  if (!raw) return null;

  const separator = raw.indexOf(".");
  if (separator <= 0 || separator === raw.length - 1) return null;

  return {
    sessionId: raw.slice(0, separator),
    token: raw.slice(separator + 1),
  };
}

export async function setSessionCookies(
  sessionId: string,
  token: string,
): Promise<void> {
  const store = await cookies();

  store.set(SESSION_COOKIE, `${sessionId}.${token}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  const existingCsrf = store.get(CSRF_COOKIE)?.value;
  if (!existingCsrf) {
    store.set(CSRF_COOKIE, randomBytes(32).toString("base64url"), {
      httpOnly: false,
      sameSite: "lax",
      secure: isProduction,
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
  }
}

export async function clearSessionCookies(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(CSRF_COOKIE);
}

export async function requireSession(sessionId: string) {
  const identity = await readSessionIdentity();

  if (!identity || identity.sessionId !== sessionId) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
  }

  const session = await prisma.quizSession.findUnique({
    where: { id: sessionId },
    include: { quiz: true },
  });

  if (!session || !tokensMatch(identity.token, session.tokenHash)) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
  }

  return session;
}

export async function requireCurrentSession() {
  const identity = await readSessionIdentity();

  if (!identity) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "Quiz session not found.");
  }

  return requireSession(identity.sessionId);
}
