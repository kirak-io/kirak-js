import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/index.js";
import type { AuthStore } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";

const USER = { user_id: 1, email: "a@example.com" };
const REFRESH_OK = (n: number, expiresIn = 3600) => ({
  status: 200,
  body: { statusCode: 200, status: "success", data: { accessToken: `at-${n}`, refreshToken: `rt-${n}`, expiresIn } },
});

function memoryAuthStore(): AuthStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

afterEach(() => vi.useRealTimers());

describe("listeners", () => {
  it("a listener that unsubscribes itself does not make the next one miss the event", async () => {
    const k = createClient("https://api.example.com", { fetch: fakeFetch(REFRESH_OK(1)) as never });
    const seen: string[] = [];
    const off = k.session.onChange(() => {
      seen.push("first");
      off();
    });
    k.session.onChange(() => seen.push("second"));
    await k.session.adoptSession({ accessToken: "a", refreshToken: "r", expiresIn: 3600, user: USER });
    expect(seen).toEqual(["first", "second"]);
  });
});

describe("a newer session is never overwritten by an in-flight refresh", () => {
  it("discards a refresh result when the session was replaced meanwhile", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const f = fakeFetch(() => REFRESH_OK(9));
    let started = false;
    const slowFetch = Object.assign(async (u: string, i?: RequestInit) => { started = true; await gate; return f(u, i); }, { calls: f.calls });
    const k = createClient("https://api.example.com", { fetch: slowFetch as never });
    await k.session.adoptSession({ accessToken: "old", refreshToken: "old-r", expiresIn: 3600, user: USER });

    const refreshing = k.session.refresh();
    await vi.waitFor(() => expect(started).toBe(true)); // the refresh request is now in flight
    await k.session.adoptSession({ accessToken: "new", refreshToken: "new-r", expiresIn: 3600, user: USER });
    release();
    await refreshing;

    expect((await k.session.get())?.accessToken).toBe("new");
  });
});

describe("refresh timer floor and backoff", () => {
  it("does not refresh in a tight loop for short-lived tokens", async () => {
    vi.useFakeTimers();
    let refreshes = 0;
    const f = fakeFetch(() => { refreshes += 1; return REFRESH_OK(refreshes, 30); });
    const k = createClient("https://api.example.com", { fetch: f, auth: { autoRefresh: true } });
    await k.session.adoptSession({ accessToken: "at-0", refreshToken: "rt-0", expiresIn: 30, user: USER });

    await vi.advanceTimersByTimeAsync(5_001);   // first refresh after the 5s floor
    expect(refreshes).toBe(1);
    await vi.advanceTimersByTimeAsync(9_000);   // backoff: next one is 10s later
    expect(refreshes).toBe(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(refreshes).toBe(2);
  });
});

describe("refresh re-reads the shared store first", () => {
  it("adopts a fresher stored session instead of spending a rotated refresh token", async () => {
    const store = memoryAuthStore();
    const f = fakeFetch(() => REFRESH_OK(5));
    const k = createClient("https://api.example.com", { fetch: f, auth: { storage: store } });
    await k.session.adoptSession({ accessToken: "a1", refreshToken: "r1", expiresIn: 3600, user: USER });

    // another tab/client refreshed and persisted a newer session
    store.data.set("kirak.session", JSON.stringify({
      accessToken: "a2", refreshToken: "r2", expiresIn: 3700, expiresAt: Date.now() + 3_700_000, user: USER,
    }));

    const { data } = await k.session.refresh();
    expect(data?.accessToken).toBe("a2");
    expect(f.calls).toHaveLength(0);
  });

  it("uses the stored refresh token when the stored access token is already stale", async () => {
    vi.useFakeTimers();
    const store = memoryAuthStore();
    const f = fakeFetch(() => REFRESH_OK(5));
    const k = createClient("https://api.example.com", { fetch: f, auth: { storage: store } });
    await k.session.adoptSession({ accessToken: "a1", refreshToken: "r1", expiresIn: 60, user: USER });
    await vi.advanceTimersByTimeAsync(120_000); // in-memory session is now expired
    // stored session is newer than the in-memory one but itself already stale
    store.data.set("kirak.session", JSON.stringify({
      accessToken: "a2", refreshToken: "r2", expiresIn: 1, expiresAt: Date.now() - 1000, user: USER,
    }));

    await k.session.refresh();

    expect(JSON.parse(f.calls[0]!.init!.body as string)).toEqual({ refreshToken: "r2" });
  });
});
