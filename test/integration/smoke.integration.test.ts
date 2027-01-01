import { beforeAll, describe, expect, it } from "vitest";

const BASE = (): string => process.env.KIRAK_TEST_URL as string;

describe("integration harness smoke", () => {
  beforeAll(() => {
    if (!process.env.KIRAK_TEST_URL) {
      throw new Error("KIRAK_TEST_URL not set - globalSetup did not run");
    }
  });

  it("serves a public model with the canonical success envelope", async () => {
    const res = await fetch(`${BASE()}/posts/fetch`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.statusCode).toBe(200);
    expect(body.status).toBe("success");
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("returns the canonical error envelope for an unknown model", async () => {
    const res = await fetch(`${BASE()}/ghosts/fetch`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.status).toBe("error");
    expect(body.error).toBe("NOT_FOUND");
  });

  it("requires a credential for a user-scoped model", async () => {
    const res = await fetch(`${BASE()}/todos/fetch`);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.status).toBe("error");
  });

  it("registers + logs in a user (auth module wired)", async () => {
    const email = `t${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";

    const reg = await fetch(`${BASE()}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(reg.status).toBe(200);

    const login = await fetch(`${BASE()}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.status).toBe(200);
    const body = await login.json();
    expect(body.status).toBe("success");
    expect(body.data.accessToken).toBeTruthy();
    expect(body.data.refreshToken).toBeTruthy();
  });
});
