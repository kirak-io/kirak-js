import { vi } from "vitest";
import type { KirakAuthEvent, KirakClient, KirakError, KirakResult, KirakSession } from "kirak";

const ok = <T>(data: T): KirakResult<T> => ({ data, error: null });
const fail = <T>(error: KirakError): KirakResult<T> => ({ data: null, error });

export const SESSION: KirakSession = {
  accessToken: "at-1",
  refreshToken: "rt-1",
  expiresIn: 3600,
  expiresAt: Date.now() + 3600_000,
  user: { user_id: 1, email: "a@example.com", first_name: "Ada", last_name: null, role: "user", is_verified: true },
};

/** A fake KirakClient - kirak-react's hooks are tested against this, not a real
 * network/fetch, the same way the core `kirak` package's own tests use a fake
 * fetch rather than a live server. Start signed out; call
 * `client.__signIn()` in a test to flip state and fire session.onChange. */
export function fakeClient(initialSession: KirakSession | null = null) {
  let session = initialSession;
  const listeners: Array<(event: KirakAuthEvent, session: KirakSession | null) => void> = [];

  const notify = (event: KirakAuthEvent) => {
    for (const listener of listeners) {
      listener(event, session);
    }
  };

  const client: KirakClient & { __signIn: () => void; __signOut: () => void; __listenerCount: () => number } = {
    baseUrl: "https://api.example.com",
    prefix: "",
    api: vi.fn(async (operation: string) =>
      operation === "auth.me"
        ? session?.user
          ? ok(session.user)
          : fail({ name: "KirakError", message: "no session", code: "MISSING_TOKEN", httpStatus: 401, operation: "auth.me" } as KirakError)
        : ok(undefined),
    ) as unknown as KirakClient["api"],
    session: {
      get: vi.fn(async () => session),
      adoptSession: vi.fn(async () => ok(SESSION)),
      onChange: vi.fn((cb: (event: KirakAuthEvent, session: KirakSession | null) => void) => {
        listeners.push(cb);
        return () => {
          const i = listeners.indexOf(cb);
          if (i !== -1) listeners.splice(i, 1);
        };
      }),
      refresh: vi.fn(async () => ok(session as KirakSession)),
      clear: vi.fn(async () => {
        session = null;
        notify("SIGNED_OUT");
      }),
    },
    __signIn: () => {
      session = SESSION;
      notify("SIGNED_IN");
    },
    __signOut: () => {
      session = null;
      notify("SIGNED_OUT");
    },
    __listenerCount: () => listeners.length,
  };

  return client;
}
