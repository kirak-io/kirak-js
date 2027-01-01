# kirak-react

## 0.3.0

### Minor Changes

- 4a89d77: `api()`, `useApi()` and `useMutation()` are typed by the file `kirak gen types` writes: each operation's params, answer and method, with nothing to import and nothing added to the bundle. Without the file, or for an operation it does not have, calls work and compile as before. An app with two backends names the schema of one: `createClient<KirakSchema>(url)`.

  New `query` option: a query string for an endpoint that reads one on a `POST`, `PUT`, `PATCH` or `DELETE`, such as `notifications.inbox.read-all`. A `DELETE` whose `query` has a `null`, `undefined` or object value is refused, as a model `delete` already was. `useApi()` fetches again when it changes.

  `kirak-react` needs `kirak` 0.5.0 or later.

### Patch Changes

- Updated dependencies [4a89d77]
- Updated dependencies [4a89d77]
  - kirak@0.5.0

## 0.2.0

### Minor Changes

- 7747f9f: Breaking: the `auth` namespace is removed. Call auth operations through `api("auth.*")`; any successful `/auth/*` response carrying `accessToken` + `refreshToken` (password, OTP, social, web-auth) is adopted into the session automatically. New `session` accessor: `get`, `adoptSession`, `onChange`, `refresh`, `clear`. The user object is now the wire (snake_case) shape and may be `null` on a session. Hardening: an in-flight refresh can no longer overwrite a newer session, the auto-refresh timer has a floor and backoff, and a refresh first re-reads the shared store. New `auth.autoAdopt` option (default true; false when `serverKey` is set) controls whether `/auth/*` token responses are adopted.

### Patch Changes

- Updated dependencies [7747f9f]
  - kirak@0.2.0

## 0.1.0

First release.

- `KirakProvider` + `useKirak()` - puts a `createClient()` instance in context.
- `useSession()` - the current session, kept live via `auth.onAuthStateChange`, no polling.
- `useUser()` - the current user, auto-refetched whenever the session changes.
- `useApi(operation, params?, options?)` - auto-fetching wrapper over `kirak.api()`;
  refetches on operation/params content change, `{ skip }` to hold off, manual `refetch()`.
- `useMutation(operation)` - the trigger-yourself counterpart for a form submit or button
  click, returning `[trigger, { data, error, loading }]`.
- Tested against a fake client (53 unit tests, incl. React StrictMode correctness) and
  against a real Kirak backend (4 live integration tests: session/user reacting to a
  real sign-in, a real mutation seen by a real refetch, a real 403 surfacing as a KirakError).
- Web React: confirmed working. React Native: confirmed working - `useSession`, `useApi`,
  and `useMutation` verified under `react-test-renderer` (React's own non-DOM renderer,
  using the same reconciler core React Native's renderer attaches to), and session
  persistence verified against a store shaped exactly like the real `AsyncStorage`
  (fully-async `getItem`/`setItem`/`removeItem`). Pass `auth.storage` (e.g. the real
  `AsyncStorage` object, no adapter needed) on `createClient()`, since there is no
  `localStorage` to fall back to there.
