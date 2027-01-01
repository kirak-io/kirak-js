import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "../../packages/kirak/dist/index.js";

// Exercises the built package (dist/, exactly what `npm install kirak` gives a consumer)
// against the live backend the harness boots - smoke.integration.test.ts proves Kirak's
// wire contract with raw fetch(); this proves the SDK's own request/auth/api code against
// that same real server, which no other test (unit tests mock fetch) currently covers.

describe("kirak SDK against a live backend", () => {
  let baseUrl: string;

  beforeAll(() => {
    if (!process.env.KIRAK_TEST_URL) {
      throw new Error("KIRAK_TEST_URL not set - globalSetup did not run");
    }
    baseUrl = process.env.KIRAK_TEST_URL;
  });

  it("signs up, signs in, and reads back a real JWT session", async () => {
    const kirak = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";

    const signUp = await kirak.api<{ user: { email: string } }>("auth.register", { email, password, first_name: "Test" });
    expect(signUp.error).toBeNull();
    expect(signUp.data?.user.email).toBe(email);

    const login = await kirak.api<{ user: { email: string }; accessToken: string; refreshToken: string }>("auth.login", { email, password });
    expect(login.error).toBeNull();
    expect(login.data?.accessToken).toBeTruthy();
    expect(login.data?.refreshToken).toBeTruthy();
    expect(login.data?.user.email).toBe(email);

    const session = await kirak.session.get();
    expect(session?.accessToken).toBe(login.data?.accessToken);
  });

  it("attaches the session's Bearer token automatically on api() calls", async () => {
    const kirak = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });
    await kirak.api("auth.login", { email, password });

    // auth.me hits GET /auth/me, which requires a valid Authorization header - success
    // here proves the SDK attached the real Bearer token, not just that login worked.
    const { data, error } = await kirak.api<{ email: string }>("auth.me", undefined, { method: "GET" });
    expect(error).toBeNull();
    expect(data?.email).toBe(email);
  });

  it("creates then fetches a record through the generic api() dispatcher", async () => {
    const kirak = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });
    await kirak.api("auth.login", { email, password });

    const title = `SDK integration test ${Date.now()}`;
    const created = await kirak.api<{ id: string }>("posts.create", {
      data: { title, body: "..." },
    });
    expect(created.error).toBeNull();
    expect(created.data?.id).toBeTruthy();

    const fetched = await kirak.api<Array<{ id: string; title: string }>>("posts.fetch", {
      limit: 50,
    });
    expect(fetched.error).toBeNull();
    expect(fetched.data?.some((p) => p.id === created.data?.id && p.title === title)).toBe(true);
  });

  it("runs all ten model operations", async () => {
    const kirak = createClient(baseUrl);
    const run = Date.now();
    const email = `admin${run}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });
    await kirak.api("auth.login", { email, password });

    const call = async <T>(operation: string, params: Record<string, unknown>): Promise<T | null> => {
      const { data, error } = await kirak.api<T>(operation, params);
      expect(error, operation).toBeNull();
      return data;
    };
    const exists = async (id: string) => (await call<{ exists: boolean }>("posts.exists", { id }))?.exists;

    const slug = `ops-${run}`;
    const id = (await call<{ id: string }>("posts.create", { data: { title: `Ops ${run}`, slug } }))!.id;
    const other = (await call<{ id: string }>("posts.create", { data: { title: "Other" } }))!.id;

    expect(await call("posts.fetch", { id })).toMatchObject([{ id, slug }]);
    expect(await call("posts.search", { search: `Ops ${run}` })).toMatchObject([{ id }]);
    expect(await call("posts.count", { id__in: [id, other] })).toMatchObject({ count: 2 });
    expect(await exists(id)).toBe(true);

    await call("posts.update", { where: { id }, data: { status: "published" } });
    expect(await call("posts.fetch", { id })).toMatchObject([{ status: "published" }]);

    await call("posts.upsert", { where: { slug }, data: { title: "Upserted" } });
    expect(await call("posts.fetch", { slug })).toMatchObject([{ id, title: "Upserted" }]);

    expect(await call("posts.delete", { id })).toMatchObject({ deleted_count: 1 });
    expect(await exists(id)).toBe(false);
    expect(await exists(other)).toBe(true);

    expect(await call("posts.restore", { where: { id } })).toMatchObject({ restored_count: 1 });
    expect(await exists(id)).toBe(true);

    // Kirak refuses destroy on a soft-delete model such as posts.
    const todos = [];
    for (const text of ["one", "two", "keep"]) {
      todos.push((await call<{ id: string }>("todos.create", { data: { text } }))!.id);
    }
    expect(await call("todos.destroy", { id__in: todos.slice(0, 2) })).toMatchObject({ deleted_count: 2 });
    expect(await call("todos.count", { id__in: todos })).toMatchObject({ count: 1 });
  });

  it("authenticates a serverKey client with an API key", async () => {
    const user = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await user.api("auth.register", { email, password });
    await user.api("auth.login", { email, password });
    const key = await user.api<{ api_key: string }>("auth.api-keys.create", { name: "sdk test" });
    expect(key.error).toBeNull();

    const server = createClient(baseUrl, { serverKey: key.data!.api_key });
    const { error } = await server.api("todos.fetch");
    expect(error).toBeNull();
  });

  it("returns a KirakError in the result tuple for a real 403, never throws", async () => {
    const kirak = createClient(baseUrl);
    const { data, error } = await kirak.api("todos.fetch");
    expect(data).toBeNull();
    expect(error?.httpStatus).toBe(403);
  });

  it("signs out and clears the session", async () => {
    const kirak = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });
    await kirak.api("auth.login", { email, password });

    const { error } = await kirak.api("auth.logout");
    expect(error).toBeNull();
    expect(await kirak.session.get()).toBeNull();
  });

  it("adoptSession on a second client makes it act as the signed-in user", async () => {
    const first = createClient(baseUrl);
    const email = `sdk${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await first.api("auth.register", { email, password });
    const login = await first.api<{ accessToken: string; refreshToken: string; expiresIn: number }>("auth.login", { email, password });

    const second = createClient(baseUrl);
    const adopted = await second.session.adoptSession(login.data!);
    expect(adopted.error).toBeNull();
    const me = await second.api<{ email: string }>("auth.me", undefined, { method: "GET" });
    expect(me.data?.email).toBe(email);
  });
});
