// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { KirakProvider, useSession } from "../src/index.js";
import { SESSION, fakeClient } from "./helpers/fakeClient.js";

describe("useSession", () => {
  it("starts loading, then resolves to the current session", async () => {
    const client = fakeClient(SESSION);
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toEqual(SESSION);
  });

  it("resolves to null when signed out", async () => {
    const client = fakeClient(null);
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();
  });

  it("updates live when the client fires onAuthStateChange", async () => {
    const client = fakeClient(null);
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();

    act(() => {
      client.__signIn();
    });
    expect(result.current.session).toEqual(SESSION);

    act(() => {
      client.__signOut();
    });
    expect(result.current.session).toBeNull();
  });

  it("unsubscribes from onAuthStateChange on unmount", async () => {
    const client = fakeClient(null);
    const { result, unmount } = renderHook(() => useSession(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(client.__listenerCount()).toBe(1);

    unmount();
    expect(client.__listenerCount()).toBe(0);
  });

  it("still resolves to the right session under React StrictMode's double-invoked effects", async () => {
    const client = fakeClient(SESSION);
    const { result, unmount } = renderHook(() => useSession(), {
      wrapper: ({ children }) => (
        <StrictMode>
          <KirakProvider client={client}>{children}</KirakProvider>
        </StrictMode>
      ),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toEqual(SESSION);
    // getSession() itself is cheap/local (not a network call) so StrictMode's
    // double-invoke calling it twice is fine - what matters is exactly one
    // live listener remains, not two stacked ones.
    expect(client.__listenerCount()).toBe(1);

    unmount();
    expect(client.__listenerCount()).toBe(0);
  });
});
