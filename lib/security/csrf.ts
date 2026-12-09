import "server-only";
import { cookies } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import { CSRF_COOKIE } from "@/lib/auth/session";

function hostOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("host");

  if (!host) {
    throw new ApiError(403, "BAD_ORIGIN", "Request host is missing.");
  }

  const candidate = hostOf(origin) ?? hostOf(referer);

  if (!candidate) {
    // Non-browser clients (tests, curl) omit Origin/Referer. The CSRF
    // double-submit check still applies to state-changing endpoints.
    return;
  }

  if (candidate !== host) {
    throw new ApiError(403, "BAD_ORIGIN", "Cross-origin requests are rejected.");
  }
}

export async function assertCsrf(request: Request): Promise<void> {
  assertSameOrigin(request);

  const header = request.headers.get("x-quiz-csrf");
  const store = await cookies();
  const cookie = store.get(CSRF_COOKIE)?.value;

  if (!header || !cookie) {
    throw new ApiError(403, "CSRF_FAILED", "Missing CSRF token.");
  }

  if (header.length !== cookie.length || header !== cookie) {
    throw new ApiError(403, "CSRF_FAILED", "Invalid CSRF token.");
  }
}
