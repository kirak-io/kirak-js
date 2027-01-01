<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kirak-io/kirak-js/main/assets/logo-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/kirak-io/kirak-js/main/assets/logo-light.png">
  <img alt="Kirak" src="https://raw.githubusercontent.com/kirak-io/kirak-js/main/assets/logo-light.png" height="40">
</picture>

# kirak

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](../../LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/node-%3E%3D18-339933.svg)](#supported-platforms)

Part of the [kirak-js](https://github.com/kirak-io/kirak-js) monorepo. Using React or React
Native? See [`kirak-react`](https://github.com/kirak-io/kirak-js/tree/main/packages/kirak-react)
for hooks built on top of this package.

The JavaScript and TypeScript client for a deployed
[Kirak](https://github.com/kirak-io/kirak) backend (the Python package) -
session-aware auth plus a generic `api()` call that reaches every endpoint.
**Framework-agnostic**: any JS framework (Vue, Svelte, Angular, Next, plain JS), React
Native, and Node backends all use the same package, one `import`, no framework-specific
build.

```ts
import { createClient } from "kirak";

const kirak = createClient("https://my-app.kirak.io");

await kirak.api("auth.login", { email: "alice@example.com", password: "s3cr3t!" });

const { data, error } = await kirak.api("posts.fetch", { status: "published" });
```

**Current surface (v0.4):** session-aware authentication (`.session`, auth operations via `api("auth.*")`), social sign-in (`.social`) and a generic
`.api(operation, params)` call that reaches every endpoint a Kirak app exposes. There is no
typed query builder yet - see [What's not built yet](#whats-not-built-yet-and-how-to-reach-it-anyway).

## Contents

- [What you can do with it](#what-you-can-do-with-it)
- [Supported platforms](#supported-platforms)
- [Install](#install)
- [Set up an app](#set-up-an-app)
- [Authentication](#authentication)
  - [Sign up](#sign-up)
  - [Sign in](#sign-in)
  - [Handle MFA](#handle-mfa)
  - [Sign out](#sign-out)
  - [Get the current session](#get-the-current-session)
  - [Get the current user](#get-the-current-user)
  - [Listen for auth changes](#listen-for-auth-changes)
  - [OTP and other providers](#signing-in-with-otp-and-other-providers)
  - [Social sign-in](#social-sign-in)
  - [Servers](#servers)
  - [Session lifecycle](#session-lifecycle)
  - [Session persistence](#session-persistence)
- [`createClient(baseUrl, options?)`](#createclientbaseurl-options)
- [Making requests: `api()`](#making-requests-api)
  - [Reading data](#reading-data)
  - [Writing data](#writing-data)
  - [GraphQL](#graphql)
  - [Anything else](#anything-else)
- [Handling results](#handling-results)
- [TypeScript](#typescript)
- [What's not built yet](#whats-not-built-yet-and-how-to-reach-it-anyway)
- [Compatibility](#compatibility)
- [License](#license)

## What you can do with it

- Sign users up and in, and keep them signed in across reloads/restarts, with no manual token
  handling.
- Sign users in with Google, Apple, GitHub or any other social provider - from a web page,
  a mobile app's provider SDK, or the system browser.
- Read and write any model in your app's schema - fetch, search, count, exists, create,
  update, delete/destroy, restore - through one call.
- Run GraphQL queries against the same backend.
- Reach anything else the backend exposes, including something added after this SDK version
  shipped, with no update required.
- Get back typed `{ data, error }` results instead of a raw response to parse yourself.
- Point at any Kirak backend - self-hosted or Kirak Studio-deployed - by changing the URL.

## Supported platforms

Plain TypeScript over the standard `fetch` API - runs anywhere `fetch` does:

| Platform | Works | Notes |
|---|---|---|
| Any browser frontend | Yes | React, Vue, Angular, Svelte, plain JS - framework-agnostic |
| Meta-frameworks (SSR) | Yes | Next.js, Nuxt, SvelteKit, Remix, Astro - server and client code paths |
| React Native / Expo | Yes | Pass a custom `auth.storage` (e.g. `AsyncStorage`) for session persistence |
| Node.js 18+ | Yes | Scripts, backend services, serverless/edge functions |
| Deno, Bun | Expected to work | Standard `fetch` + ES modules, not yet in the test matrix |

`18+` is the Node floor because that's when `fetch` shipped in Node itself - older runtimes
need a `fetch` polyfill passed via the `fetch` option below.

Using this package directly works everywhere in the table above, React and React Native
included. If you're in React or React Native specifically, `kirak-react` adds hooks
(`useSession`, `useUser`, `useApi`, `useMutation`) on top of it - see
[`kirak-react`](https://github.com/kirak-io/kirak-js/tree/main/packages/kirak-react).

## Install

```
npm install kirak
```

## Set up an app

In the folder of a Vite, Next.js or Expo app:

```bash
npx kirak@latest setup                          # finds the Kirak project next to the app
npx kirak@latest setup ../api                   # or name its folder
npx kirak@latest setup https://my-app.kirak.io  # or the URL of a running app
```

| It writes | What |
|---|---|
| `src/kirak.gen.d.ts` | The [types](#typescript) of every model and operation |
| `src/lib/kirak.ts` | The shared client: `import { kirak } from "./lib/kirak"` |
| `.env.local` | The API's URL: `VITE_KIRAK_URL`, `NEXT_PUBLIC_KIRAK_URL` or `EXPO_PUBLIC_KIRAK_URL` |
| `package.json` | A `kirak:types` script, which writes the types again after the backend changed |
| `AGENTS.md` | A short section for AI coding agents |

Without a `src` folder, the files go in the app's root. It changes nothing you wrote: a client, a
variable, a script or a section that is there stays, so running it again is safe. It then lists what
is left to do, such as installing the packages.

- Keep the `@latest`: `kirak` is also the command of the Python package, and plain `npx kirak` can run
  that one. Do not install this package globally, for the same reason.
- For a local project it needs Kirak for Python, in the project's `.venv` or on your PATH.
- An app that hides its API (`openapi.public: false`) needs an API key: set `KIRAK_API_KEY` in your
  shell. It is sent to the app and never written to a file.
- Set the variable where you host the frontend too: `.env.local` stays on your computer.
- On a phone, `127.0.0.1` is the phone. Put your computer's network address in `.env.local`, and start
  the backend with `kirak run --host 0.0.0.0`.
- Any other framework: `npx kirak@latest types <folder or URL> --out <file>` writes the types alone.

## Authentication

Requests are authenticated with a **JWT access token**, not an API key. Once
`kirak.api("auth.login", ...)` succeeds, every `kirak.api(...)` call automatically sends
`Authorization: Bearer <accessToken>` - nothing to attach yourself, and the token refreshes
itself as it nears expiry (see [Session lifecycle](#session-lifecycle) below). This is the
credential a normal signed-in end user, in a browser or mobile app, uses for every call.

`serverKey` (a `kirak_...` API key - see the option below) is a **separate, optional**
credential for trusted server-side code that isn't acting as any particular signed-in user -
a cron job, a backend service calling its own Kirak app. Most apps using this SDK never set
it. Never ship it in a browser bundle.

| Credential | Header | Who | Set by |
|---|---|---|---|
| JWT access token | `Authorization: Bearer <token>` | any signed-in user - the default | automatically, after login |
| API key | `Authorization: Bearer kirak_...` | trusted server-side code only | `createClient(url, { serverKey })` |

Both travel in the same header (Kirak tells a key from a token by the `kirak_` prefix), so a
request carries one of them: the signed-in session's access token when there is one, else the
`serverKey`.

### Sign up

```ts
const { data, error } = await kirak.api<{ user: { email: string } }>("auth.register", {
  email: "alice@example.com",
  password: "s3cr3t!",
  first_name: "Alice", // optional
});
```

Does **not** log the user in - Kirak issues no tokens on register. Follow with `auth.login`.

### Sign in

```ts
const { data, error } = await kirak.api<{ accessToken: string; refreshToken: string; expiresIn: number; user: { email: string } }>(
  "auth.login",
  { email: "alice@example.com", password: "s3cr3t!" },
);
// The session is adopted automatically. Read it back with kirak.session.get():
// { accessToken, refreshToken, expiresIn, expiresAt, user } - user is the wire (snake_case) object, or null
```

### Handle MFA

If the account has MFA enabled, a first call without `mfa_code` returns an `MFA_REQUIRED`
error - retry with the code:

```ts
let { data, error } = await kirak.api("auth.login", { email, password });
if (error?.code === "MFA_REQUIRED") {
  ({ data, error } = await kirak.api("auth.login", { email, password, mfa_code: "123456" }));
}
```

### Sign out

```ts
await kirak.api("auth.logout"); // clears the local session even if the network call fails
```

Note: if the network call fails, the refresh token stays valid server-side until it expires.

### Get the current session

```ts
const session = await kirak.session.get();
// async - resolves once a persisted session (if any) has finished loading; null if signed out
```

### Get the current user

```ts
const { data: user, error } = await kirak.api<{ email: string }>("auth.me", undefined, { method: "GET" }); // re-fetches from the server
```

`api("auth.me")` returns the server object verbatim, including a `token` field that echoes the
caller's access token. The SDK strips `token` from the session user and from `useUser()`, so
avoid logging or persisting the raw `auth.me` result.

### Listen for auth changes

```ts
const unsubscribe = kirak.session.onChange((event, session) => {
  // event: "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED"
  if (event === "SIGNED_OUT") redirectToLogin();
});
```

### Signing in with OTP and other providers

Any successful `/auth/*` response that carries `accessToken` + `refreshToken` is adopted into
the session automatically - not just password login.

```ts
// One-time code (SMS to the phone number): request it, then verify it. The session is adopted on verify.
await kirak.api("auth.request-otp", { phone_number: "+14155552671" });
await kirak.api("auth.verify-otp", { phone_number: "+14155552671", otp: "123456" });

// Anything else (your own server, a deep-link callback): adopt tokens yourself
await kirak.session.adoptSession({ accessToken, refreshToken, expiresIn, user });
```

`expiresIn` and `user` are optional in `adoptSession`; when omitted the SDK reads the expiry
from the token and looks the user up. Deep links that carry tokens to your app should use
verified app links (Android App Links, iOS Universal Links), not custom URL schemes any app can claim.

### Social sign-in

Sign users in with Google, Apple, GitHub, Microsoft or any other provider your Kirak app has
enabled. Every method below signs the user in on success - the session is saved and used for
every later `kirak.api(...)` call, exactly like after `auth.login`.

**Pick your path:**

| Your situation | Use | Server setup (kirak.json) |
|---|---|---|
| Google or Apple, signed in with their own app SDK | [`signInWithIdToken`](#sign-in-with-an-id-token-google-apple) | the provider's `client_id` |
| A provider whose app SDK returns a **code** (TikTok, Amazon, ...) | [`signInWithCode`](#sign-in-with-a-code-from-a-provider-sdk) | `client_id` + secret |
| Any other provider (GitHub, Microsoft, LinkedIn, ...), or no provider SDK | [`signInWithOAuth`](#sign-in-through-the-browser-any-provider) | your app's return URL in `auth.redirect_urls` |
| Facebook app SDK | `kirak.api("auth.facebook.mobile", { access_token })` | `client_id` + secret |

The server decides who the user is only from what the provider issued. Sending an `email` or
user id yourself has no effect.

#### Sign in with an ID token (Google, Apple)

Google's and Apple's app SDKs return an **ID token** - a signed proof of who signed in. Kirak
checks it was made for your app.

1. Make a nonce. It ties the token to this one sign-in, so a token that leaks cannot be used
   again.
2. Give `nonce.hashed` to the provider's SDK and sign the user in there.
3. Send the ID token and `nonce.raw` to Kirak.

```ts
const nonce = await kirak.social.createNonce();

// Step 2: the provider's own SDK, given nonce.hashed, returns an idToken.

const { data, error } = await kirak.social.signInWithIdToken({
  provider: "google-oauth2", // or "apple-id"
  idToken,
  nonce: nonce.raw,
});
```

Apple sends the user's name only on the very first sign-in: pass it along as `firstName` and
`lastName` then.

#### Sign in with a code from a provider SDK

Some providers' app SDKs return an **authorization code** instead of a token. Kirak exchanges
it with the provider using your app's secret.

```ts
await kirak.social.signInWithCode({
  provider: "tiktok",
  code,
  codeVerifier, // only if the provider's SDK gave you one
  redirectUri,  // only if the provider's SDK used one
});
```

#### Sign in through the browser (any provider)

This works with every provider. The SDK opens the provider's sign-in page, the user signs in,
and the browser returns to your app with a one-time code that the SDK exchanges for the
session. The SDK also creates and checks a secret for this one sign-in (PKCE), so no other app
can use the code.

**Server setup:** add the URL the sign-in should return to in kirak.json, exactly as you will
pass it:

```json
"auth": { "redirect_urls": ["com.example.app://auth", "https://app.example.com/auth/callback"] }
```

**React Native / Expo:** pass a function that opens the browser and returns the URL it came
back to.

```ts
import * as WebBrowser from "expo-web-browser";

const { data, error } = await kirak.social.signInWithOAuth({
  provider: "github",
  redirectTo: "com.example.app://auth",
  openAuthSession: async (url, redirectTo) => {
    const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
    if (result.type !== "success") throw new Error("cancelled");
    return result.url;
  },
});
```

**Web:** leave out `openAuthSession`. The page goes to the provider; on the page it returns
to, call `completeOAuth()`.

```ts
// On your sign-in button:
await kirak.social.signInWithOAuth({ provider: "github", redirectTo: "https://app.example.com/auth/callback" });

// On https://app.example.com/auth/callback:
const { data, error } = await kirak.social.completeOAuth();
```

#### Good to know

- **Errors:** every method returns `{ data, error }`. If the user closes the sign-in page,
  `error.code` is `SOCIAL_AUTH_CANCELLED`.
- **React Native:** `createNonce()` and `signInWithOAuth()` need WebCrypto. Install a WebCrypto
  polyfill (for example `react-native-quick-crypto`); without one, `error.code` is
  `CRYPTO_UNAVAILABLE`.
- **More detail** (all providers, the nonce setting, `audience` for app-specific client ids):
  Kirak's [social sign-in guide](https://github.com/kirak-io/kirak/blob/main/docs/authentication/social-auth.md).

### Servers

Clients created with `serverKey` do not adopt sessions by default (`auth.autoAdopt` defaults
to `false` there). On a server, use one client per request so one user's tokens never leak
into another's; set `auth.autoAdopt: true` only if you want the shared-session behavior.

With `autoAdopt: false` (or any `serverKey` client), `api("auth.logout")` does not fill the
refresh token or clear the local session, so pass `{ token: refreshToken }` explicitly and call
`session.clear()` yourself.

### Session lifecycle

Once signed in, every subsequent `kirak.api(...)` call automatically carries the session's
access token - you never attach it yourself. The SDK also handles the token going stale:

- **Refresh-on-401**: any request that comes back 401 (other than a call to `/auth/*` itself)
  triggers one refresh and one retry, transparently.
- **Single-flight**: if several requests 401 around the same time, they share exactly one
  refresh call instead of each racing their own.
- **Rotation**: Kirak issues a new refresh token on every refresh and invalidates the
  old one - the SDK always stores the newest one.
- **Proactive refresh** (`auth.autoRefresh: true`): refreshes ~60 seconds before the access
  token's known expiry, so a long-lived tab never has to rely on hitting a 401 first.

If a refresh ever fails (the refresh token itself is expired or revoked), the session is
cleared and a `"SIGNED_OUT"` event fires - handle that in
[`session.onChange`](#listen-for-auth-changes) to redirect to a sign-in screen.

### Session persistence

By default, the session is written to `localStorage` if it's available (browsers), or kept
in memory otherwise (Node, SSR, a worker - it simply won't survive a process restart there).
Pass your own store for anything else (React Native's `AsyncStorage`, a server-side session
table):

```ts
createClient(baseUrl, {
  auth: {
    storage: {
      getItem: (key) => AsyncStorage.getItem(key),
      setItem: (key, value) => AsyncStorage.setItem(key, value),
      removeItem: (key) => AsyncStorage.removeItem(key),
    },
  },
});
```

`getItem`/`setItem`/`removeItem` may return a value directly or a `Promise` - both work. Set
`auth.persistSession: false` to keep the session in memory only (it disappears on reload).

## `createClient(baseUrl, options?)`

```ts
const kirak = createClient(baseUrl, {
  prefix: "/api",                 // if your app's CRUD/graphql routes are mounted under a path prefix
  headers: { "X-Client": "web" }, // extra headers sent with every request
  fetch: customFetch,             // override the fetch implementation (defaults to global fetch)
  serverKey: process.env.KIRAK_SERVER_KEY, // kirak_... - server-to-server only, NEVER ship in a browser bundle
  auth: {
    storage: myAuthStore,   // where the session is persisted - see Session persistence above
    persistSession: true,   // default true
    autoRefresh: false,     // default false - see Session lifecycle
    autoAdopt: true,        // default true; false when serverKey is set - see Servers above
  },
});
```

| Option | Default | Notes |
|---|---|---|
| `prefix` | `""` | Only affects model CRUD (`/{model}/{action}`) and `graphql` - `auth`/`storage`/other modules are never affected, matching how Kirak mounts them |
| `headers` | `{}` | Merged into every request |
| `fetch` | global `fetch` | Inject a polyfill or a wrapped fetch (logging, retries, a proxy) |
| `serverKey` | - | Sent as `Authorization: Bearer` when no session is signed in (a session's access token wins). Server-side use only |
| `publishableKey` | - | Reserved for a future anonymous/browser-safe credential mode - accepted, not yet used |
| `auth.storage` | `localStorage` if present, else in-memory | See [Session persistence](#session-persistence) |
| `auth.persistSession` | `true` | Set `false` to keep the session in memory only |
| `auth.autoRefresh` | `false` | Proactively refresh ~60s before the access token expires |
| `auth.flow` | `"header"` | `"cookie"` is reserved and not implemented yet; the SDK always uses the Authorization header |

`baseUrl` and `prefix` are read back off the returned client (`kirak.baseUrl`, `kirak.prefix`),
both with any trailing slash trimmed.

## Making requests: `api()`

```ts
api<T = unknown>(operation: string, params?: Record<string, unknown>, opts?: { method?: HttpMethod; query?: Record<string, unknown> }): Promise<{ data: T | null; error: KirakError | null; pagination?: KirakPagination }>
```

`operation` is the URL path with `/` written as `.`:

| Operation | Request |
|---|---|
| `"posts.fetch"` | `GET /posts/fetch` |
| `"posts.create"` | `POST /posts/create` |
| `"auth.login"` | `POST /auth/login` |
| `"graphql"` | `POST /graphql` |
| `"storage.upload.image"` | `POST /storage/upload/image` |

For the standard model CRUD verbs, the HTTP method is inferred automatically from Kirak's
own fixed table - you never pass `method` for these:

| Action | Method |
|---|---|
| `fetch`, `search`, `count`, `exists` | `GET` |
| `create` | `POST` |
| `update`, `upsert` | `PUT` |
| `restore` | `PATCH` |
| `delete`, `destroy` | `DELETE` |

Anything else (auth internals, storage, other modules) defaults to `POST` unless you pass
`opts.method` - most of those endpoints are POST anyway, but check
[`http-api.md`](https://github.com/kirak-io/kirak/blob/main/docs/reference/http-api.md)
for the exceptions (e.g. `GET /auth/me`, `GET /storage/url`).

`params` is sent as a query string for `GET`, `delete` and `destroy`, a JSON body otherwise.
**`api()` does not reshape `params`** - what you pass is the wire body/query verbatim, so it
must already match the shape Kirak expects.

A `delete` or `destroy` filter that is `null`, `undefined`, an object, or a list item containing
a comma rejects the promise with a `VALIDATION_ERROR`: sending the call without it could delete
other records.

### Reading data

```ts
// GET /posts/fetch?status=published&limit=20
await kirak.api("posts.fetch", { status: "published", limit: 20 });

// filter operators are query keys, same as the raw HTTP API
await kirak.api("posts.fetch", { created_at__gte: "2026-01-01", "author_id__in": "1,2,3" });

// GET /posts/search?search=hello
await kirak.api("posts.search", { search: "hello" });

// GET /posts/count / GET /posts/exists
const { data: total } = await kirak.api<{ count: number }>("posts.count", { status: "draft" });
const { data: exists } = await kirak.api<{ exists: boolean }>("posts.exists", { id: 42 });
```

### Writing data

```ts
// POST /posts/create - body shape is create's own contract: { data: {...} }
await kirak.api("posts.create", { data: { title: "Hello", body: "..." } });

// PUT /posts/update - { data: {...}, where: {...} }
await kirak.api("posts.update", { data: { status: "published" }, where: { id: 42 } });

// PUT /posts/upsert - where is the row's key: the id, or a unique field
await kirak.api("posts.upsert", { where: { slug: "hello" }, data: { title: "Hello" } });

// Filters go in the query string. DELETE /posts/delete is for a model with soft delete,
// DELETE /logs/destroy (permanent) for a model without it
await kirak.api("posts.delete", { id: 42 });
await kirak.api("logs.destroy", { id__in: [42, 43] });

// PATCH /posts/restore
await kirak.api("posts.restore", { where: { id: 42 } });
```

### GraphQL

```ts
const { data, error } = await kirak.api("graphql", {
  query: "query { posts { id title } }",
});
```

### Anything else

Any endpoint the SDK doesn't have a typed method for yet - MFA setup, API-key
management, storage - is still reachable the same way:

```ts
// GET /storage/url is a GET, not the POST default, so pass opts.method
await kirak.api("storage.url", { path: "avatars/1.png" }, { method: "GET" });

await kirak.api("auth.setup-mfa", {});
await kirak.api("auth.token.exchange", { code, code_verifier, redirect_to });
```

Some endpoints read a query string on a `POST`, `PUT`, `PATCH` or `DELETE`. Send it as `opts.query`,
beside the body or without one:

```ts
// PUT /notifications/inbox/read-all?user_id=...
await kirak.api("notifications.inbox.read-all", undefined, { method: "PUT", query: { user_id } });
```

## Handling results

Every call resolves to `{ data, error, pagination? }` - **never throws for an HTTP or
network failure**, so you destructure rather than `try`/`catch`:

```ts
const { data, error } = await kirak.api("posts.fetch");
if (error) {
  // error is a KirakError: { code, message, httpStatus, operation, details?, retryAfter? }
  if (error.code === "PERMISSION_DENIED") { /* ... */ }
  return;
}
// data is populated
```

`code` is Kirak's own machine error code (`PERMISSION_DENIED`, `NOT_FOUND`,
`VALIDATION_ERROR`, `TOKEN_EXPIRED`, ...) verbatim, plus two SDK-only network codes:
`NETWORK_ERROR` (the response body wasn't valid JSON) and `CORS_OR_UNREACHABLE` (the request
never reached the server at all - offline, CORS, DNS). There's no request-timeout handling
yet, so no `TIMEOUT` code - a hung request currently waits on the runtime's own default.

The one thing that **does** reject the promise rather than returning `{ error }` is a usage
bug in the call itself - a malformed operation string (`""`, a leading/trailing `.`, `..`) or an
unsafe `delete`/`destroy` filter.
That's a programmer error, not a runtime condition, so it surfaces immediately:

```ts
try {
  await kirak.api(".posts.fetch"); // throws/rejects with a VALIDATION_ERROR KirakError
} catch (err) {
  // only reachable for a malformed call, never for a normal API failure
}
```

## TypeScript

Generate the types from your Kirak project, and `api()` knows every operation: its params, its
answer and its method. [`npx kirak@latest setup`](#set-up-an-app) does it for you. By hand:

```bash
kirak gen types --out ../web/src/kirak.gen.d.ts
```

Or name the file in `kirak.json`, as `"sdk": { "types": "../web/src/kirak.gen.d.ts" }`. `kirak run` then
keeps it up to date while you develop, and `kirak gen types` needs no `--out`.

The file only has to be part of your TypeScript project; there is nothing to import. It adds
nothing to your bundle. Run the command again when the backend changes, or with `--check` in CI
(see the [CLI reference](https://github.com/kirak-io/kirak/blob/main/docs/reference/cli.md)). It needs a Kirak version that has `kirak gen types`.

```ts
const { data } = await kirak.api("posts.fetch", { status: "published", limit: 20 });
// data: KirakModels["posts"]["Row"][] | null

await kirak.api("posts.fetch", { statsu: "published" });       // error: did you mean 'status'?
await kirak.api("posts.create", { data: {} });                // error: 'title' is missing
await kirak.api("auth.me");                                    // error: this one is a GET
await kirak.api("auth.me", undefined, { method: "GET" });      // typed
```

- With `select`, every field of a record may be missing.
- An operation the file does not have still compiles, with `data` as `unknown`.
- `api<Post[]>("posts.fetch", { ... })` names the type of `data` yourself. Its params are not checked.
- An app that calls two backends registers one file, writes the other with `--no-register`, and names
  its schema: `createClient<KirakSchema>(url)`.

Without a generated file, `api()` takes any operation and you supply the type of `data` per call:

```ts
interface Post { id: number; title: string; status: string }

const { data, error } = await kirak.api<Post[]>("posts.fetch");
// data: Post[] | null
```

## What's not built yet (and how to reach it anyway)

Everything below except uploads and cookie auth already works through
`api()`, using the operation-string convention described earlier:

- A chainable query builder (`kirak.from('posts').eq(...).fetch()`) - use
  `kirak.api("posts.fetch", {...})` until it ships.
- `.storage` (file/image upload, list, delete, public URLs) - upload specifically needs
  multipart handling that isn't wired into `api()` yet either.
- Password reset, OTP, MFA setup/verify/disable, API-key management - reachable
  via `kirak.api("auth.<action>", {...})`, see [`http-api.md`](https://github.com/kirak-io/kirak/blob/main/docs/reference/http-api.md) for each shape.
- `auth.flow: "cookie"` (HttpOnly-cookie mode) - the option is accepted but not implemented;
  only header-based (Bearer token) auth works today.
- Realtime / subscriptions - not supported by Kirak at all yet.

## Compatibility

Targets Kirak with the unified response contract - one canonical envelope
(`{ statusCode, status, error, message, data }`) on every route including `/auth/*` and
`/storage/*`. See
[`kirak/docs/reference/http-api.md`](https://github.com/kirak-io/kirak/blob/main/docs/reference/http-api.md)
for the full wire contract this package is built against.

## License

MIT
