import { NextResponse } from "next/server";
import { ApiError } from "./errors";
import { isProduction } from "@/lib/env";
import { logServerError } from "@/lib/security/log";

export function json(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

type ErrorBody = {
  code: string;
  message: string;
  details?: unknown;
  retryAfter?: number;
} & Record<string, unknown>;

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    const body: ErrorBody = {
      code: error.code,
      message: error.message,
    };

    if (error.details !== undefined) body.details = error.details;
    if (error.retryAfter !== undefined) body.retryAfter = error.retryAfter;
    if (error.extra) Object.assign(body, error.extra);

    const headers = new Headers();
    headers.set("Cache-Control", "no-store");
    if (error.retryAfter !== undefined) {
      headers.set("Retry-After", String(error.retryAfter));
    }

    return NextResponse.json(
      { error: body },
      { status: error.status, headers },
    );
  }

  logServerError("Unhandled API error", error);

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: isProduction
          ? "Something went wrong. Please try again."
          : error instanceof Error
            ? error.message
            : "Unexpected server error.",
      },
    },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
