import { describe, expect, it, vi } from "vitest";
import { createClient, KirakError } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";
import { makeJwt } from "./helpers/jwt.js";

const USER = { user_id: 1, email: "a@example.com", first_name: "Ada" };
const ok = (data: unknown) => ({ status: 200, body: { statusCode: 200, status: "success", data } });
const LOGIN = ok({ user: USER, accessToken: "at-1", refreshToken: "rt-1", expiresIn: 3600 });
const FAIL = { status: 401, body: { statusCode: 401, status: "error", error: "INVALID_CREDENTIALS", message: "bad" } };

function client(f: ReturnType<typeof fakeFetch>, extra = {}) {
  return createClient("https://api.example.com", { fetch: f, ...extra });
}

describe("auto-capture of /auth/* token responses", () => {
  it("auth.login adopts the session and returns the wire data unchanged", async () => {
    const k = client(fakeFetch(LOGIN));
    const events: string[] = [];
    k.session.onChange((e) => events.push(e));

    const { data, error } = await k.api<{ user: typeof USER }>("auth.login", { email: "a@example.com", password: "x" });

    expect(error).toBeNull();
    expect(data?.user.first_name).toBe("Ada");
    expect(events).toEqual(["SIGNED_IN"]);
    expect((await k.session.get())?.user).toEqual(USER);
  });

  it("auth.verify-otp adopts the session", async () => {
    const k = client(fakeFetch(LOGIN));
    await k.api("auth.verify-otp", { phone_number: "+14155552671", otp: "482913" });
    expect((await k.session.get())?.accessToken).toBe("at-1");
  });

  it("a social response with NO expiresIn is adopted via the JWT exp claim", async () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const at = makeJwt(exp);
    const f = fakeFetch(ok({ user: USER, accessToken: at, refreshToken: "rt-s", flow: "login", platform: "ios" }));
    const k = client(f);

    const { error } = await k.api("auth.google-oauth2.mobile", { id_token: "x" });

    expect(error).toBeNull();
    expect((await k.session.get())?.expiresAt).toBe(exp * 1000);
    expect(f.calls).toHaveLength(1); // user came with the response: no /auth/me
  });

  it("a token response with no user and no expiresIn adopts and loads the user", async () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const f = fakeFetch((url) =>
      url.endsWith("/auth/me") ? ok(USER) : ok({ accessToken: makeJwt(exp), refreshToken: "rt-w" }),
    );
    const k = client(f);
    await k.api("auth.token.exchange", { code: "c", code_verifier: "v", redirect_to: "app://cb" });
    expect((await k.session.get())?.user).toEqual(USER);
  });

  it("returns the adoption error instead of a half-signed-in success", async () => {
    const k = client(fakeFetch(ok({ accessToken: "opaque", refreshToken: "rt" })));
    const { data, error } = await k.api("auth.verify-otp", { phone_number: "+1", otp: "1" });
    expect(data).toBeNull();
    expect(error?.code).toBe("INVALID_SESSION");
    expect(await k.session.get()).toBeNull();
  });

  it("a failed login never sets a session and is not refreshed", async () => {
    const f = fakeFetch(FAIL);
    const k = client(f);
    const { error } = await k.api("auth.login", { email: "a", password: "b" });
    expect(error).toBeInstanceOf(KirakError);
    expect(error?.code).toBe("INVALID_CREDENTIALS");
    expect(await k.session.get()).toBeNull();
    expect(f.calls).toHaveLength(1);
  });

  it("with a live session, a 401 from an /auth/* path does not trigger a refresh", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : FAIL));
    const k = client(f);
    await k.api("auth.login", {});

    const { error } = await k.api("auth.me", undefined, { method: "GET" });

    expect(error?.code).toBe("INVALID_CREDENTIALS");
    expect(f.calls.some((c) => c.url.endsWith("/auth/refresh-token"))).toBe(false);
    expect(f.calls.filter((c) => c.url.endsWith("/auth/me"))).toHaveLength(1);
  });

  it("auth.register issues no tokens and creates no session", async () => {
    const k = client(fakeFetch(ok({ user: USER, verification_email_sent: true })));
    await k.api("auth.register", { email: "a@example.com", password: "x" });
    expect(await k.session.get()).toBeNull();
  });

  it("does not adopt anything outside /auth/", async () => {
    const k = client(fakeFetch(ok({ accessToken: "at", refreshToken: "rt", expiresIn: 60 })));
    await k.api("posts.fetch");
    expect(await k.session.get()).toBeNull();
  });
});

describe("autoAdopt", () => {
  it("is off by default when a serverKey is set", async () => {
    const k = client(fakeFetch(LOGIN), { serverKey: "kirak_x" });
    await k.api("auth.login", { email: "a", password: "b" });
    expect(await k.session.get()).toBeNull();
  });
  it("sends the serverKey as the Bearer token, and the adopted token on the /auth/me lookup", async () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const jwt = makeJwt(exp);
    const f = fakeFetch((url) =>
      url.endsWith("/auth/me") ? ok(USER) : ok({ accessToken: jwt, refreshToken: "rt-w" }),
    );
    const k = client(f, { serverKey: "kirak_x", auth: { autoAdopt: true } });
    await k.api("auth.token.exchange", { code: "c", code_verifier: "v", redirect_to: "app://cb" });
    const exchange = new Headers(f.calls[0]!.init!.headers);
    expect(exchange.get("authorization")).toBe("Bearer kirak_x");
    expect(exchange.get("x-api-key")).toBeNull();
    const me = f.calls.find((c) => c.url.endsWith("/auth/me"))!;
    expect(new Headers(me.init!.headers).get("authorization")).toBe(`Bearer ${jwt}`);
  });
  it("sends the signed-in session's token, not the serverKey, once a session is adopted", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : ok({})));
    const k = client(f, { serverKey: "kirak_x", auth: { autoAdopt: true } });
    await k.api("auth.login", {});
    await k.api("posts.fetch");
    const fetchCall = f.calls.find((c) => c.url.includes("/posts/fetch"))!;
    expect(new Headers(fetchCall.init!.headers).get("authorization")).toBe("Bearer at-1");
  });
  it("can be forced on with a serverKey, or off without one", async () => {
    const on = client(fakeFetch(LOGIN), { serverKey: "kirak_x", auth: { autoAdopt: true } });
    await on.api("auth.login", {});
    expect((await on.session.get())?.accessToken).toBe("at-1");

    const off = client(fakeFetch(LOGIN), { auth: { autoAdopt: false } });
    await off.api("auth.login", {});
    expect(await off.session.get()).toBeNull();
  });
});

describe("auth.logout", () => {
  it("fills `token` from the stored refresh token, clears the session, fires SIGNED_OUT", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : ok(null)));
    const k = client(f);
    await k.api("auth.login", {});
    const events: string[] = [];
    k.session.onChange((e) => events.push(e));

    const { error } = await k.api("auth.logout");

    expect(error).toBeNull();
    expect(events).toEqual(["SIGNED_OUT"]);
    expect(await k.session.get()).toBeNull();
    const call = f.calls.find((c) => c.url.endsWith("/auth/logout"))!;
    expect(JSON.parse(call.init!.body as string)).toEqual({ token: "rt-1" });
  });

  it("still clears the session for a logout path carrying a query string", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : ok(null)));
    const k = client(f);
    await k.api("auth.login", {});
    const events: string[] = [];
    k.session.onChange((e) => events.push(e));

    await k.api("auth.logout", undefined, { method: "GET" });

    expect(events).toEqual(["SIGNED_OUT"]);
    expect(await k.session.get()).toBeNull();
  });

  it("clears the session even when the network call fails", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : { status: 500, body: { status: "error", error: "INTERNAL_ERROR" } }));
    const k = client(f);
    await k.api("auth.login", {});
    const { error } = await k.api("auth.logout");
    expect(error).not.toBeNull();
    expect(await k.session.get()).toBeNull();
  });

  it("makes no network call when there is no session and no token", async () => {
    const f = fakeFetch(ok(null));
    const k = client(f);
    const { error } = await k.api("auth.logout");
    expect(error).toBeNull();
    expect(f.calls).toHaveLength(0);
  });
});

describe("auth.refresh-token via api()", () => {
  it("rotates tokens and keeps the user, firing TOKEN_REFRESHED", async () => {
    const f = fakeFetch((url) =>
      url.endsWith("/auth/login") ? LOGIN : ok({ accessToken: "at-2", refreshToken: "rt-2", expiresIn: 3600 }),
    );
    const k = client(f);
    await k.api("auth.login", {});
    const events: string[] = [];
    k.session.onChange((e) => events.push(e));

    await k.api("auth.refresh-token", { refreshToken: "rt-1" });

    const s = await k.session.get();
    expect(s?.accessToken).toBe("at-2");
    expect(s?.user).toEqual(USER);
    expect(events).toEqual(["TOKEN_REFRESHED"]);
  });
});

describe("a slow manual auth.refresh-token response", () => {
  const REFRESH = ok({ accessToken: "at-old2", refreshToken: "rt-old2", expiresIn: 3600 });

  async function startGated() {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let started = false;
    const inner = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : REFRESH));
    const slow = Object.assign(
      async (u: string, i?: RequestInit) => {
        if (u.endsWith("/auth/refresh-token")) {
          started = true;
          await gate;
        }
        return inner(u, i);
      },
      { calls: inner.calls },
    );
    const k = client(slow as never);
    await k.api("auth.login", {});
    const pending = k.api("auth.refresh-token", { refreshToken: "rt-1" });
    await vi.waitFor(() => expect(started).toBe(true));
    return { k, pending, release };
  }

  it("does not overwrite a newer session adopted meanwhile", async () => {
    const { k, pending, release } = await startGated();
    await k.session.adoptSession({
      accessToken: "at-new", refreshToken: "rt-new", expiresIn: 3600, user: { user_id: 2, email: "b@example.com" },
    });
    release();
    await pending;
    const s = await k.session.get();
    expect(s?.accessToken).toBe("at-new");
    expect(s?.refreshToken).toBe("rt-new");
    expect(s?.user).toEqual({ user_id: 2, email: "b@example.com" });
  });

  it("does not resurrect a session cleared meanwhile", async () => {
    const { k, pending, release } = await startGated();
    await k.session.clear();
    release();
    await pending;
    expect(await k.session.get()).toBeNull();
  });
});

describe("single-flight refresh-on-401", () => {
  it("refreshes once for two concurrent 401s, then retries both", async () => {
    let refreshed = false;
    let refreshCalls = 0;
    const f = fakeFetch((url) => {
      if (url.endsWith("/auth/login")) return LOGIN;
      if (url.endsWith("/auth/refresh-token")) {
        refreshCalls += 1;
        refreshed = true;
        return ok({ accessToken: "at-2", refreshToken: "rt-2", expiresIn: 3600 });
      }
      return refreshed ? ok([{ id: 1 }]) : { status: 401, body: { statusCode: 401, status: "error", error: "TOKEN_EXPIRED" } };
    });
    const k = client(f);
    await k.api("auth.login", {});

    const [r1, r2] = await Promise.all([k.api("posts.fetch"), k.api("posts.fetch")]);

    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();
    expect(refreshCalls).toBe(1);
    expect((await k.session.get())?.accessToken).toBe("at-2");
  });
});

describe("auth.me", () => {
  it("is a GET when called with method GET and carries the bearer token", async () => {
    const f = fakeFetch((url) => (url.endsWith("/auth/login") ? LOGIN : ok(USER)));
    const k = client(f);
    await k.api("auth.login", {});
    const { data, error } = await k.api<typeof USER>("auth.me", undefined, { method: "GET" });
    expect(error).toBeNull();
    expect(data?.user_id).toBe(1);
    const call = f.calls.find((c) => c.url.endsWith("/auth/me"))!;
    expect(call.init?.method).toBe("GET");
    expect(new Headers(call.init!.headers).get("authorization")).toBe("Bearer at-1");
  });
});
