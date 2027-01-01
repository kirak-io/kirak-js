import { useCallback, useEffect, useState } from "react";
import type {
  AnyCallArgs,
  AnyCallData,
  ApiOptions,
  ArgsWithData,
  FirstCallArgs,
  FirstCallData,
  Inferred,
  KirakError,
  KirakSchemaShape,
  LastCallArgs,
  LastCallData,
  MethodData,
  MethodOptions,
  MethodParams,
  OperationName,
  OtherMethodOf,
  RegisteredSchema,
  UnlistedArgs,
  UntypedApi,
} from "kirak";
import { useKirak } from "./context.js";

export interface UseApiResult<T> {
  data: T | null;
  error: KirakError | null;
  loading: boolean;
  refetch: () => Promise<void>;
}

export interface UseApiHookOptions extends ApiOptions {
  /** Don't fetch - e.g. while a required param isn't available yet. */
  skip?: boolean;
}

interface Skip {
  skip?: boolean;
}

/** useApi with the operations of a generated file: the overloads of the client's `api`. */
interface TypedUseApi<S extends KirakSchemaShape> {
  <O extends OperationName<S>>(operation: O, ...args: FirstCallArgs<S, O, Skip>): UseApiResult<FirstCallData<S, O>>;
  <O extends OperationName<S>>(operation: O, ...args: LastCallArgs<S, O, Skip>): UseApiResult<LastCallData<S, O>>;
  <O extends OperationName<S>, M extends OtherMethodOf<S, O>>(
    operation: O,
    params: MethodParams<S, O, M>,
    options: MethodOptions<S, O, M> & Skip,
  ): UseApiResult<MethodData<S, O, M>>;
  <T = Inferred>(
    operation: string,
    ...args: ArgsWithData<T, [params?: Record<string, unknown>, options?: UseApiHookOptions]>
  ): UseApiResult<T>;
  <O extends string>(
    operation: O,
    ...args: UnlistedArgs<S, O, [params?: Record<string, unknown>, options?: UseApiHookOptions]>
  ): UseApiResult<unknown>;
  <O extends OperationName<S>>(operation: O, ...args: AnyCallArgs<S, O, Skip>): UseApiResult<AnyCallData<S, O>>;
}

type UntypedUseApi = <T = unknown>(
  operation: string,
  params?: Record<string, unknown>,
  options?: UseApiHookOptions,
) => UseApiResult<T>;

function useApiCall<T = unknown>(
  operation: string,
  params?: Record<string, unknown>,
  options: UseApiHookOptions = {},
): UseApiResult<T> {
  const kirak = useKirak() as { api: UntypedApi };
  const { skip, ...apiOptions } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<KirakError | null>(null);
  const [loading, setLoading] = useState(!skip);

  const paramsKey = params ? JSON.stringify(params) : "";
  const queryKey = options.query ? JSON.stringify(options.query) : "";

  const fetchData = useCallback(async (): Promise<void> => {
    setLoading(true);
    const result = await kirak.api<T>(operation, params, apiOptions);
    setData(result.data);
    setError(result.error);
    setLoading(false);
    // paramsKey (not params itself) is the real dependency - see the doc comment above.
  }, [kirak, operation, paramsKey, queryKey]);

  useEffect(() => {
    if (skip) {
      return;
    }
    // Guard against a stale response winning: under React StrictMode (dev),
    // this effect runs, cleans up, and runs again immediately, firing two
    // requests - ignore the result of whichever one this cleanup fired for.
    // fetchData()/refetch() itself has no such guard, deliberately - a
    // manually triggered refetch should always apply.
    let ignore = false;
    setLoading(true);
    void kirak.api<T>(operation, params, apiOptions).then((result) => {
      if (ignore) {
        return;
      }
      setData(result.data);
      setError(result.error);
      setLoading(false);
    });
    return () => {
      ignore = true;
    };
    // paramsKey (not params itself) is the real dependency - see the doc comment above.
  }, [kirak, operation, paramsKey, queryKey, skip]);

  return { data, error, loading, refetch: fetchData };
}

/** Auto-fetching wrapper over `kirak.api()`. Re-fetches whenever `operation`
 * or the (deep-compared, via JSON) contents of `params` or `options.query`
 * change - a fresh object literal passed as `params` on every render does not
 * cause a refetch loop. Call `refetch()` for a manual re-fetch (pull-to-refresh,
 * a "Retry" button). For a call the user triggers (a form submit, a button
 * click) rather than one that runs automatically, use `useMutation` instead. */
export const useApi = useApiCall as [RegisteredSchema] extends [KirakSchemaShape]
  ? TypedUseApi<RegisteredSchema>
  : UntypedUseApi;
