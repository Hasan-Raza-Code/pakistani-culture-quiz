import "server-only";

type LogValue = string | number | boolean | null | undefined;

export function logSecurity(
  message: string,
  data: Record<string, LogValue> = {},
): void {
  const payload = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(" ");

  console.warn(`[security] ${message}${payload ? ` ${payload}` : ""}`);
}

export function logServerError(
  message: string,
  error: unknown,
  requestId?: string,
): void {
  console.error(`[error] ${message}`, {
    requestId,
    error: error instanceof Error ? error.message : String(error),
  });
}
