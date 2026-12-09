import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_PEPPER: z
    .string()
    .min(32, "SESSION_PEPPER must be at least 32 characters"),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  RATE_LIMIT_PRESET: z.enum(["default", "test", "e2e"]).default("default"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

function readEnv(): Env {
  if (cached) return cached;

  const raw = {
    DATABASE_URL: process.env.DATABASE_URL,
    SESSION_PEPPER: process.env.SESSION_PEPPER,
    NODE_ENV: process.env.NODE_ENV,
    RATE_LIMIT_PRESET: process.env.RATE_LIMIT_PRESET,
  };

  const parsed = envSchema.safeParse(raw);
  if (parsed.success) {
    cached = parsed.data;
    return cached;
  }

  // Next.js imports server modules during "collect page data". Allow the build
  // to complete without real secrets; runtime requests still validate strictly.
  if (isBuildPhase()) {
    cached = {
      DATABASE_URL:
        raw.DATABASE_URL ||
        "postgresql://postgres:postgres@localhost:5432/postgres",
      SESSION_PEPPER:
        raw.SESSION_PEPPER || "build-only-placeholder-session-pepper-32chars",
      NODE_ENV:
        raw.NODE_ENV === "production" || raw.NODE_ENV === "test"
          ? raw.NODE_ENV
          : "production",
      RATE_LIMIT_PRESET:
        raw.RATE_LIMIT_PRESET === "test" || raw.RATE_LIMIT_PRESET === "e2e"
          ? raw.RATE_LIMIT_PRESET
          : "default",
    };
    return cached;
  }

  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid server environment: ${issues}`);
}

export const env: Env = new Proxy({} as Env, {
  get(_target, prop: string) {
    return readEnv()[prop as keyof Env];
  },
}) as Env;

export const isProduction = process.env.NODE_ENV === "production";
