/** Unsigned test JWT whose payload carries only `exp` (seconds since epoch). */
export function makeJwt(expSeconds: number): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ exp: expSeconds })}.sig`;
}
