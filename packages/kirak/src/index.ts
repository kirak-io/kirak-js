export { createClient } from "./client.js";
export type { KirakApi, KirakClient, TypedApi, UntypedApi } from "./client.js";
export type { KirakSchemaShape, Register, RegisteredSchema } from "./schema.js";
// What kirak-react types its hooks with. Not for apps: these change without notice.
export type {
  AnyCallArgs,
  AnyCallData,
  ArgsWithData,
  DefaultMethodOf,
  FirstCallArgs,
  FirstCallData,
  Inferred,
  LastCallArgs,
  LastCallData,
  MethodData,
  MethodOptions,
  MethodParams,
  MutationData,
  MutationOptions,
  MutationTrigger,
  OperationName,
  OtherMethodOf,
  UnlistedArgs,
} from "./schema.js";
export type { ApiOptions } from "./api.js";
export type { HttpMethod } from "./request.js";
export type { KirakSessionApi } from "./sessionApi.js";
export type {
  KirakSocialApi,
  SignInWithCodeInput,
  SignInWithIdTokenInput,
  SignInWithOAuthInput,
  SocialNonce,
  SocialSignIn,
} from "./social.js";
export { KirakError } from "./errors.js";
export type { KirakErrorCode, KirakErrorInit } from "./errors.js";
export type {
  AdoptSessionInput,
  AuthStore,
  KirakAuthEvent,
  KirakAuthOptions,
  KirakClientOptions,
  KirakPagination,
  KirakResult,
  KirakSession,
  KirakUser,
} from "./types.js";
