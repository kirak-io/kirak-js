// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import type { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { KirakProvider, useApi } from "../src/index.js";
import { fakeClient } from "./helpers/fakeClient.js";

describe("useApi", () => {
  it("fetches on mount and exposes data/loading/error", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [{ id: 1 }], error: null });

    const { result } = renderHook(() => useApi<{ id: number }[]>("posts.fetch", { status: "published" }), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([{ id: 1 }]);
    expect(result.current.error).toBeNull();
    expect(client.api).toHaveBeenCalledWith("posts.fetch", { status: "published" }, {});
  });

  it("does not fetch when skip is true", async () => {
    const client = fakeClient();
    renderHook(() => useApi("posts.fetch", undefined, { skip: true }), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await Promise.resolve();
    expect(client.api).not.toHaveBeenCalled();
  });

  it("refetches when params change, not on every render with the same params", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [], error: null });

    let status = "draft";
    const { result, rerender } = renderHook(() => useApi("posts.fetch", { status }), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(client.api).toHaveBeenCalledTimes(1);

    // same content, new object literal - should NOT refetch
    rerender();
    await Promise.resolve();
    expect(client.api).toHaveBeenCalledTimes(1);

    // actually different content - should refetch
    status = "published";
    rerender();
    await waitFor(() => expect(client.api).toHaveBeenCalledTimes(2));
  });

  it("refetches when options.query changes, not on every render with the same query", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [], error: null });

    let path = "/issues";
    const { result, rerender } = renderHook(
      () => useApi("integrations.github.proxy", undefined, { method: "GET", query: { path } }),
      { wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider> },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender();
    await Promise.resolve();
    expect(client.api).toHaveBeenCalledTimes(1);

    path = "/pulls";
    rerender();
    await waitFor(() => expect(client.api).toHaveBeenCalledTimes(2));
    expect(client.api).toHaveBeenLastCalledWith("integrations.github.proxy", undefined, {
      method: "GET",
      query: { path: "/pulls" },
    });
  });
  it("refetch() re-runs the request manually", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useApi("posts.fetch"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.refetch();
    });
    expect(client.api).toHaveBeenCalledTimes(2);
  });

  it("surfaces a real API error instead of swallowing it", async () => {
    const client = fakeClient();
    const apiError = { name: "KirakError", message: "forbidden", code: "PERMISSION_DENIED", httpStatus: 403, operation: "todos.fetch" };
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: null, error: apiError });

    const { result } = renderHook(() => useApi("todos.fetch"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBeNull();
    expect(result.current.error).toEqual(apiError);
  });

  it("clears a previous error once a refetch succeeds", async () => {
    const client = fakeClient();
    const apiError = { name: "KirakError", message: "forbidden", code: "PERMISSION_DENIED", httpStatus: 403, operation: "posts.fetch" };
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: null, error: apiError });
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: [{ id: 1 }], error: null });

    const { result } = renderHook(() => useApi("posts.fetch"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    await waitFor(() => expect(result.current.error).toEqual(apiError));

    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual([{ id: 1 }]);
  });

  it("settles on the correct data under React StrictMode's double-invoked effects", async () => {
    // React's own docs (react.dev/learn/synchronizing-with-effects) confirm an
    // Effect with no cancellation genuinely fires twice under StrictMode - "you
    // will see two fetches in the Network tab... there is nothing wrong with
    // that" - and that the ignore-flag pattern (which useApi's effect uses) is
    // the documented, sufficient fix. It prevents a stale result from winning;
    // it does not and should not prevent the second call itself. So this test
    // asserts the thing that actually matters - the hook settles on the right
    // data - not a call count of 1, which StrictMode does not promise anyone.
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [{ id: 1 }], error: null });

    const { result } = renderHook(() => useApi<{ id: number }[]>("posts.fetch"), {
      wrapper: ({ children }) => (
        <StrictMode>
          <KirakProvider client={client}>{children}</KirakProvider>
        </StrictMode>
      ),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([{ id: 1 }]);
    expect(result.current.error).toBeNull();
  });
});
