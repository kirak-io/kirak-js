import { api } from "./api.js";
import { KirakError } from "./errors.js";
import type { KirakClientInternal } from "./internal.js";
import type { KirakResult, KirakUser } from "./types.js";

/** What every social sign-in answers with; the tokens are adopted into `session`. */
export interface SocialSignIn {
  user: KirakUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  flow?: string;
  platform?: string;
}

/** A nonce for an ID token sign-in: give `hashed` to the provider's SDK (Google, Apple,
 * any OpenID Connect provider), send `raw` with the ID token. */
export interface SocialNonce {
  raw: string;
  hashed: string;
}

export interface SignInWithIdTokenInput {
  /** The provider's name in kirak.json auth.social_providers, e.g. "google-oauth2". */
  provider: string;
  idToken: string;
  /** The raw nonce whose hash the provider's SDK put in the token. */
  nonce?: string;
  /** Apple gives the name only to the app, on the first sign-in. */
  firstName?: string;
  lastName?: string;
  deviceToken?: string;
}

export interface SignInWithCodeInput {
  provider: string;
  /** The authorization code a native SDK returned. */
  code: string;
  /** When the native SDK used PKCE. */
  codeVerifier?: string;
  /** When the native SDK used a redirect URI. */
  redirectUri?: string;
  deviceToken?: string;
}

export interface SignInWithOAuthInput {
  provider: string;
  /** Where the sign-in returns with a one-time code: one of kirak.json auth.redirect_urls. */
  redirectTo: string;
  /** Opens the system auth browser and resolves with the URL it returned to (redirectTo?code=...):
   * flutter_web_auth_2, expo-web-browser openAuthSessionAsync, ASWebAuthenticationSession, ...
   * Without it (web), the page navigates to the provider and completeOAuth() finishes on return. */
  openAuthSession?: (url: string, redirectTo: string) => Promise<string>;
  flow?: "login" | "signup";
  deviceToken?: string;
}

const PKCE_KEY = "kirak.social.pkce";
const VERIFIER_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

function cryptoApi(operation: string): Crypto {
  const c = globalThis.crypto;
  if (!c?.subtle || !c.getRandomValues) {
    // React Native has no WebCrypto: install a polyfill (react-native-quick-crypto, expo-crypto's).
    throw new KirakError({ code: "CRYPTO_UNAVAILABLE", operation,
      message: "WebCrypto (crypto.subtle, crypto.getRandomValues) is not available in this runtime." });
  }
  return c;
}

function randomString(length: number, operation: string): string {
  const bytes = cryptoApi(operation).getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => VERIFIER_CHARS[b % VERIFIER_CHARS.length]).join("");
}

async function sha256(text: string, operation: string): Promise<Uint8Array> {
  const digest = await cryptoApi(operation).subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(digest);
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function failure<T>(operation: string, error: unknown): KirakResult<T> {
  if (error instanceof KirakError) {
    return { data: null, error };
  }
  return { data: null, error: new KirakError({ code: "INTERNAL_ERROR", operation, message: String(error) }) };
}

/** The sign-in URL of the browser flow. */
function loginUrl(kirak: KirakClientInternal, input: SignInWithOAuthInput, challenge: string): string {
  const query = new URLSearchParams({
    redirect_to: input.redirectTo,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  if (input.flow) query.set("flow", input.flow);
  if (input.deviceToken) query.set("device_token", input.deviceToken);
  return `${kirak.baseUrl}/auth/${encodeURIComponent(input.provider)}/login?${query}`;
}

/** The code (or the error) a sign-in returned to redirectTo with. */
function codeFrom(url: string, operation: string): string {
  const query = new URL(url).searchParams;
  const error = query.get("error");
  if (error) {
    throw new KirakError({ code: error, operation, message: query.get("error_description") ?? error });
  }
  const code = query.get("code");
  if (!code) {
    throw new KirakError({ code: "INVALID_GRANT", operation, message: "The sign-in returned no code." });
  }
  return code;
}

function exchange(kirak: KirakClientInternal, code: string, codeVerifier: string, redirectTo: string) {
  return api<SocialSignIn>(kirak, "auth.token.exchange", { code, code_verifier: codeVerifier, redirect_to: redirectTo });
}

export interface KirakSocialApi {
  createNonce(): Promise<SocialNonce>;
  signInWithIdToken(input: SignInWithIdTokenInput): Promise<KirakResult<SocialSignIn>>;
  signInWithCode(input: SignInWithCodeInput): Promise<KirakResult<SocialSignIn>>;
  signInWithOAuth(input: SignInWithOAuthInput): Promise<KirakResult<SocialSignIn>>;
  /** Web only: finish a signInWithOAuth() redirect on the page it returned to. */
  completeOAuth(url?: string): Promise<KirakResult<SocialSignIn>>;
}

export function createSocialApi(kirak: KirakClientInternal): KirakSocialApi {
  return {
    async createNonce() {
      const raw = randomString(32, "social.createNonce");
      return { raw, hashed: hex(await sha256(raw, "social.createNonce")) };
    },

    signInWithIdToken(input) {
      return api<SocialSignIn>(kirak, `auth.${input.provider}.mobile`, {
        id_token: input.idToken,
        nonce: input.nonce,
        first_name: input.firstName,
        last_name: input.lastName,
        device_token: input.deviceToken,
      });
    },

    signInWithCode(input) {
      return api<SocialSignIn>(kirak, `auth.${input.provider}.mobile`, {
        code: input.code,
        code_verifier: input.codeVerifier,
        redirect_uri: input.redirectUri,
        device_token: input.deviceToken,
      });
    },

    async signInWithOAuth(input) {
      const operation = "social.signInWithOAuth";
      try {
        const verifier = randomString(64, operation);
        const url = loginUrl(kirak, input, base64Url(await sha256(verifier, operation)));
        if (input.openAuthSession) {
          const returned = await input.openAuthSession(url, input.redirectTo);
          return await exchange(kirak, codeFrom(returned, operation), verifier, input.redirectTo);
        }
        // Web: the verifier waits in this tab's sessionStorage until completeOAuth().
        globalThis.sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, redirectTo: input.redirectTo }));
        globalThis.location.assign(url);
        return { data: null, error: null };
      } catch (error) {
        return failure(operation, error);
      }
    },

    async completeOAuth(url) {
      const operation = "social.completeOAuth";
      try {
        const pending = globalThis.sessionStorage.getItem(PKCE_KEY);
        globalThis.sessionStorage.removeItem(PKCE_KEY);
        if (!pending) {
          throw new KirakError({ code: "INVALID_GRANT", operation,
            message: "No sign-in was started in this tab (signInWithOAuth)." });
        }
        const { verifier, redirectTo } = JSON.parse(pending) as { verifier: string; redirectTo: string };
        return await exchange(kirak, codeFrom(url ?? globalThis.location.href, operation), verifier, redirectTo);
      } catch (error) {
        return failure(operation, error);
      }
    },
  };
}
