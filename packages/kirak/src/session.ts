import { resolveExpiresAt } from "./jwt.js";
import type { KirakClientInternal } from "./internal.js";
import type { KirakAuthEvent, KirakSession } from "./types.js";

const STORAGE_KEY = "kirak.session";

/** Refresh 60s before the access token's known expiry, not exactly at it, so a
 * request that races the timer still has a live token. */
const REFRESH_MARGIN_MS = 60_000;
/** Floor for the auto-refresh delay; with backoff it stops short-lived tokens
 * or a skewed clock from refreshing in a tight loop. */
const MIN_REFRESH_DELAY_MS = 5_000;
const MAX_REFRESH_BACKOFF_MS = 300_000;

export function getSessionSync(kirak: KirakClientInternal): KirakSession | null {
  return kirak.session.current;
}

export function notify(kirak: KirakClientInternal, event: KirakAuthEvent): void {
  // Iterate a copy: a listener may unsubscribe itself while being called.
  for (const listener of [...kirak.session.listeners]) {
    listener(event, kirak.session.current);
  }
}

function scheduleAutoRefresh(kirak: KirakClientInternal): void {
  if (kirak.session.refreshTimer !== undefined) {
    clearTimeout(kirak.session.refreshTimer);
    kirak.session.refreshTimer = undefined;
  }
  if (!kirak.options.auth?.autoRefresh) {
    return;
  }
  const session = kirak.session.current;
  if (!session) {
    return;
  }
  const untilRefresh = session.expiresAt - Date.now() - REFRESH_MARGIN_MS;
  let delay: number;
  if (untilRefresh >= MIN_REFRESH_DELAY_MS) {
    kirak.session.refreshBackoff = 0;
    delay = untilRefresh;
  } else {
    delay = Math.min(MIN_REFRESH_DELAY_MS * 2 ** kirak.session.refreshBackoff, MAX_REFRESH_BACKOFF_MS);
    kirak.session.refreshBackoff += 1;
  }
  const timer = setTimeout(() => void refreshOnce(kirak), delay);
  // Don't keep a Node process alive solely for this timer.
  (timer as unknown as { unref?: () => void }).unref?.();
  kirak.session.refreshTimer = timer;
}

/** Set the current session (or clear it with `null`), persist it, and re-arm
 * the auto-refresh timer. Bumps the generation so anything in flight for the
 * previous session discards its result. Does not notify listeners - callers
 * that represent a distinct auth event call notify() themselves. */
export function setSession(kirak: KirakClientInternal, session: KirakSession | null): Promise<void> {
  kirak.session.generation += 1;
  kirak.session.current = session;
  scheduleAutoRefresh(kirak);
  if (kirak.options.auth?.persistSession === false) {
    return Promise.resolve();
  }
  // Resolves when the store write has completed; store errors are ignored so
  // callers awaiting it never reject.
  return (async () => {
    try {
      if (session) {
        await kirak.authStore.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        await kirak.authStore.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore store failures
    }
  })();
}

/** Local sign-out: drop the session everywhere and fire SIGNED_OUT. No network.
 * The returned promise resolves once the store removal has completed. */
export function clearSession(kirak: KirakClientInternal): Promise<void> {
  const done = setSession(kirak, null);
  notify(kirak, "SIGNED_OUT");
  return done;
}

/** Install rotated tokens from /auth/refresh-token, keeping the current user. */
export function applyRefreshedTokens(
  kirak: KirakClientInternal,
  data: { accessToken: string; refreshToken: string; expiresIn?: number },
): void {
  const now = Date.now();
  const expiresAt = resolveExpiresAt(data.expiresIn, data.accessToken, now) ?? now;
  setSession(kirak, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresIn: Math.max(Math.round((expiresAt - now) / 1000), 0),
    expiresAt,
    user: kirak.session.current?.user ?? null,
  });
  notify(kirak, "TOKEN_REFRESHED");
}

/** Read the persisted session; a corrupt entry is removed. Returns null when
 * there is nothing usable (or persistence is off). */
async function readStoredSession(kirak: KirakClientInternal): Promise<KirakSession | null> {
  if (kirak.options.auth?.persistSession === false) {
    return null;
  }
  let raw: string | null;
  try {
    raw = await kirak.authStore.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as KirakSession;
  } catch {
    try {
      await kirak.authStore.removeItem(STORAGE_KEY);
    } catch {
      // ignore store failures
    }
    return null;
  }
}

/** Restore a persisted session on client creation. Runs once; createClient()
 * stores the returned promise as `kirak.ready`. */
export async function loadSession(kirak: KirakClientInternal): Promise<void> {
  const session = await readStoredSession(kirak);
  if (!session) {
    return;
  }
  kirak.session.current = session;
  if (session.expiresAt <= Date.now()) {
    // Access token is stale; the refresh token may still be good. Try once -
    // performRefresh() clears the session itself if the refresh token is dead too.
    await performRefresh(kirak);
  } else {
    scheduleAutoRefresh(kirak);
  }
}

/** If another client sharing this store already rotated the tokens, take its
 * session rather than spending our (now single-use-consumed) refresh token.
 * Returns true when the adopted session is still fresh (no network needed). */
async function syncFromStore(kirak: KirakClientInternal): Promise<boolean> {
  const stored = await readStoredSession(kirak);
  const current = kirak.session.current;
  if (
    !stored ||
    !current ||
    stored.refreshToken === current.refreshToken ||
    !(stored.expiresAt > current.expiresAt)
  ) {
    return false;
  }
  setSession(kirak, stored);
  notify(kirak, "TOKEN_REFRESHED");
  return stored.expiresAt > Date.now();
}

/** Call /auth/refresh-token directly (bypasses request()/api() to avoid
 * recursing back into the 401 handler that calls this). Kirak rotates the
 * refresh token on every use, so the old one is single-use. */
async function performRefresh(kirak: KirakClientInternal): Promise<boolean> {
  if (await syncFromStore(kirak)) {
    return true;
  }
  const startGeneration = kirak.session.generation;
  const refreshToken = kirak.session.current?.refreshToken;
  if (!refreshToken) {
    return false;
  }
  try {
    const res = await kirak.fetchImpl(kirak.baseUrl + "/auth/refresh-token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    const body = (await res.json().catch(() => null)) as {
      status?: string;
      data?: { accessToken: string; refreshToken: string; expiresIn?: number };
    } | null;
    if (kirak.session.generation !== startGeneration) {
      // A newer sign-in/out replaced the session while this refresh was in flight.
      return kirak.session.current !== null;
    }
    if (!res.ok || body?.status !== "success" || !body.data) {
      clearSession(kirak);
      return false;
    }
    applyRefreshedTokens(kirak, body.data);
    return true;
  } catch {
    return false;
  }
}

/** Concurrent callers (several requests 401-ing at once) share one refresh
 * instead of each racing their own - the hard part of the request layer. */
export async function refreshOnce(kirak: KirakClientInternal): Promise<boolean> {
  if (!kirak.session.refreshing) {
    kirak.session.refreshing = performRefresh(kirak).finally(() => {
      kirak.session.refreshing = undefined;
    });
  }
  return kirak.session.refreshing;
}
