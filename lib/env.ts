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

function readEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const env: Env = new Proxy({} as Env, {
  get(_target, prop: string) {
    return readEnv()[prop as keyof Env];
  },
}) as Env;

export const isProduction = process.env.NODE_ENV === "production";
