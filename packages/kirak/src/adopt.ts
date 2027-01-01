import { unwrapEnvelope } from "./envelope.js";
import { KirakError } from "./errors.js";
import type { KirakClientInternal } from "./internal.js";
import { resolveExpiresAt } from "./jwt.js";
import { notify, setSession } from "./session.js";
import type { AdoptSessionInput, KirakResult, KirakSession, KirakUser } from "./types.js";

const OPERATION = "session.adoptSession";

function fail(code: string, message: string): KirakResult<KirakSession> {
  return { data: null, error: new KirakError({ code, message, operation: OPERATION }) };
}

/** GET /auth/me with an explicit bearer token. Deliberately bypasses request()
 * so the not-yet-adopted token never touches client session state. */
async function fetchUser(kirak: KirakClientInternal, accessToken: string): Promise<KirakUser | null> {
  const headers: Record<string, string> = {
    ...(kirak.options.headers ?? {}),
    authorization: `Bearer ${accessToken}`,
  };
  try {
    const res = await kirak.fetchImpl(kirak.baseUrl + "/auth/me", { method: "GET", headers });
    const result = await unwrapEnvelope<KirakUser>(res, "auth.me");
    if (!result.data) {
      return null;
    }
    // /auth/me echoes the caller's bearer token in the user object; never
    // keep it in the session (it would be persisted and re-rendered).
    const user: Record<string, unknown> = { ...result.data };
    delete user.token;
    return user as KirakUser;
  } catch {
    return null;
  }
}

/** The single writer of "signed in": every login path (password, OTP, social,
 * web-auth token, deep link, native provider SDK) ends here. */
export async function adoptSession(
  kirak: KirakClientInternal,
  input: AdoptSessionInput,
): Promise<KirakResult<KirakSession>> {
  await kirak.ready;
  if (!input?.accessToken || !input?.refreshToken) {
    return fail("INVALID_SESSION", "accessToken and refreshToken are required");
  }
  const now = Date.now();
  const expiresAt = resolveExpiresAt(input.expiresIn, input.accessToken, now);
  if (expiresAt === null) {
    return fail("INVALID_SESSION", "No expiresIn and the access token has no decodable exp claim");
  }
  if (expiresAt <= now) {
    return fail("INVALID_SESSION", "The access token is already expired");
  }

  const startGeneration = kirak.session.generation;
  const user = input.user ?? (await fetchUser(kirak, input.accessToken));
  if (kirak.session.generation !== startGeneration) {
    return fail("SESSION_SUPERSEDED", "The session changed while it was being adopted");
  }

  const session: KirakSession = {
    accessToken: input.accessToken,
    refreshToken: input.refreshToken,
    expiresIn: Math.round((expiresAt - now) / 1000),
    expiresAt,
    user,
  };
  setSession(kirak, session);
  notify(kirak, "SIGNED_IN");
  return { data: session, error: null };
}
