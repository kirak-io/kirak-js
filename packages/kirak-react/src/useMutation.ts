import { useCallback, useState } from "react";
import type {
  ApiOptions,
  ArgsWithData,
  DefaultMethodOf,
  Inferred,
  KirakError,
  KirakResult,
  KirakSchemaShape,
  MethodOptions,
  MutationData,
  MutationOptions,
  MutationTrigger,
  OperationName,
  OtherMethodOf,
  RegisteredSchema,
  UnlistedArgs,
  UntypedApi,
} from "kirak";
import { useKirak } from "./context.js";

export interface UseMutationState<T> {
  data: T | null;
  error: KirakError | null;
  loading: boolean;
}

export type UseMutationTrigger<T> = (params?: Record<string, unknown>) => Promise<KirakResult<T>>;

/** useMutation with the operations of a generated file. */
interface TypedUseMutation<S extends KirakSchemaShape> {
  <O extends OperationName<S>>(operation: O, ...options: MutationOptions<S, O>): readonly [
    MutationTrigger<S, O, DefaultMethodOf<S, O>>,
    UseMutationState<MutationData<S, O, DefaultMethodOf<S, O>>>,
  ];
  <O extends OperationName<S>, M extends OtherMethodOf<S, O>>(operation: O, options: MethodOptions<S, O, M>): readonly [
    MutationTrigger<S, O, M>,
    UseMutationState<MutationData<S, O, M>>,
  ];
  <T = Inferred>(operation: string, ...options: ArgsWithData<T, [options?: ApiOptions]>): readonly [
    UseMutationTrigger<T>,
    UseMutationState<T>,
  ];
  <O extends string>(operation: O, ...options: UnlistedArgs<S, O, [options?: ApiOptions]>): readonly [
    UseMutationTrigger<unknown>,
    UseMutationState<unknown>,
  ];
}

type UntypedUseMutation = <T = unknown>(
  operation: string,
  options?: ApiOptions,
) => readonly [UseMutationTrigger<T>, UseMutationState<T>];

function useMutationCall<T = unknown>(
  operation: string,
  options: ApiOptions = {},
): readonly [UseMutationTrigger<T>, UseMutationState<T>] {
  const kirak = useKirak() as { api: UntypedApi };
  const [state, setState] = useState<UseMutationState<T>>({
    data: null,
    error: null,
    loading: false,
  });

  const trigger = useCallback<UseMutationTrigger<T>>(
    async (params) => {
      setState({ data: null, error: null, loading: true });
      const result = await kirak.api<T>(operation, params, options);
      setState({ data: result.data, error: result.error, loading: false });
      return result;
    },
    // options is intentionally shallow - pass a stable reference if it varies.
    [kirak, operation, options],
  );

  return [trigger, state] as const;
}

/** A `kirak.api()` call you trigger yourself - a form submit, a button click -
 * rather than one that runs automatically on mount (`useApi` is for that).
 *
 * ```ts
 * const [createPost, { loading, error }] = useMutation<{ id: number }>("posts.create");
 * await createPost({ data: { title, body } });
 * ```
 */
export const useMutation = useMutationCall as [RegisteredSchema] extends [KirakSchemaShape]
  ? TypedUseMutation<RegisteredSchema>
  : UntypedUseMutation;
