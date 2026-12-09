import "server-only";

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0];
    if (first) return first.trim();
  }

  return request.headers.get("x-real-ip")?.trim() ?? "127.0.0.1";
}

export function requestUserAgent(request: Request): string {
  return (request.headers.get("user-agent") ?? "unknown").slice(0, 256);
}
