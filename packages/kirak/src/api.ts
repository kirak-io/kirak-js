import { KirakError } from "./errors.js";
import { request, type HttpMethod } from "./request.js";
import type { KirakClientInternal } from "./internal.js";
import type { KirakResult } from "./types.js";

/** Kirak's fixed CRUD verb table (docs/reference/http-api.md, "CRUD
 * Operations"). */
const MODEL_ACTION_METHOD: Record<string, HttpMethod> = {
  fetch: "GET",
  search: "GET",
  count: "GET",
  exists: "GET",
  create: "POST",
  update: "PUT",
  upsert: "PUT",
  restore: "PATCH",
  delete: "DELETE",
  destroy: "DELETE",
};

/** The storage module's own route: it looks like a model's delete, but is never
 * under the CRUD prefix. */
const STORAGE_DELETE = "storage.delete";

export interface ApiOptions {
  /** Override the inferred HTTP method. Required for anything outside the
   * standard model CRUD verbs above (e.g. "storage.url" is a GET, not the
   * POST default used for auth/storage/other module operations). */
  method?: HttpMethod;
  /** A query string to send beside `params`, for an endpoint that reads one on a POST, PUT,
   * PATCH or DELETE (e.g. "notifications.inbox.read-all" reads `user_id` from it). */
  query?: Record<string, unknown>;
}

function toQueryValue(value: unknown): string {
  return typeof value === "string" ? value : String(value);
}

function toQueryString(params: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      query.set(key, toQueryValue(value));
    }
  }
  return query.size > 0 ? `?${query.toString()}` : "";
}

function isUnsafeDeleteValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    // The server splits a list on commas, so an item holding one would match other records.
    return value.some((item) => item == null || typeof item === "object" || String(item).includes(","));
  }
  return value == null || typeof value === "object";
}

/** Refuse a delete filter that cannot be sent as written: dropping it, as a read
 * does with undefined, would delete more records than the caller asked for. */
function checkDeleteParams(operation: string, params: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(params)) {
    if (isUnsafeDeleteValue(value)) {
      throw new KirakError({
        code: "VALIDATION_ERROR",
        operation,
        message: `Invalid value for "${key}" in "${operation}" - pass filters at the top level, each a string, number, boolean or a list of them without commas, such as { id: 42 } or { id__in: [42, 43] }`,
      });
    }
  }
}

/**
 * Generic escape hatch: call any Kirak endpoint without a typed wrapper.
 *
 * `operation` is the URL path with "/" written as ".": "posts.fetch" ->
 * GET /posts/fetch, "auth.login" -> POST /auth/login, "graphql" -> POST
 * /graphql, "storage.upload.image" -> POST /storage/upload/image. The
 * standard model CRUD verbs (fetch/search/count/exists/create/update/upsert/
 * delete/destroy/restore) get their HTTP method from Kirak's fixed verb
 * table; everything else defaults to POST unless `opts.method` overrides it.
 *
 * `params` is sent as a query string for GET, delete and destroy, a JSON body
 * otherwise. Its shape must already match the wire contract in Kirak's
 * http-api.md: create wants `{ data }`, update, upsert and restore want
 * `{ where, data }`, reads and deletes take their filters at the top level. Only
 * a delete's filters are checked (see checkDeleteParams). `opts.query` is sent
 * as a query string whatever the method.
 */
export async function api<T = unknown>(
  kirak: KirakClientInternal,
  operation: string,
  params?: Record<string, unknown>,
  opts: ApiOptions = {},
): Promise<KirakResult<T>> {
  if (!operation || operation.startsWith(".") || operation.endsWith(".") || operation.includes("..")) {
    throw new KirakError({
      code: "VALIDATION_ERROR",
      operation: "api",
      message: `Invalid operation "${operation}" - expected a dot-separated path such as "posts.fetch", "auth.login", or "graphql"`,
    });
  }

  const segments = operation.split(".");
  const lastSegment = segments[segments.length - 1] as string;
  const isStorageDelete = operation === STORAGE_DELETE;
  const isModelCrud = segments.length === 2 && lastSegment in MODEL_ACTION_METHOD && !isStorageDelete;
  const isGraphql = operation === "graphql";

  const method: HttpMethod = opts.method ?? (isModelCrud || isStorageDelete ? MODEL_ACTION_METHOD[lastSegment]! : "POST");
  const path = "/" + segments.join("/");
  // Model CRUD + graphql are mounted under the app's configurable prefix
  // (kirak.json's kirak_prefix); auth/storage/other modules use their own
  // fixed prefix and are never affected by it.
  const fullPath = isModelCrud || isGraphql ? kirak.prefix + path : path;

  // Other DELETE routes (auth.api-keys.revoke) take a JSON body.
  const isQueryDelete = method === "DELETE" && (isModelCrud || isStorageDelete);
  const paramsAreQuery = method === "GET" || isQueryDelete;
  const query = paramsAreQuery ? { ...params, ...opts.query } : (opts.query ?? {});
  if (method === "DELETE") {
    checkDeleteParams(operation, query);
  }

  const url = fullPath + toQueryString(query);
  if (paramsAreQuery) {
    return request<T>(kirak, url, { method, operation });
  }

  return request<T>(kirak, url, {
    method,
    operation,
    body: params !== undefined ? JSON.stringify(params) : undefined,
  });
}
