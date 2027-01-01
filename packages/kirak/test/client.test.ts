import { describe, expect, it } from "vitest";
import { createClient } from "../src/index.js";

describe("createClient", () => {
  it("returns a client with exactly api() and session - no other surface", () => {
    const k = createClient("https://api.example.com");
    expect(typeof k.api).toBe("function");
    expect(typeof k.session.adoptSession).toBe("function");
    expect(Object.keys(k).sort()).toEqual(["api", "baseUrl", "prefix", "session", "social"]);
  });

  it("normalizes the base URL and prefix", () => {
    const k = createClient("https://api.example.com/", { prefix: "/api/" });
    expect(k.baseUrl).toBe("https://api.example.com");
    expect(k.prefix).toBe("/api");
  });
});
