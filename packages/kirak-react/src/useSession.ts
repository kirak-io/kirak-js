import { useEffect, useState } from "react";
import type { KirakSession } from "kirak";
import { useKirak } from "./context.js";

export interface UseSessionResult {
  session: KirakSession | null;
  /** True until the initial `session.get()` (which awaits any persisted-session
   * load) has resolved once. */
  loading: boolean;
}

/** The current session, kept live via `session.onChange` - updates on
 * sign in/out/refresh with no re-fetch needed. */
export function useSession(): UseSessionResult {
  const kirak = useKirak();
  const [session, setSession] = useState<KirakSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void kirak.session.get().then((initial) => {
      if (!cancelled) {
        setSession(initial);
        setLoading(false);
      }
    });

    const unsubscribe = kirak.session.onChange((_event, next) => {
      setSession(next);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [kirak]);

  return { session, loading };
}
