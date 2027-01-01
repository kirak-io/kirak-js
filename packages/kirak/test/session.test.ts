import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/index.js";
import type { AuthStore } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";

const LOGIN_OK = {
  statusCode: 200,
  status: "success",
  data: {
    user: { user_id: 1, email: "a@example.com", role: "user" },
    accessToken: "at-1",
    refreshToken: "rt-1",
    expiresIn: 3600,
  },
};

function memoryAuthStore(): AuthStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("session persistence", () => {
  it("persists the session to the configured store on sign in, by default", async () => {
    const store = memoryAuthStore();
    const kirak = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: store },
    });

    await kirak.api("auth.login", { email: "a@example.com", password: "x" });

    expect(store.data.has("kirak.session")).toBe(true);
    expect(JSON.parse(store.data.get("kirak.session")!).accessToken).toBe("at-1");
  });

  it("restores a persisted session when a new client is created against the same store", async () => {
    const store = memoryAuthStore();
    const first = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: store },
    });
    await first.api("auth.login", { email: "a@example.com", password: "x" });

    const second = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: store },
    });

    expect((await second.session.get())?.accessToken).toBe("at-1");
  });

  it("never touches the store when persistSession is false", async () => {
    const store = memoryAuthStore();
    const kirak = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: store, persistSession: false },
    });

    await kirak.api("auth.login", { email: "a@example.com", password: "x" });

    expect(store.data.size).toBe(0);
    // still usable in-memory for the life of this client
    expect((await kirak.session.get())?.accessToken).toBe("at-1");
  });

  it("clears the stored session on sign out", async () => {
    const store = memoryAuthStore();
    const kirak = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: store },
    });
    await kirak.api("auth.login", { email: "a@example.com", password: "x" });

    await kirak.api("auth.logout");

    expect(store.data.has("kirak.session")).toBe(false);
  });

  it("works with a fully-async store shaped exactly like React Native's AsyncStorage", async () => {
    // Verified against the real published type declaration (unpkg.com/@react-native-async-
    // storage/async-storage/lib/typescript/AsyncStorage.d.ts): getItem(key: string):
    // Promise<string | null>; setItem(key: string, value: string): Promise<void>;
    // removeItem(key: string): Promise<void> - an exact structural match for AuthStore, so a
    // React Native app can pass the real AsyncStorage object directly with no adapter. This
    // mock has that same real shape (every method genuinely async, unlike memoryAuthStore()
    // above which returns synchronously) - if AuthStore's contract ever drifted in a way
    // that only works with sync stores, this would catch it.
    const data = new Map<string, string>();
    const asyncStorageShaped: AuthStore = {
      getItem: (key: string): Promise<string | null> => Promise.resolve(data.get(key) ?? null),
      setItem: (key: string, value: string): Promise<void> => {
        data.set(key, value);
        return Promise.resolve();
      },
      removeItem: (key: string): Promise<void> => {
        data.delete(key);
        return Promise.resolve();
      },
    };

    const kirak = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: asyncStorageShaped },
    });
    await kirak.api("auth.login", { email: "a@example.com", password: "x" });
    expect(data.has("kirak.session")).toBe(true);

    // A second client against the same store simulates a React Native app cold-starting -
    // the session should be there waiting, exactly like the sync-store test above.
    const restarted = createClient("https://api.example.com", {
      fetch: fakeFetch({ status: 200, body: LOGIN_OK }),
      auth: { storage: asyncStorageShaped },
    });
    expect((await restarted.session.get())?.accessToken).toBe("at-1");
  });
});

describe("autoRefresh", () => {
  it("proactively refreshes ahead of expiry when enabled, with no 401 involved", async () => {
    vi.useFakeTimers();
    let refreshCalls = 0;
    const fetchImpl = fakeFetch((url) => {
      if (url.endsWith("/auth/login")) {
        return { status: 200, body: LOGIN_OK };
      }
      refreshCalls += 1;
      return {
        status: 200,
        body: { statusCode: 200, status: "success", data: { accessToken: "at-2", refreshToken: "rt-2", expiresIn: 3600 } },
      };
    });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl, auth: { autoRefresh: true } });
    await kirak.api("auth.login", { email: "a@example.com", password: "x" });

    expect(refreshCalls).toBe(0);
    // expiresIn 3600s, refresh fires 60s before expiry -> advance past T-60s.
    await vi.advanceTimersByTimeAsync(3600_000 - 60_000 + 1000);

    expect(refreshCalls).toBe(1);
    expect((await kirak.session.get())?.accessToken).toBe("at-2");
  });

  it("does not schedule a refresh when disabled (the default)", async () => {
    vi.useFakeTimers();
    let refreshCalls = 0;
    const fetchImpl = fakeFetch((url) => {
      if (url.endsWith("/auth/login")) {
        return { status: 200, body: LOGIN_OK };
      }
      refreshCalls += 1;
      return { status: 200, body: { statusCode: 200, status: "success", data: {} } };
    });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });
    await kirak.api("auth.login", { email: "a@example.com", password: "x" });

    await vi.advanceTimersByTimeAsync(3600_000 + 60_000);

    expect(refreshCalls).toBe(0);
  });
});
