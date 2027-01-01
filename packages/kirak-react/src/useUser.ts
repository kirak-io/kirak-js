import { useCallback, useEffect, useState } from "react";
import type { KirakError, KirakUser } from "kirak";
import { useKirak } from "./context.js";
import { useSession } from "./useSession.js";

export interface UseUserResult {
  user: KirakUser | null;
  error: KirakError | null;
  loading: boolean;
  refetch: () => Promise<void>;
}

/** The current user, refetched from `GET /auth/me` whenever `useSession()`'s
 * session changes (signed in, signed out, or refreshed). No session -> no
 * user, no network call. */
/** auth.me echoes the caller's access token in a `token` field; drop it. */
function stripToken(user: KirakUser | null): KirakUser | null {
  if (!user) {
    return null;
  }
  const rest: Record<string, unknown> = { ...user };
  delete rest.token;
  return rest as KirakUser;
}

export function useUser(): UseUserResult {
  const kirak = useKirak();
  const { session, loading: sessionLoading } = useSession();
  const [user, setUser] = useState<KirakUser | null>(null);
  const [error, setError] = useState<KirakError | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = useCallback(async (): Promise<void> => {
    setLoading(true);
    const result = await kirak.api<KirakUser>("auth.me", undefined, { method: "GET" });
    setUser(stripToken(result.data));
    setError(result.error);
    setLoading(false);
  }, [kirak]);

  useEffect(() => {
    // useSession() starts at session=null before its own initial check
    // resolves - wait for that to finish rather than reading the transient
    // null as "definitely signed out".
    if (sessionLoading) {
      return;
    }
    if (!session) {
      setUser(null);
      setError(null);
      setLoading(false);
      return;
    }
    // Guard against a stale response winning: under React StrictMode (dev),
    // this effect runs, cleans up, and runs again immediately, firing two
    // auth.me calls - ignore the result of whichever one this cleanup fired
    // for. fetchUser()/refetch() itself has no such guard, deliberately - a
    // manually triggered refetch should always apply.
    let ignore = false;
    setLoading(true);
    void kirak.api<KirakUser>("auth.me", undefined, { method: "GET" }).then((result) => {
      if (ignore) {
        return;
      }
      setUser(stripToken(result.data));
      setError(result.error);
      setLoading(false);
    });
    return () => {
      ignore = true;
    };
  }, [kirak, session, sessionLoading]);

  return { user, error, loading, refetch: fetchUser };
}
