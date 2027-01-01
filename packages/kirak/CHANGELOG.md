# kirak

## 0.5.0

### Minor Changes

- 4a89d77: `npx kirak@latest setup` connects a Vite, Next.js or Expo app to a Kirak backend, given as a project folder or a URL: it writes the types, a shared client, the URL variable, a `kirak:types` script and a section in `AGENTS.md`, and changes nothing you wrote. `kirak types <folder or URL> --out <file>` writes the types alone. From a URL, the app needs a Kirak version that serves `GET /types.ts`.
- 4a89d77: `api()`, `useApi()` and `useMutation()` are typed by the file `kirak gen types` writes: each operation's params, answer and method, with nothing to import and nothing added to the bundle. Without the file, or for an operation it does not have, calls work and compile as before. An app with two backends names the schema of one: `createClient<KirakSchema>(url)`.

  New `query` option: a query string for an endpoint that reads one on a `POST`, `PUT`, `PATCH` or `DELETE`, such as `notifications.inbox.read-all`. A `DELETE` whose `query` has a `null`, `undefined` or object value is refused, as a model `delete` already was. `useApi()` fetches again when it changes.

  `kirak-react` needs `kirak` 0.5.0 or later.

## 0.4.1

### Patch Changes

- `social.signInWithOAuth()` opens the right sign-in address when a `prefix` is set: Kirak serves `/auth` outside the model prefix.

## 0.4.0

### Minor Changes

- 71a1b5d: `serverKey` is now sent as `Authorization: Bearer <key>` instead of `X-API-Key`, which Kirak no longer reads. A signed-in session's access token still wins: a request carries the session token when there is one, else the `serverKey`. Kirak API keys now start with `kirak_`; create a new key if yours starts with `kk_`.
- f920e8e: Model operations now match Kirak 1.1. `upsert` is sent as `PUT` and `restore` as `PATCH`. `delete` and `destroy` send their filters in the query string: pass them at the top level, `{ id: 42 }` or `{ id__in: [42, 43] }`, instead of `{ query: {...} }` or `{ ids: [...] }`, which Kirak no longer reads. A `delete` or `destroy` filter that is `null`, `undefined`, an object, or a list item containing a comma is refused, so a missing value cannot delete other records. `storage.delete` goes to the storage module when a `prefix` is set, and sends its params in the query string.

## 0.3.0

### Minor Changes

- New `social` accessor for social sign-in, each adopting the session: `createNonce()` (a nonce for ID token sign-ins: `hashed` for the provider's SDK, `raw` for Kirak), `signInWithIdToken()` (an ID token from a native SDK: Google, Apple, any OpenID Connect provider), `signInWithCode()` (an authorization code from a native SDK: any OAuth 2 provider), `signInWithOAuth()` (any provider through the browser with PKCE: pass `openAuthSession` on mobile, or let the page redirect on the web) and `completeOAuth()` (finish a web redirect sign-in). Requires a Kirak with `/auth/token/exchange`; Kirak removed `/auth/verify-web-auth`.

## 0.2.0

### Minor Changes

- 7747f9f: Breaking: the `auth` namespace is removed. Call auth operations through `api("auth.*")`; any successful `/auth/*` response carrying `accessToken` + `refreshToken` (password, OTP, social, web-auth) is adopted into the session automatically. New `session` accessor: `get`, `adoptSession`, `onChange`, `refresh`, `clear`. The user object is now the wire (snake_case) shape and may be `null` on a session. Hardening: an in-flight refresh can no longer overwrite a newer session, the auto-refresh timer has a floor and backoff, and a refresh first re-reads the shared store. New `auth.autoAdopt` option (default true; false when `serverKey` is set) controls whether `/auth/*` token responses are adopted.

## 0.1.0

First real release (supersedes the `0.0.1` name-placeholder).

- `createClient(baseUrl, options)` - isomorphic client (browser, React Native, Node 18+).
- `.auth`: `signUp`, `signIn` (with inline MFA support), `signOut`, `getSession`, `getUser`,
  `refresh`, `onAuthStateChange`. Sessions persist and refresh automatically - single-flight
  refresh-on-401, refresh-token rotation, optional proactive `autoRefresh`.
- `api(operation, params, opts?)` - a generic call reaching any endpoint a Kirak backend
  exposes: model CRUD (fetch/search/count/exists/create/update/upsert/delete/destroy/restore),
  GraphQL, and anything else via an explicit HTTP method.
- Every call resolves `{ data, error, pagination? }` - never throws for an HTTP or network
  failure.
- Not yet included: a typed query builder, file/storage upload, and typed wrappers for
  password reset/OTP/MFA setup/social login/API-key management (all reachable today via
  `api("auth.<action>", {...})`).
