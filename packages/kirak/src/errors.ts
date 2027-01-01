/** Native machine codes returned by Kirak, plus SDK-only network codes. */
export type KirakErrorCode =
  | "INVALID_API_KEY"
  | "TOKEN_EXPIRED"
  | "TOKEN_REVOKED"
  | "INVALID_TOKEN"
  | "MISSING_TOKEN"
  | "AUTHENTICATION_ERROR"
  | "PERMISSION_DENIED"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "RATE_LIMIT_EXCEEDED"
  | "DATABASE_ERROR"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR"
  | "CORS_OR_UNREACHABLE"
  | (string & {});

export interface KirakErrorInit {
  code: KirakErrorCode;
  message?: string;
  httpStatus?: number;
  operation: string;
  model?: string;
  details?: unknown;
  retryAfter?: number;
}

export class KirakError extends Error {
  readonly code: KirakErrorCode;
  readonly httpStatus: number;
  readonly operation: string;
  readonly model?: string;
  readonly details?: unknown;
  readonly retryAfter?: number;

  constructor(init: KirakErrorInit) {
    super(init.message ?? init.code);
    this.name = "KirakError";
    this.code = init.code;
    this.httpStatus = init.httpStatus ?? 0;
    this.operation = init.operation;
    this.model = init.model;
    this.details = init.details;
    this.retryAfter = init.retryAfter;
  }
}
