function base64UrlDecode(input: string): string | null {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  try {
    if (typeof atob === "function") {
      return atob(padded);
    }
    const nodeBuffer = (globalThis as { Buffer?: { from(s: string, enc: string): { toString(enc: string): string } } })
      .Buffer;
    return nodeBuffer ? nodeBuffer.from(padded, "base64").toString("binary") : null;
  } catch {
    return null;
  }
}

/** The access token's `exp` claim in ms, or null if it is not a decodable JWT.
 * No signature check - the server owns token validity; this only schedules a refresh. */
export function decodeJwtExpMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const json = base64UrlDecode(parts[1] as string);
  if (json === null) {
    return null;
  }
  try {
    const payload = JSON.parse(json) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Absolute expiry (ms epoch): `expiresIn` seconds when the server sent one,
 * else the JWT `exp` claim (social and web-auth responses carry no expiresIn). */
export function resolveExpiresAt(expiresIn: unknown, accessToken: string, now: number): number | null {
  if (typeof expiresIn === "number" && expiresIn > 0) {
    return now + expiresIn * 1000;
  }
  return decodeJwtExpMs(accessToken);
}
