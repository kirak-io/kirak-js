import { describe, expect, it, vi } from "vitest";
import { createClient } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";
import { makeJwt } from "./helpers/jwt.js";

const USER = { user_id: 7, email: "a@example.com" };
const ME_OK = { status: 200, body: { statusCode: 200, status: "success", data: USER } };

function client(fetchImpl: ReturnType<typeof fakeFetch>, extra = {}) {
  return createClient("https://api.example.com", { fetch: fetchImpl, ...extra });
}

describe("session.adoptSession", () => {
  it("adopts tokens with expiresIn and a user, persists, fires SIGNED_IN, makes no network call", async () => {
    const f = fakeFetch(ME_OK);
    const k = client(f);
    const events: string[] = [];
    k.session.onChange((e) => events.push(e));

    const { data, error } = await k.session.adoptSession({
      accessToken: "at", refreshToken: "rt", expiresIn: 3600, user: USER,
    });

    expect(error).toBeNull();
    expect(data?.user).toEqual(USER);
    expect(events).toEqual(["SIGNED_IN"]);
    expect(f.calls).toHaveLength(0);
    expect((await k.session.get())?.accessToken).toBe("at");
  });

  it("derives expiry from the JWT exp when expiresIn is missing", async () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const k = client(fakeFetch(ME_OK));
    const { data } = await k.session.adoptSession({ accessToken: makeJwt(exp), refreshToken: "rt", user: USER });
    expect(data?.expiresAt).toBe(exp * 1000);
  });

  it("rejects missing tokens, an undecodable expiry, and an already-expired token", async () => {
    const k = client(fakeFetch(ME_OK));
    const a = await k.session.adoptSession({ accessToken: "", refreshToken: "rt", expiresIn: 60 });
    const b = await k.session.adoptSession({ accessToken: "opaque", refreshToken: "rt" });
    const c = await k.session.adoptSession({ accessToken: makeJwt(1), refreshToken: "rt" });
    expect([a.error?.code, b.error?.code, c.error?.code]).toEqual(["INVALID_SESSION", "INVALID_SESSION", "INVALID_SESSION"]);
    expect(await k.session.get()).toBeNull();
  });

  it("looks up the user with an explicit bearer header, not via client state", async () => {
    const f = fakeFetch(ME_OK);
    const k = client(f);
    await k.session.adoptSession({ accessToken: "new-at", refreshToken: "rt", expiresIn: 60 });
    const call = f.calls[0]!;
    expect(call.url).toBe("https://api.example.com/auth/me");
    expect(new Headers(call.init!.headers).get("authorization")).toBe("Bearer new-at");
  });

  it("drops the bearer token that /auth/me echoes in the user, in memory and in the persisted store", async () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
    };
    const me = { status: 200, body: { statusCode: 200, status: "success", data: { ...USER, token: "at" } } };
    const k = client(fakeFetch(me), { auth: { storage: store } });
    const { data: session } = await k.session.adoptSession({ accessToken: "at", refreshToken: "rt", expiresIn: 60 });
    expect(session?.user).toEqual(USER);
    expect(session?.user).not.toHaveProperty("token");
    const persisted = JSON.parse(data.get("kirak.session")!) as { user: object };
    expect(persisted.user).not.toHaveProperty("token");
  });

  it("looks the user up with the adopted token, not the serverKey", async () => {
    const f = fakeFetch(ME_OK);
    const k = client(f, { serverKey: "kirak_x" });
    await k.session.adoptSession({ accessToken: "at", refreshToken: "rt", expiresIn: 60 });
    const headers = new Headers(f.calls[0]!.init!.headers);
    expect(headers.get("authorization")).toBe("Bearer at");
    expect(headers.get("x-api-key")).toBeNull();
  });

  it("adopts with user null when the user lookup fails (single-use codes are not wasted)", async () => {
    const k = client(fakeFetch({ status: 500, body: { statusCode: 500, status: "error", error: "INTERNAL_ERROR" } }));
    const { data, error } = await k.session.adoptSession({ accessToken: "at", refreshToken: "rt", expiresIn: 60 });
    expect(error).toBeNull();
    expect(data?.user).toBeNull();
    expect((await k.session.get())?.accessToken).toBe("at");
  });

  it("replaces the whole previous session (no stale user leaks)", async () => {
    const k = client(fakeFetch({ status: 500, body: { status: "error" } }));
    await k.session.adoptSession({ accessToken: "a1", refreshToken: "r1", expiresIn: 60, user: USER });
    await k.session.adoptSession({ accessToken: "a2", refreshToken: "r2", expiresIn: 60 });
    expect((await k.session.get())?.user).toBeNull();
  });

  it("errors with SESSION_SUPERSEDED if the session changes while the user lookup is in flight", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = fakeFetch(ME_OK);
    let started = false;
    const k = client(
      Object.assign(async (u: string, i?: RequestInit) => { started = true; await gate; return slow(u, i); }, { calls: slow.calls }) as never,
    );
    const pending = k.session.adoptSession({ accessToken: "a1", refreshToken: "r1", expiresIn: 60 });
    await vi.waitFor(() => expect(started).toBe(true)); // the user lookup is now in flight
    await k.session.adoptSession({ accessToken: "a2", refreshToken: "r2", expiresIn: 60, user: USER });
    release();
    expect((await pending).error?.code).toBe("SESSION_SUPERSEDED");
    expect((await k.session.get())?.accessToken).toBe("a2");
  });
});
