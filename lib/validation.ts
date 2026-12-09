import { z } from "zod";
import { ApiError } from "@/lib/api/errors";

export const SECURITY_EVENT_TYPES = [
  "TAB_SWITCH",
  "FULLSCREEN_EXIT",
  "COPY",
  "PASTE",
  "CUT",
  "CONTEXT_MENU",
  "DEVTOOLS_SHORTCUT",
  "DEVTOOLS_HEURISTIC",
  "DRAG",
  "SELECT",
  "NETWORK_OFFLINE",
  "NETWORK_ONLINE",
] as const;

export type SecurityEventTypeInput = (typeof SECURITY_EVENT_TYPES)[number];

const metadataValueSchema = z.union([
  z.string().max(256),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const startSchema = z
  .object({
    acceptRules: z.literal(true),
  })
  .strict();

export const answerSchema = z
  .object({
    questionId: z.string().min(1).max(64),
    selectedOption: z.number().int().min(0).max(3),
  })
  .strict();

export const violationSchema = z
  .object({
    eventId: z.string().uuid(),
    type: z.enum(SECURITY_EVENT_TYPES),
    metadata: z.record(z.string().max(64), metadataValueSchema).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.metadata === undefined ||
      JSON.stringify(value.metadata).length <= 1024,
    { message: "Metadata must be 1 KB or smaller", path: ["metadata"] },
  );

export const submitSchema = z
  .object({
    reason: z.enum(["user", "timeout"]),
  })
  .strict();

export const sessionIdSchema = z.string().min(1).max(64);

export type StartInput = z.infer<typeof startSchema>;
export type AnswerInput = z.infer<typeof answerSchema>;
export type ViolationInput = z.infer<typeof violationSchema>;
export type SubmitInput = z.infer<typeof submitSchema>;

export async function parseJson<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    throw new ApiValidationError("Request body must be valid JSON");
  }

  const result = schema.safeParse(raw);

  if (!result.success) {
    throw new ApiValidationError(
      "Invalid request body",
      result.error.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      })),
    );
  }

  return result.data;
}

class ApiValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(400, "VALIDATION_ERROR", message, { details });
  }
}
