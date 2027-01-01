// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import type { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { KirakProvider, useUser } from "../src/index.js";
import { SESSION, fakeClient } from "./helpers/fakeClient.js";

describe("useUser", () => {
  it("fetches the user when a session exists", async () => {
    const client = fakeClient(SESSION);
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual(SESSION.user);
    expect(result.current.error).toBeNull();
    expect(client.api).toHaveBeenCalledTimes(1);
  });

  it("strips a `token` field echoed by auth.me from the returned user", async () => {
    const client = fakeClient(SESSION);
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { ...SESSION.user, token: "secret-at" },
      error: null,
    });
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual(SESSION.user);
    expect(result.current.user).not.toHaveProperty("token");
  });

  it("never calls auth.me when signed out", async () => {
    const client = fakeClient(null);
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(client.api).not.toHaveBeenCalled();
  });

  it("refetches when the session changes (e.g. after sign in)", async () => {
    const client = fakeClient(null);
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();

    await act(async () => {
      client.__signIn();
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.user).toEqual(SESSION.user));
  });

  it("refetch() re-runs the request manually", async () => {
    const client = fakeClient(SESSION);
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.refetch();
    });
    expect(client.api).toHaveBeenCalledTimes(2);
  });

  it("surfaces a real auth.me error instead of swallowing it", async () => {
    const client = fakeClient(SESSION);
    const apiError = { name: "KirakError", message: "expired", code: "TOKEN_EXPIRED", httpStatus: 401, operation: "auth.me" };
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: null, error: apiError });

    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.error).toEqual(apiError);
  });

  it("settles on the correct user under React StrictMode's double-invoked effects", async () => {
    // Note on the call count: React's own docs confirm an Effect with no
    // cancellation genuinely fires twice under StrictMode by design - the
    // ignore-flag pattern (used here, same as useApi) prevents a stale result
    // from winning, not the second call from happening. This hook happens to
    // see exactly one real auth.me call for a different, incidental reason:
    // both of StrictMode's doubled invocations land while useSession()'s own
    // initial check is still resolving, so both hit the early "wait for
    // useSession to finish loading" return before ever reaching auth.me -
    // the one real call happens later, off a genuine re-render once the
    // session settles. That's specific to this hook's gating, not a general
    // guarantee, so the call-count assertion below is real but incidental -
    // the thing that actually matters, and would matter even without the
    // early return, is that the final state is correct.
    const client = fakeClient(SESSION);
    const { result } = renderHook(() => useUser(), {
      wrapper: ({ children }) => (
        <StrictMode>
          <KirakProvider client={client}>{children}</KirakProvider>
        </StrictMode>
      ),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual(SESSION.user);
    expect(result.current.error).toBeNull();
    expect(client.api).toHaveBeenCalledTimes(1);
  });
});
