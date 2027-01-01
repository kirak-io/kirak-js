import type { HttpMethod } from "./request.js";
import type { KirakResult } from "./types.js";

/**
 * Filled by the file `kirak gen types` writes, so every client in the app knows
 * its operations without an import:
 *
 * ```ts
 * declare module "kirak" {
 *   interface Register { schema: KirakSchema }
 * }
 * ```
 */
// Filled by declaration merging
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

/** What a client needs of the `KirakSchema` in a generated file. */
export interface KirakSchemaShape {
  format: 1;
  operations: object;
  pathOperations: object;
}

/** The schema of the app's generated file, or `undefined` without one: `api()` then takes any operation. */
export type RegisteredSchema = Register extends { schema: infer S } ? S : undefined;

interface ActionMethods {
  fetch: "GET";
  search: "GET";
  count: "GET";
  exists: "GET";
  create: "POST";
  update: "PUT";
  upsert: "PUT";
  restore: "PATCH";
  delete: "DELETE";
  destroy: "DELETE";
}

/** The method api() uses when none is given: the types' side of the rule in api.ts. */
type DefaultMethod<O extends string> = O extends `${string}.${infer Action}`
  ? Action extends keyof ActionMethods
    ? ActionMethods[Action]
    : "POST"
  : "POST";

type PathOperationsNamed<Paths, O extends string> = {
  [K in keyof Paths]: Paths[K] extends infer Entry
    ? Entry extends { name: infer Name }
      ? O extends Name
        ? Entry
        : never
      : never
    : never;
}[keyof Paths];

type NameOf<Entry> = Entry extends { name: infer Name extends string } ? Name : never;

/** Every operation of the app: the names, and a pattern for each path with a parameter. */
export type OperationName<S extends KirakSchemaShape> =
  | (keyof S["operations"] & string)
  | NameOf<S["pathOperations"][keyof S["pathOperations"]]>;

/** An operation's entries, one per HTTP method. */
type Entries<S extends KirakSchemaShape, O extends string> = O extends keyof S["operations"]
  ? S["operations"][O]
  : PathOperationsNamed<S["pathOperations"], O>;

type MethodOf<Entry> = Entry extends { method: infer M extends HttpMethod } ? M : never;
type CallsOf<Entry, M> = Entry extends { method: M; calls: infer Calls } ? Calls : never;

type FirstOf<Calls> = Calls extends readonly [infer C, ...unknown[]] ? C : never;
type LastOf<Calls> = Calls extends readonly [...unknown[], infer C] ? C : never;

type DataOf<Call> = Call extends { data: infer D } ? D : never;
type QueryOf<Call> = Call extends { query: infer Q } ? Q : undefined;
type BodyOf<Call> = Call extends { body: infer B }
  ? unknown extends B
    ? Record<string, unknown>
    : B
  : undefined;

/** Whether api() sends its params as the query string. */
type ParamsAreQuery<O extends string, M> = M extends "GET" ? true : M extends "DELETE" ? (DefaultMethod<O> extends "DELETE" ? true : false) : false;

type ParamsOf<O extends string, M, Call> = ParamsAreQuery<O, M> extends true ? QueryOf<Call> : BodyOf<Call>;

/** The type every value with no required member fits: a call that takes it can be made without it. */
type Empty = Record<never, never>;
type CanOmit<T> = undefined extends T ? true : Empty extends T ? true : false;

/** The query string of a call whose params are its body. */
type QueryOption<O extends string, M, Call> = ParamsAreQuery<O, M> extends true
  ? { query?: undefined }
  : QueryOf<Call> extends infer Q
    ? CanOmit<Q> extends true
      ? { query?: Q }
      : { query: Q }
    : never;

type DefaultMethodOf<S extends KirakSchemaShape, O extends string> = Extract<MethodOf<Entries<S, O>>, DefaultMethod<O>>;
/** The methods of an operation api() does not use on its own, so a call has to name them. */
export type OtherMethodOf<S extends KirakSchemaShape, O extends string> = Exclude<MethodOf<Entries<S, O>>, DefaultMethod<O>>;

type DefaultCalls<S extends KirakSchemaShape, O extends string> = CallsOf<Entries<S, O>, DefaultMethodOf<S, O>>;

/** What follows the operation's name in a call by its default method. */
type Args<O extends string, M, Call, Extra> = [
  ParamsOf<O, M, Call>,
  { method?: M } & QueryOption<O, M, Call> & Extra,
] extends [infer Params, infer Options]
  ? Empty extends Options
    ? CanOmit<Params> extends true
      ? [params?: Params, opts?: Options]
      : [params: Params, opts?: Options]
    : [params: Params, opts: Options]
  : never;

type HasTwoCalls<S extends KirakSchemaShape, O extends string> = DefaultCalls<S, O> extends readonly [unknown, unknown] ? true : false;

/** More arguments than a call has: TypeScript skips the overload and does not name it in an error. */
type NotThisOverload = [never, never, never, never];

// Some operations have two calls, the one that needs more params first: the first that fits is the
// right one, so api(), useApi() and useMutation() have an overload for each. AnyCallArgs is the only
// one for the other operations, so a wrong call gets one error and not one per overload.

export type FirstCallArgs<S extends KirakSchemaShape, O extends string, Extra = unknown> = HasTwoCalls<S, O> extends true
  ? Args<O, DefaultMethodOf<S, O>, FirstOf<DefaultCalls<S, O>>, Extra>
  : NotThisOverload;
export type FirstCallData<S extends KirakSchemaShape, O extends string> = DataOf<FirstOf<DefaultCalls<S, O>>>;

export type LastCallArgs<S extends KirakSchemaShape, O extends string, Extra = unknown> = HasTwoCalls<S, O> extends true
  ? Args<O, DefaultMethodOf<S, O>, LastOf<DefaultCalls<S, O>>, Extra>
  : NotThisOverload;
export type LastCallData<S extends KirakSchemaShape, O extends string> = DataOf<LastOf<DefaultCalls<S, O>>>;

/** A call by a method that is not the default. */
type CallBy<S extends KirakSchemaShape, O extends string, M> = LastOf<CallsOf<Entries<S, O>, M>>;
export type MethodParams<S extends KirakSchemaShape, O extends string, M> = ParamsOf<O, M, CallBy<S, O, M>> extends infer Params
  ? CanOmit<Params> extends true
    ? Params | undefined
    : Params
  : never;
export type MethodOptions<S extends KirakSchemaShape, O extends string, M> = { method: M } & QueryOption<O, M, CallBy<S, O, M>>;
export type MethodData<S extends KirakSchemaShape, O extends string, M> = DataOf<CallBy<S, O, M>>;

/**
 * Every way to call an operation at once: the only overload of an operation with one call, and the last
 * one of the others, whose error TypeScript shows for a wrong call.
 */
export type AnyCallArgs<S extends KirakSchemaShape, O extends string, Extra = unknown> = [DefaultMethodOf<S, O>] extends [never]
  ? [params: MethodParams<S, O, OtherMethodOf<S, O>>, opts: MethodOptions<S, O, OtherMethodOf<S, O>> & Extra]
  : Args<O, DefaultMethodOf<S, O>, DefaultCalls<S, O>[number & keyof DefaultCalls<S, O>], Extra>;
export type AnyCallData<S extends KirakSchemaShape, O extends string> = [DefaultMethodOf<S, O>] extends [never]
  ? MethodData<S, O, OtherMethodOf<S, O>>
  : DataOf<DefaultCalls<S, O>[number & keyof DefaultCalls<S, O>]>;

/** The params alone, for a call whose operation and options are already given (useMutation). */
type ParamsArgs<O extends string, M, Call> = CanOmit<ParamsOf<O, M, Call>> extends true
  ? [params?: ParamsOf<O, M, Call>]
  : [params: ParamsOf<O, M, Call>];

export interface MutationTrigger<S extends KirakSchemaShape, O extends string, M> {
  (...args: ParamsArgs<O, M, FirstOf<CallsOf<Entries<S, O>, M>>>): Promise<KirakResult<DataOf<FirstOf<CallsOf<Entries<S, O>, M>>>>>;
  (...args: ParamsArgs<O, M, LastOf<CallsOf<Entries<S, O>, M>>>): Promise<KirakResult<DataOf<LastOf<CallsOf<Entries<S, O>, M>>>>>;
}
export type MutationData<S extends KirakSchemaShape, O extends string, M> = DataOf<
  CallsOf<Entries<S, O>, M>[number & keyof CallsOf<Entries<S, O>, M>]
>;
/** The options of a mutation by the default method. */
export type MutationOptions<S extends KirakSchemaShape, O extends string> = [DefaultMethodOf<S, O>] extends [never]
  ? NotThisOverload
  : { method?: DefaultMethodOf<S, O> } & QueryOption<O, DefaultMethodOf<S, O>, LastOf<DefaultCalls<S, O>>> extends infer Options
    ? Empty extends Options
      ? [options?: Options]
      : [options: Options]
    : never;
export type { DefaultMethodOf };

// ---------------------------------------------------------------------------
// Calls the schema does not check
// ---------------------------------------------------------------------------


/** The default of a data type parameter, to tell api<Post>(...) from api(...). */
export interface Inferred {
  "no data type was named": never;
}
/** The arguments of a call that names its data type, which takes any operation and params. */
export type ArgsWithData<T, Rest extends unknown[]> = 0 extends 1 & T ? Rest : [T] extends [Inferred] ? NotThisOverload : Rest;
/**
 * The arguments of an operation the schema does not have, which is allowed and untyped. For one
 * with two calls it fails on the params instead of being skipped: with more than three failed
 * overloads, TypeScript shows the error of the last one only.
 */
export type UnlistedArgs<S extends KirakSchemaShape, O extends string, Rest extends unknown[]> = O extends OperationName<S>
  ? HasTwoCalls<S, O> extends true
    ? [params: never, opts?: never]
    : NotThisOverload
  : Rest;