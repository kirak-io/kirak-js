// @vitest-environment happy-dom
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KirakProvider, useKirak } from "../src/index.js";
import { fakeClient } from "./helpers/fakeClient.js";

describe("KirakProvider / useKirak", () => {
  it("hands the provided client to useKirak()", () => {
    const client = fakeClient();
    const { result } = renderHook(() => useKirak(), {
      wrapper: ({ children }) => <KirakProvider client={client}>{children}</KirakProvider>,
    });
    expect(result.current).toBe(client);
  });

  it("throws when called outside a provider", () => {
    expect(() => renderHook(() => useKirak())).toThrow(/outside a <KirakProvider>/);
  });
});
