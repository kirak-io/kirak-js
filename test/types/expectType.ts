export type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** expectType<Expected>()(value, true) compiles only when value has exactly that type. */
export declare function expectType<Expected>(): <Actual>(value: Actual, same: Same<Expected, Actual>) => void;

/** The data of a successful api() call. */
export declare function dataOf<R extends { data: unknown }>(call: Promise<R>): Promise<Exclude<R["data"], null>>;