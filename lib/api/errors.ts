export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "BAD_ORIGIN"
  | "CSRF_FAILED"
  | "SESSION_NOT_FOUND"
  | "SESSION_EXPIRED"
  | "SESSION_FINALIZED"
  | "SESSION_ACTIVE"
  | "DUPLICATE_SUBMISSION"
  | "QUESTION_NOT_FOUND"
  | "QUIZ_NOT_AVAILABLE"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

export type ApiErrorDetails = unknown;

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorDetails;
  readonly retryAfter?: number;
  readonly extra?: Record<string, unknown>;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    options?: {
      details?: ApiErrorDetails;
      retryAfter?: number;
      extra?: Record<string, unknown>;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.retryAfter = options?.retryAfter;
    this.extra = options?.extra;
  }
}
