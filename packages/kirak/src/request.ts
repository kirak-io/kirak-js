import { adoptSession } from "./adopt.js";
import { KirakError } from "./errors.js";
import { unwrapEnvelope } from "./envelope.js";
import { applyRefreshedTokens, clearSession, refreshOnce } from "./session.js";
import type { KirakClientInternal } from "./internal.js";
import type { AdoptSessionInput, KirakResult } from "./types.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

export interface KirakRequestInit {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: string;
  /** Name used in a KirakError thrown/returned for this call - not sent on the wire. */
  operation: string;
}

async function doFetch(kirak: KirakClientInternal, path: string, init: KirakRequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  for (const [key, value] of Object.entries(kirak.options.headers ?? {})) {
    headers.set(key, value);
  }
  // One Bearer credential: Kirak tells an API key from a JWT by its kirak_ prefix.
  // A signed-in session wins over the serverKey.
  const bearer = kirak.session.current?.accessToken || kirak.options.serverKey;
  if (bearer) {
    headers.set("authorization", `Bearer ${bearer}`);
  }
  return kirak.fetchImpl(kirak.baseUrl + path, {
    method: init.method ?? "GET",
    headers,
    body: init.body,
  });
}

const LOGOUT_PATH = "/auth/logout";
const REFRESH_PATH = "/auth/refresh-token";

/** Session side effects of /auth/* calls are on unless `auth.autoAdopt` says
 * otherwise; a serverKey client defaults to off (see KirakAuthOptions). */
function autoAdopt(kirak: KirakClientInternal): boolean {
  return kirak.options.auth?.autoAdopt ?? !kirak.options.serverKey;
}

function isTokenPayload(data: unknown): data is AdoptSessionInput {
  const d = data as { accessToken?: unknown; refreshToken?: unknown } | null;
  return typeof d?.accessToken === "string" && typeof d?.refreshToken === "string";
}

/** Turn a successful /auth/* token response into session state. Returns the
 * adoption error in place of the result if the tokens cannot be adopted, so a
 * caller never sees success while the client is not actually signed in. */
async function captureSession<T>(
  kirak: KirakClientInternal,
  path: string,
  result: KirakResult<T>,
  startGeneration: number,
): Promise<KirakResult<T>> {
  if (result.error || !path.startsWith("/auth/") || !autoAdopt(kirak) || !isTokenPayload(result.data)) {
    return result;
  }
  if (path.split("?")[0] === REFRESH_PATH) {
    // A newer sign-in/out replaced the session while this response was in
    // flight: do not overwrite or resurrect it.
    if (kirak.session.generation === startGeneration) {
      applyRefreshedTokens(kirak, result.data);
    }
    return result;
  }
  const adopted = await adoptSession(kirak, result.data);
  return adopted.error ? { data: null, error: adopted.error } : result;
}

async function send<T>(kirak: KirakClientInternal, path: string, init: KirakRequestInit): Promise<KirakResult<T>> {
  const startGeneration = kirak.session.generation;
  let res: Response;
  try {
    res = await doFetch(kirak, path, init);
  } catch (err) {
    return {
      data: null,
      error: new KirakError({
        code: "CORS_OR_UNREACHABLE",
        operation: init.operation,
        message: err instanceof Error ? err.message : "Network request failed",
      }),
    };
  }

  const canRefresh = res.status === 401 && !path.startsWith("/auth/") && !!kirak.session.current?.refreshToken;
  if (canRefresh) {
    const refreshed = await refreshOnce(kirak);
    if (refreshed) {
      try {
        res = await doFetch(kirak, path, init);
      } catch (err) {
        return {
          data: null,
          error: new KirakError({
            code: "CORS_OR_UNREACHABLE",
            operation: init.operation,
            message: err instanceof Error ? err.message : "Network request failed",
          }),
        };
      }
    }
  }

  return captureSession(kirak, path, await unwrapEnvelope<T>(res, init.operation), startGeneration);
}

/** Logout: send the stored refresh token as `token` when the caller gave none,
 * and clear the local session whether or not the network call succeeds. */
async function logout<T>(kirak: KirakClientInternal, path: string, init: KirakRequestInit): Promise<KirakResult<T>> {
  let body: { token?: string } = {};
  try {
    body = init.body ? (JSON.parse(init.body) as { token?: string }) : {};
  } catch {
    body = {};
  }
  const token = body.token ?? kirak.session.current?.refreshToken;
  const result: KirakResult<T> = token
    ? await send<T>(kirak, path, { ...init, body: JSON.stringify({ ...body, token }) })
    : { data: null, error: null };
  await clearSession(kirak);
  return result;
}

/** The one function every SDK surface funnels through: the generic api() and
 * (later) the query builder / storage / graphql. Attaches the session's access
 * token, retries once via a single-flight refresh on a 401 from anything other
 * than /auth/* itself, adopts /auth/* token responses into the session, and
 * unwraps the canonical envelope. Never throws for an HTTP/network failure -
 * always resolves to { data, error }, so callers destructure rather than
 * try/catch. */
export async function request<T>(
  kirak: KirakClientInternal,
  path: string,
  init: KirakRequestInit,
): Promise<KirakResult<T>> {
  await kirak.ready;
  if (path.split("?")[0] === LOGOUT_PATH && autoAdopt(kirak)) {
    return logout<T>(kirak, path, init);
  }
  return send<T>(kirak, path, init);
}