import { describe, expect, it } from "vitest";
import { decodeJwtExpMs, resolveExpiresAt } from "../src/jwt.js";
import { makeJwt } from "./helpers/jwt.js";

describe("decodeJwtExpMs", () => {
  it("returns exp in milliseconds", () => {
    expect(decodeJwtExpMs(makeJwt(2_000_000_000))).toBe(2_000_000_000_000);
  });
  it("returns null for a non-JWT, a bad payload, or a missing exp", () => {
    expect(decodeJwtExpMs("not-a-jwt")).toBeNull();
    expect(decodeJwtExpMs("a.!!!.c")).toBeNull();
    const noExp = `${Buffer.from("{}").toString("base64url")}.${Buffer.from("{}").toString("base64url")}.s`;
    expect(decodeJwtExpMs(noExp)).toBeNull();
  });
});

describe("resolveExpiresAt", () => {
  it("prefers a positive numeric expiresIn", () => {
    expect(resolveExpiresAt(60, makeJwt(1), 1_000)).toBe(61_000);
  });
  it("falls back to the JWT exp when expiresIn is missing or non-positive", () => {
    expect(resolveExpiresAt(undefined, makeJwt(10), 0)).toBe(10_000);
    expect(resolveExpiresAt(0, makeJwt(10), 0)).toBe(10_000);
  });
  it("returns null when neither is usable", () => {
    expect(resolveExpiresAt(undefined, "opaque", 0)).toBeNull();
  });
});
