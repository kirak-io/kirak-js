// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "../../packages/kirak/dist/index.js";
import type { KirakClient } from "../../packages/kirak/dist/index.js";
import { KirakProvider, useApi, useMutation, useSession, useUser } from "../../packages/kirak-react/dist/index.js";

// Exercises the built kirak-react package (dist/) - real hooks, a real createClient,
// against the same live backend the other integration tests use. sdk.integration.test.ts
// proves the plain kirak client against a real server; the unit tests prove kirak-react's
// hooks against a fake client. Neither proves the hooks work against a REAL client/server -
// this does, in particular that useSession/useUser correctly observe state the plain
// client changes (sign in via kirak.api("auth.login") directly, not through a hook).

describe("kirak-react against a live backend", () => {
  let baseUrl: string;

  beforeAll(() => {
    if (!process.env.KIRAK_TEST_URL) {
      throw new Error("KIRAK_TEST_URL not set - globalSetup did not run");
    }
    baseUrl = process.env.KIRAK_TEST_URL;
  });

  // Unlike a real browser tab, happy-dom's localStorage (where createClient()
  // persists a session by default) is shared across every test in this file,
  // not reset per test - a session signed in by one test would otherwise leak
  // into the next one's "signed out" client, which is exactly what happened
  // here (a "guest" test unexpectedly got the previous test's Bearer token).
  afterEach(() => {
    localStorage.clear();
  });

  function wrapperFor(client: KirakClient) {
    return ({ children }: { children: ReactNode }) => (
      <KirakProvider client={client}>{children}</KirakProvider>
    );
  }

  it("useSession reflects a real sign-in/out performed via the plain client", async () => {
    const kirak = createClient(baseUrl);
    const email = `react${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });

    const { result } = renderHook(() => useSession(), { wrapper: wrapperFor(kirak) });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();

    await act(async () => {
      const { error } = await kirak.api("auth.login", { email, password });
      expect(error).toBeNull();
    });
    expect(result.current.session?.accessToken).toBeTruthy();
    expect(result.current.session?.user?.email).toBe(email);

    await act(async () => {
      await kirak.api("auth.logout");
    });
    expect(result.current.session).toBeNull();
  });

  it("useUser fetches the real signed-in user via a real GET /auth/me", async () => {
    const kirak = createClient(baseUrl);
    const email = `react${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });

    const { result } = renderHook(() => useUser(), { wrapper: wrapperFor(kirak) });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull(); // not signed in yet

    await act(async () => {
      await kirak.api("auth.login", { email, password });
    });
    await waitFor(() => expect(result.current.user?.email).toBe(email));
    expect(result.current.error).toBeNull();
  });

  it("useMutation creates a real record the same client's useApi then sees on refetch", async () => {
    const kirak = createClient(baseUrl);
    const email = `react${Date.now()}@example.test`;
    const password = "SecureP@ss1word!";
    await kirak.api("auth.register", { email, password });
    await kirak.api("auth.login", { email, password });

    const { result: apiResult } = renderHook(() => useApi<Array<{ id: string; title: string }>>("posts.fetch", { limit: 50 }), {
      wrapper: wrapperFor(kirak),
    });
    await waitFor(() => expect(apiResult.current.loading).toBe(false));

    const { result: mutationResult } = renderHook(
      () => useMutation<{ id: string }>("posts.create"),
      { wrapper: wrapperFor(kirak) },
    );
    const title = `kirak-react integration test ${Date.now()}`;
    const created = await act(async () => {
      const [trigger] = mutationResult.current;
      const { data, error } = await trigger({ data: { title, body: "..." } });
      expect(error).toBeNull();
      return data;
    });
    expect(created?.id).toBeTruthy();

    await act(async () => {
      await apiResult.current.refetch();
    });
    expect(apiResult.current.data?.some((p) => p.id === created?.id && p.title === title)).toBe(true);
  });

  it("useApi surfaces a real 403 from a protected model, not just fake ones", async () => {
    const kirak = createClient(baseUrl);
    const { result } = renderHook(() => useApi("todos.fetch"), { wrapper: wrapperFor(kirak) });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBeNull();
    expect(result.current.error?.httpStatus).toBe(403);
  });
});
