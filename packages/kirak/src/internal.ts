import type { AuthStore, KirakAuthEvent, KirakClientOptions, KirakSession } from "./types.js";

/** Mutable auth/session state shared by request.ts, api.ts, and session.ts.
 * Not part of the public API - accessed only through KirakClientInternal. */
export interface KirakSessionState {
  current: KirakSession | null;
  listeners: Array<(event: KirakAuthEvent, session: KirakSession | null) => void>;
  /** Set while a refresh is in flight so concurrent 401s share one refresh call
   * instead of each racing their own. */
  refreshing?: Promise<boolean>;
  refreshTimer?: ReturnType<typeof setTimeout>;
  /** Bumped on every session replace; an in-flight refresh or adoption that
   * sees it change discards its result instead of overwriting a newer session. */
  generation: number;
  /** Consecutive refresh schedules that hit the minimum delay (drives backoff). */
  refreshBackoff: number;
}

/** Everything the request layer, the generic api() dispatcher, and the session
 * accessor need, gathered in one place so createClient() only builds it once. */
export interface KirakClientInternal {
  readonly baseUrl: string;
  readonly prefix: string;
  readonly options: KirakClientOptions;
  readonly fetchImpl: typeof fetch;
  readonly authStore: AuthStore;
  readonly session: KirakSessionState;
  /** Resolves once the persisted session (if any) has finished loading from
   * authStore - awaited by getSession() and by the first request() so a request
   * fired immediately after createClient() still carries a restored session. */
  ready: Promise<void>;
}
