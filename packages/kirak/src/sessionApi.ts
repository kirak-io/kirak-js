import { adoptSession } from "./adopt.js";
import { KirakError } from "./errors.js";
import type { KirakClientInternal } from "./internal.js";
import { clearSession, getSessionSync, refreshOnce } from "./session.js";
import type { AdoptSessionInput, KirakAuthEvent, KirakResult, KirakSession } from "./types.js";

export interface KirakSessionApi {
  /** Resolves once any persisted session has finished loading. */
  get(): Promise<KirakSession | null>;
  /** Install a session obtained outside api() (deep link, native provider SDK,
   * another backend). api() adopts /auth/* token responses on its own. */
  adoptSession(input: AdoptSessionInput): Promise<KirakResult<KirakSession>>;
  onChange(cb: (event: KirakAuthEvent, session: KirakSession | null) => void): () => void;
  /** Force an immediate refresh (single-flight). Normally unnecessary. */
  refresh(): Promise<KirakResult<KirakSession>>;
  /** Local sign-out: clears the stored session, no network call. */
  clear(): Promise<void>;
}

export function createSessionApi(kirak: KirakClientInternal): KirakSessionApi {
  return {
    async get() {
      await kirak.ready;
      return getSessionSync(kirak);
    },
    adoptSession: (input) => adoptSession(kirak, input),
    onChange(cb) {
      kirak.session.listeners.push(cb);
      return () => {
        const index = kirak.session.listeners.indexOf(cb);
        if (index !== -1) {
          kirak.session.listeners.splice(index, 1);
        }
      };
    },
    async refresh() {
      await kirak.ready;
      const ok = await refreshOnce(kirak);
      const session = getSessionSync(kirak);
      if (!ok || !session) {
        return {
          data: null,
          error: new KirakError({
            code: "TOKEN_EXPIRED",
            operation: "session.refresh",
            message: "Session could not be refreshed - sign in again",
          }),
        };
      }
      return { data: session, error: null };
    },
    async clear() {
      await kirak.ready;
      await clearSession(kirak);
    },
  };
}
