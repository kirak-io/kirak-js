import { KirakError, type KirakErrorCode } from "./errors.js";
import type { KirakPagination, KirakResult } from "./types.js";

interface CanonicalEnvelope {
  statusCode?: number;
  status?: "success" | "error";
  message?: string;
  data?: unknown;
  error?: string;
  details?: unknown;
  pagination?: KirakPagination;
}

/** Turn a fetch Response carrying Kirak's canonical envelope
 * (`{ statusCode, status, data, error, message, pagination? }`) into a
 * KirakResult. Never throws - a failed request comes back as
 * `{ data: null, error }`, same as a successful one comes back as
 * `{ data, error: null }`, so callers always destructure rather than
 * try/catch. */
export async function unwrapEnvelope<T>(res: Response, operation: string): Promise<KirakResult<T>> {
  let body: CanonicalEnvelope | undefined;
  try {
    body = (await res.json()) as CanonicalEnvelope;
  } catch {
    return {
      data: null,
      error: new KirakError({
        code: "NETWORK_ERROR",
        operation,
        httpStatus: res.status,
        message: `Kirak returned a non-JSON response (HTTP ${res.status})`,
      }),
    };
  }

  if (!res.ok || body.status === "error") {
    return {
      data: null,
      error: new KirakError({
        code: (body.error ?? "INTERNAL_ERROR") as KirakErrorCode,
        operation,
        httpStatus: body.statusCode ?? res.status,
        message: body.message ?? `Request failed (HTTP ${res.status})`,
        details: body.details,
      }),
    };
  }

  return {
    data: (body.data ?? null) as T,
    error: null,
    pagination: body.pagination,
  };
}
