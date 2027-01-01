import { api as apiCall, type ApiOptions } from "./api.js";
import type { KirakClientInternal, KirakSessionState } from "./internal.js";
import { loadSession } from "./session.js";
import { createSessionApi, type KirakSessionApi } from "./sessionApi.js";
import { createSocialApi, type KirakSocialApi } from "./social.js";
import { resolveAuthStore } from "./store.js";
import type {
  AnyCallArgs,
  AnyCallData,
  ArgsWithData,
  FirstCallArgs,
  FirstCallData,
  Inferred,
  KirakSchemaShape,
  LastCallArgs,
  LastCallData,
  MethodData,
  MethodOptions,
  MethodParams,
  OperationName,
  OtherMethodOf,
  RegisteredSchema,
  UnlistedArgs,
} from "./schema.js";
import type { KirakClientOptions, KirakResult } from "./types.js";

/** Trims a single trailing slash. */
function trimSlash(s: string): string {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

/** api() without a schema: any operation, its data typed by the caller. */
export type UntypedApi = <T = unknown>(
  operation: string,
  params?: Record<string, unknown>,
  opts?: ApiOptions,
) => Promise<KirakResult<T>>;

/** api() with the operations of a generated file. */
export interface TypedApi<S extends KirakSchemaShape> {
  <O extends OperationName<S>>(operation: O, ...args: FirstCallArgs<S, O>): Promise<KirakResult<FirstCallData<S, O>>>;
  <O extends OperationName<S>>(operation: O, ...args: LastCallArgs<S, O>): Promise<KirakResult<LastCallData<S, O>>>;
  <O extends OperationName<S>, M extends OtherMethodOf<S, O>>(
    operation: O,
    params: MethodParams<S, O, M>,
    opts: MethodOptions<S, O, M>,
  ): Promise<KirakResult<MethodData<S, O, M>>>;
  <T = Inferred>(
    operation: string,
    ...args: ArgsWithData<T, [params?: Record<string, unknown>, opts?: ApiOptions]>
  ): Promise<KirakResult<T>>;
  <O extends string>(
    operation: O,
    ...args: UnlistedArgs<S, O, [params?: Record<string, unknown>, opts?: ApiOptions]>
  ): Promise<KirakResult<unknown>>;
  <O extends OperationName<S>>(operation: O, ...args: AnyCallArgs<S, O>): Promise<KirakResult<AnyCallData<S, O>>>;
}

export type KirakApi<S> = [S] extends [KirakSchemaShape] ? TypedApi<S> : UntypedApi;

export interface KirakClient<S = RegisteredSchema> {
  readonly baseUrl: string;
  readonly prefix: string;
  /** The one way to reach any Kirak endpoint - see api.ts for the full
   * operation-string contract. Auth operations ("auth.login", "auth.verify-otp",
   * ...) are ordinary calls; token responses are adopted into `session`. */
  api: KirakApi<S>;
  session: KirakSessionApi;
  /** Social sign-in: ID token, native code, or the browser flow with PKCE. Adopts the session. */
  social: KirakSocialApi;
}

/** `S` is the schema of a generated types file: the registered one, or the one named here for an
 * app that calls two backends. */
export function createClient<S = RegisteredSchema>(baseUrl: string, options: KirakClientOptions = {}): KirakClient<S> {
  const normBase = trimSlash(baseUrl);
  const prefix = options.prefix ? trimSlash(options.prefix) : "";

  const session: KirakSessionState = { current: null, listeners: [], generation: 0, refreshBackoff: 0 };
  const kirak: KirakClientInternal = {
    baseUrl: normBase,
    prefix,
    options,
    fetchImpl: options.fetch ?? fetch,
    authStore: resolveAuthStore(options.auth?.storage),
    session,
    ready: Promise.resolve(),
  };
  kirak.ready = loadSession(kirak);

  const api: UntypedApi = async (operation, params, opts) => apiCall(kirak, operation, params, opts);

  return {
    baseUrl: normBase,
    prefix,
    // The schema exists only in the types: the same call serves every operation.
    api: api as KirakApi<S>,
    session: createSessionApi(kirak),
    social: createSocialApi(kirak),
  };
}
