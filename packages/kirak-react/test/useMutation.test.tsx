// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import type { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { KirakProvider, useMutation } from "../src/index.js";
import { fakeClient } from "./helpers/fakeClient.js";

describe("useMutation", () => {
  it("does not call the API until trigger() is invoked", () => {
    const client = fakeClient();
    const { result } = renderHook(() => useMutation("posts.create"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    const [, state] = result.current;
    expect(state.loading).toBe(false);
    expect(client.api).not.toHaveBeenCalled();
  });

  it("trigger() calls api() with the given params and updates state", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { id: 42 }, error: null });

    const { result } = renderHook(() => useMutation<{ id: number }>("posts.create"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    let returned;
    await act(async () => {
      const [trigger] = result.current;
      returned = await trigger({ data: { title: "Hello" } });
    });

    expect(client.api).toHaveBeenCalledWith("posts.create", { data: { title: "Hello" } }, {});
    expect(returned).toEqual({ data: { id: 42 }, error: null });
    const [, state] = result.current;
    expect(state.data).toEqual({ id: 42 });
    expect(state.error).toBeNull();
    expect(state.loading).toBe(false);
  });

  it("surfaces a real API error instead of throwing", async () => {
    const client = fakeClient();
    const apiError = { name: "KirakError", message: "forbidden", code: "PERMISSION_DENIED", httpStatus: 403, operation: "posts.create" };
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: null, error: apiError });

    const { result } = renderHook(() => useMutation("posts.create"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    let returned;
    await act(async () => {
      const [trigger] = result.current;
      returned = await trigger({ data: {} });
    });

    expect(returned).toEqual({ data: null, error: apiError });
    const [, state] = result.current;
    expect(state.data).toBeNull();
    expect(state.error).toEqual(apiError);
    expect(state.loading).toBe(false);
  });

  it("sets loading true while the call is in flight", async () => {
    const client = fakeClient();
    let resolveApi: (value: { data: unknown; error: null }) => void;
    (client.api as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise((resolve) => {
        resolveApi = resolve;
      }),
    );

    const { result } = renderHook(() => useMutation("posts.create"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    let triggerPromise!: Promise<unknown>;
    act(() => {
      const [trigger] = result.current;
      triggerPromise = trigger({ data: {} });
    });
    expect(result.current[1].loading).toBe(true);

    await act(async () => {
      resolveApi({ data: { id: 1 }, error: null });
      await triggerPromise;
    });
    expect(result.current[1].loading).toBe(false);
  });
});
