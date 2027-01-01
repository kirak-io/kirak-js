import { describe, expect, it } from "vitest";
import { createClient } from "../src/index.js";
import type { AuthStore } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";

const USER = { user_id: 1, email: "a@example.com" };
const REFRESH_OK = {
  status: 200,
  body: { statusCode: 200, status: "success", data: { accessToken: "at-n", refreshToken: "rt-n", expiresIn: 3600 } },
};

describe("store durability", () => {
  it("clear() resolves only after the store removal has landed", async () => {
    const data = new Map<string, string>();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const store: AuthStore = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => { data.set(k, v); },
      removeItem: async (k) => { await gate; data.delete(k); },
    };
    const k = createClient("https://api.example.com", { fetch: fakeFetch(REFRESH_OK), auth: { storage: store } });
    await k.session.adoptSession({ accessToken: "a", refreshToken: "r", expiresIn: 3600, user: USER });
    expect(data.has("kirak.session")).toBe(true);

    let resolved = false;
    const clearing = k.session.clear().then(() => { resolved = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(resolved).toBe(false);
    expect(data.has("kirak.session")).toBe(true);

    release();
    await clearing;
    expect(data.has("kirak.session")).toBe(false);
  });

  it("does not adopt a stored session with an older expiresAt", async () => {
    const data = new Map<string, string>();
    const store: AuthStore = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => { data.set(k, v); },
      removeItem: (k) => { data.delete(k); },
    };
    const f = fakeFetch(REFRESH_OK);
    const k = createClient("https://api.example.com", { fetch: f, auth: { storage: store } });
    await k.session.adoptSession({ accessToken: "a1", refreshToken: "r1", expiresIn: 3600, user: USER });
    data.set("kirak.session", JSON.stringify({
      accessToken: "a0", refreshToken: "r0", expiresIn: 60, expiresAt: Date.now() + 60_000, user: USER,
    }));

    await k.session.refresh();

    expect(JSON.parse(f.calls[0]!.init!.body as string)).toEqual({ refreshToken: "r1" });
  });

  it("a corrupt entry with a throwing removeItem does not reject", async () => {
    const store: AuthStore = {
      getItem: () => "not json",
      setItem: () => {},
      removeItem: () => Promise.reject(new Error("boom")),
    };
    const k = createClient("https://api.example.com", { fetch: fakeFetch(REFRESH_OK), auth: { storage: store } });
    expect(await k.session.get()).toBeNull();
  });
});
