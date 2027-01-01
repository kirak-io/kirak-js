// Deliberately no environment override here, so this runs in plain Node - no DOM at all.
// That's the point: react-test-renderer (and React Native's own renderer) need no DOM, and
// if any hook here secretly depended on a browser global (document/window/localStorage),
// this file would fail with a ReferenceError where the DOM-based tests would stay silent.
import type { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { KirakProvider, useApi, useMutation, useSession } from "../src/index.js";
import { SESSION, fakeClient } from "./helpers/fakeClient.js";
import { renderHookNative } from "./helpers/renderHookNative.js";

function waitForCondition(check: () => boolean, timeoutMs = 1000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const poll = () => {
      if (check()) {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error("waitForCondition timed out"));
        return;
      }
      setTimeout(poll, 10);
    };
    poll();
  });
}

describe("kirak-react hooks under react-test-renderer (proves React Native compatibility)", () => {
  it("useSession resolves and updates live, same as under react-dom", async () => {
    const client = fakeClient(null);
    const { result } = renderHookNative(() => useSession(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitForCondition(() => result.current.loading === false);
    expect(result.current.session).toBeNull();

    client.__signIn();
    await waitForCondition(() => result.current.session !== null);
    expect(result.current.session).toEqual(SESSION);
  });

  it("useApi fetches and settles, same as under react-dom", async () => {
    const client = fakeClient();
    (client.api as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [], error: null });
    const { result } = renderHookNative(() => useApi<{ id: number }[]>("posts.fetch"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    await waitForCondition(() => result.current.loading === false);
    expect(result.current.data).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("useMutation triggers and updates state, same as under react-dom", async () => {
    const client = fakeClient();
    const { result } = renderHookNative(() => useMutation<{ id: number }>("posts.create"), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });

    const [trigger] = result.current;
    await trigger({ data: { title: "x" } });

    await waitForCondition(() => result.current[1].loading === false);
    expect(client.api).toHaveBeenCalledWith("posts.create", { data: { title: "x" } }, {});
  });
});
