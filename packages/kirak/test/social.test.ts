import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";

const USER = { user_id: 7, email: "a@example.com" };
const SIGNED_IN = { status: 200, body: { statusCode: 200, status: "success",
  data: { user: USER, accessToken: "at-1", refreshToken: "rt-1", expiresIn: 3600 } } };
const BASE = "https://api.example.com";
const APP = "com.example.app://auth";

function client(f: ReturnType<typeof fakeFetch>) {
  return createClient(BASE, { fetch: f });
}

function body(f: ReturnType<typeof fakeFetch>, call = 0) {
  return JSON.parse(String(f.calls[call]!.init!.body)) as Record<string, unknown>;
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

describe("kirak.social", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("createNonce: hashed is the SHA-256 hex of raw", async () => {
    const k = client(fakeFetch(SIGNED_IN));
    const { raw, hashed } = await k.social.createNonce();
    const expected = Array.from(await sha256(raw), (b) => b.toString(16).padStart(2, "0")).join("");
    expect(raw.length).toBe(32);
    expect(hashed).toBe(expected);
  });

  it("signInWithIdToken posts the token and raw nonce to the mobile route and adopts the session", async () => {
    const f = fakeFetch(SIGNED_IN);
    const k = client(f);
    const { data, error } = await k.social.signInWithIdToken({
      provider: "google-oauth2", idToken: "id-tok", nonce: "raw-n", firstName: "Ada" });
    expect(error).toBeNull();
    expect(data?.user).toEqual(USER);
    expect(f.calls[0]!.url).toBe(`${BASE}/auth/google-oauth2/mobile`);
    expect(body(f)).toEqual({ id_token: "id-tok", nonce: "raw-n", first_name: "Ada" });
    expect((await k.session.get())?.accessToken).toBe("at-1");
  });

  it("signInWithCode posts the native code with its verifier and redirect URI", async () => {
    const f = fakeFetch(SIGNED_IN);
    await client(f).social.signInWithCode({
      provider: "tiktok", code: "c1", codeVerifier: "v1", redirectUri: "https://app.example.com/cb" });
    expect(f.calls[0]!.url).toBe(`${BASE}/auth/tiktok/mobile`);
    expect(body(f)).toEqual({ code: "c1", code_verifier: "v1", redirect_uri: "https://app.example.com/cb" });
  });

  it("signInWithOAuth with an adapter: PKCE challenge in the login URL, verifier at the exchange", async () => {
    const f = fakeFetch(SIGNED_IN);
    const k = client(f);
    let opened = "";
    const { data, error } = await k.social.signInWithOAuth({
      provider: "github",
      redirectTo: APP,
      openAuthSession: async (url, redirectTo) => {
        opened = url;
        expect(redirectTo).toBe(APP);
        return `${APP}?code=one-time`;
      },
    });
    expect(error).toBeNull();
    expect(data?.accessToken).toBe("at-1");

    const login = new URL(opened);
    expect(`${login.origin}${login.pathname}`).toBe(`${BASE}/auth/github/login`);
    expect(login.searchParams.get("redirect_to")).toBe(APP);
    expect(login.searchParams.get("code_challenge_method")).toBe("S256");

    expect(f.calls[0]!.url).toBe(`${BASE}/auth/token/exchange`);
    const sent = body(f);
    expect(sent.code).toBe("one-time");
    expect(sent.redirect_to).toBe(APP);
    const verifier = String(sent.code_verifier);
    expect(verifier).toMatch(/^[A-Za-z0-9\-._~]{64}$/);
    const challenge = btoa(String.fromCharCode(...(await sha256(verifier))))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(login.searchParams.get("code_challenge")).toBe(challenge);
  });

  it("signInWithOAuth does not put the auth route under the model prefix", async () => {
    const k = createClient(BASE, { fetch: fakeFetch(SIGNED_IN), prefix: "/api/v1" });
    let opened = "";
    await k.social.signInWithOAuth({
      provider: "github",
      redirectTo: APP,
      openAuthSession: async (url) => {
        opened = url;
        return `${APP}?code=one-time`;
      },
    });
    expect(new URL(opened).pathname).toBe("/auth/github/login");
  });

  it("signInWithOAuth returns the error the sign-in came back with, without exchanging", async () => {
    const f = fakeFetch(SIGNED_IN);
    const { data, error } = await client(f).social.signInWithOAuth({
      provider: "github", redirectTo: APP,
      openAuthSession: async () => `${APP}?error=SOCIAL_AUTH_CANCELLED&error_description=cancelled`,
    });
    expect(data).toBeNull();
    expect(error?.code).toBe("SOCIAL_AUTH_CANCELLED");
    expect(f.calls).toHaveLength(0);
  });

  it("web: signInWithOAuth redirects, completeOAuth exchanges with the stored verifier once", async () => {
    const store = new Map<string, string>();
    const assign = vi.fn();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    vi.stubGlobal("location", { assign, href: "" });
    const f = fakeFetch(SIGNED_IN);
    const k = client(f);

    const started = await k.social.signInWithOAuth({ provider: "github", redirectTo: "https://app.example.com/cb" });
    expect(started).toEqual({ data: null, error: null });
    expect(String(assign.mock.calls[0]![0])).toContain("/auth/github/login?");

    const done = await k.social.completeOAuth("https://app.example.com/cb?code=c9");
    expect(done.error).toBeNull();
    expect(body(f).code).toBe("c9");
    expect(body(f).redirect_to).toBe("https://app.example.com/cb");

    const again = await k.social.completeOAuth("https://app.example.com/cb?code=c9");
    expect(again.error?.code).toBe("INVALID_GRANT");
  });

  it("reports a missing WebCrypto instead of throwing", async () => {
    vi.stubGlobal("crypto", undefined);
    const { error } = await client(fakeFetch(SIGNED_IN)).social.signInWithOAuth({
      provider: "github", redirectTo: APP, openAuthSession: async () => APP });
    expect(error?.code).toBe("CRYPTO_UNAVAILABLE");
  });
});
