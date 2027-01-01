import { act, create } from "react-test-renderer";
import type { ReactElement, ReactNode } from "react";

// A renderHook() equivalent targeting react-test-renderer instead of react-dom - the
// same technique @testing-library/react's own renderHook uses internally, just with a
// different renderer underneath. This is what actually stands in for React Native here:
// React Native uses this exact reconciler core (the `react` package), just with its own
// renderer providing host components (View/Text) instead of react-dom's (div/span).
// kirak-react's hooks never render a host component themselves - only Context.Provider,
// a reconciler-level construct identical under every renderer - so exercising them via
// react-test-renderer proves the same code path React Native's renderer would take,
// without needing React Native itself, Metro, or a device/simulator.
export function renderHookNative<T>(
  callback: () => T,
  options?: { wrapper?: (props: { children: ReactNode }) => ReactElement },
) {
  const result: { current: T } = { current: undefined as unknown as T };

  function TestComponent(): null {
    result.current = callback();
    return null;
  }

  const Wrapper = options?.wrapper;
  const element = Wrapper ? <Wrapper>{<TestComponent />}</Wrapper> : <TestComponent />;

  let renderer: ReturnType<typeof create>;
  act(() => {
    renderer = create(element);
  });

  return {
    result,
    rerender: () => act(() => renderer.update(element)),
    unmount: () => act(() => renderer.unmount()),
  };
}
