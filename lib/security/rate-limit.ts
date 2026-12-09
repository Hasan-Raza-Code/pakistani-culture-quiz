import "server-only";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";

type PolicyName =
  | "startMinute"
  | "startHour"
  | "session"
  | "answer"
  | "violation"
  | "submit"
  | "result";

type Policy = {
  capacity: number;
  refillPerSecond: number;
};

const POLICIES: Record<PolicyName, Policy> = {
  startMinute: { capacity: 5, refillPerSecond: 5 / 60 },
  startHour: { capacity: 30, refillPerSecond: 30 / 3600 },
  session: { capacity: 120, refillPerSecond: 120 / 60 },
  answer: { capacity: 90, refillPerSecond: 90 / 60 },
  violation: { capacity: 30, refillPerSecond: 30 / 60 },
  submit: { capacity: 5, refillPerSecond: 5 / 60 },
  result: { capacity: 30, refillPerSecond: 30 / 60 },
};

type Bucket = {
  tokens: number;
  updatedAt: number;
};

const buckets = new Map<string, Bucket>();
let lastSweep = 0;
const SWEEP_INTERVAL_MS = 5 * 60_000;
const BUCKET_IDLE_MS = 15 * 60_000;

function presetScale(): number {
  return env.RATE_LIMIT_PRESET === "e2e" ? 20 : 1;
}

function sweep(now: number): void {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.updatedAt > BUCKET_IDLE_MS) {
      buckets.delete(key);
    }
  }
}

export function enforceRateLimit(
  policyName: PolicyName,
  key: string,
  now = Date.now(),
): void {
  const policy = POLICIES[policyName];
  const scale = presetScale();
  const capacity = policy.capacity * scale;
  const refillPerSecond = policy.refillPerSecond * scale;

  sweep(now);

  const bucketKey = `${policyName}:${key}`;
  const bucket = buckets.get(bucketKey) ?? {
    tokens: capacity,
    updatedAt: now,
  };

  const elapsedSeconds = Math.max(0, (now - bucket.updatedAt) / 1000);
  const available = Math.min(
    capacity,
    bucket.tokens + elapsedSeconds * refillPerSecond,
  );

  if (available < 1) {
    const retryAfter = Math.max(
      1,
      Math.ceil((1 - available) / refillPerSecond),
    );
    buckets.set(bucketKey, { tokens: available, updatedAt: now });
    throw new ApiError(
      429,
      "RATE_LIMITED",
      `Too many requests. Try again in ${retryAfter}s.`,
      { retryAfter, extra: { retryAfter } },
    );
  }

  buckets.set(bucketKey, { tokens: available - 1, updatedAt: now });
}

export function resetRateLimiter(): void {
  buckets.clear();
  lastSweep = 0;
}
