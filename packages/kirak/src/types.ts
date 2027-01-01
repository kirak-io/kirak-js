import type { KirakError } from "./errors.js";

export interface AuthStore {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

export interface KirakAuthOptions {
  storage?: AuthStore;
  persistSession?: boolean;
  autoRefresh?: boolean;
  flow?: "header" | "cookie";
  /** Adopt tokens from any successful /auth/* response and clear the session on
   * /auth/logout. Default true; default false when `serverKey` is set (one
   * shared server-side client must not become one user's session). */
  autoAdopt?: boolean;
}

export interface KirakClientOptions {
  prefix?: string;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  /** Server-to-server only (kirak_ key, sent as the Bearer token when no session is signed in). Never ship in a browser bundle. */
  serverKey?: string;
  /** Reserved seam - unused in v1. */
  publishableKey?: string;
  auth?: KirakAuthOptions;
}

export interface KirakPagination {
  limit: number;
  page: number;
  offset: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

export interface KirakResult<T> {
  data: T | null;
  error: KirakError | null;
  pagination?: KirakPagination;
}

/** The authenticated user exactly as Kirak returns it (snake_case wire shape). */
export interface KirakUser {
  user_id: number | string;
  [key: string]: unknown;
}

/** A signed-in session. `expiresAt` is ms epoch, computed client-side when the
 * tokens are adopted. `user` is null when the server response carried none and
 * the follow-up /auth/me lookup failed. */
export interface KirakSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  expiresAt: number;
  user: KirakUser | null;
}

export interface AdoptSessionInput {
  accessToken: string;
  refreshToken: string;
  /** Seconds. When omitted the JWT `exp` claim is used. */
  expiresIn?: number;
  user?: KirakUser | null;
}

export type KirakAuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED";
