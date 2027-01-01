<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="./assets/logo-light.png">
  <img alt="Kirak" src="./assets/logo-light.png" height="40">
</picture>

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/node-%3E%3D18-339933.svg)](#compatibility)

# kirak-js

The Kirak client for JavaScript and TypeScript apps. It talks to a backend built with
[Kirak](https://github.com/kirak-io/kirak), the Python package. Framework-agnostic - the
`kirak` package works the same in any JS framework (Vue, Svelte, Angular, Next, plain JS),
React Native, and Node backends, all from one `import`.

## Quick links

| | |
|---|---|
| [`kirak`](./packages/kirak) | Core client - install this in any JS/TS project |
| [`kirak-react`](./packages/kirak-react) | React and React Native hooks - install alongside `kirak` |
| [Full usage reference](./docs/usage.md) | Every `api("auth.*")` operation, the `session` accessor, the `api()` convention, error handling, config options |

## Install

```bash
npm install kirak
```

In a Vite, Next.js or Expo app, one command does the rest:

```bash
npx kirak@latest setup
```

It writes the types of your backend, a shared client and the URL variable:
see [Set up an app](./packages/kirak#set-up-an-app).

## Quickstart

Pick where you're using it - the package is the same either way, `kirak` does not change per
framework.

<details open>
<summary><b>Any JS framework</b> (Vue, Svelte, Angular, Next.js, plain JS, Node backends)</summary>

```ts
import { createClient } from "kirak";

const kirak = createClient("https://my-app.kirak.io");

// Auth - sessions persist and refresh themselves automatically
await kirak.api("auth.login", { email: "alice@example.com", password: "s3cr3t!" });

// Call any endpoint your Kirak app exposes
const { data, error } = await kirak.api("posts.fetch", { status: "published" });
```

</details>

<details>
<summary><b>React</b> (web)</summary>

```bash
npm install kirak kirak-react
```

```tsx
import { createClient } from "kirak";
import { KirakProvider, useSession, useApi } from "kirak-react";

const kirak = createClient("https://my-app.kirak.io");

function App() {
  return (
    <KirakProvider client={kirak}>
      <Posts />
    </KirakProvider>
  );
}

function Posts() {
  const { session, loading } = useSession();
  const { data: posts } = useApi("posts.fetch", { status: "published" });

  if (loading) return <Spinner />;
  if (!session) return <SignInForm />;
  return <PostList posts={posts} />;
}
```

See [`kirak-react`](./packages/kirak-react) for the full hook reference (`useUser`,
`useMutation`, `useKirak`).

</details>

<details>
<summary><b>React Native</b> / Expo</summary>

Same `kirak` + `kirak-react` packages and hooks as web React - no separate package. The only
difference is session storage, since there's no `localStorage`:

```bash
npm install kirak kirak-react @react-native-async-storage/async-storage
```

```tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "kirak";
import { KirakProvider, useSession } from "kirak-react";

const kirak = createClient("https://my-app.kirak.io", {
  auth: { storage: AsyncStorage },
});

function App() {
  return (
    <KirakProvider client={kirak}>
      <YourApp />
    </KirakProvider>
  );
}
```

`AsyncStorage` can be passed directly - no adapter needed, its interface already matches what
`kirak` expects. See [`kirak-react`'s React Native section](./packages/kirak-react#react-native)
for how this is verified.

</details>

That's the whole surface today: a generic `.api(operation, params)` reaching any endpoint
(including `api("auth.*")`) and the `.session` accessor (`get`, `adoptSession`, `onChange`, `refresh`,
`clear`). For the full reference - every auth operation, the `api()` operation-string convention, error handling, what's not built yet and
how to reach it anyway - see [`docs/usage.md`](./docs/usage.md) (also published as the
[npm package README](./packages/kirak/README.md)).

## Packages

| Package | npm | Status |
|---|---|---|
| [`kirak`](./packages/kirak) | [`kirak`](https://www.npmjs.com/package/kirak) | core isomorphic client - working today (see Quickstart above). A typed, chainable query builder, file storage, and a dedicated GraphQL method are planned for a future release. |
| [`kirak-react`](./packages/kirak-react) | [`kirak-react`](https://www.npmjs.com/package/kirak-react) | React and React Native hooks (`KirakProvider`, `useSession`, `useUser`, `useApi`, `useMutation`) - working today |

## Compatibility

Targets a Kirak backend where every endpoint - including `/auth/*` and
`/storage/*` - returns the canonical envelope: `{ statusCode, status, error, message,
data }`. The full wire contract is documented in Kirak's
`docs/reference/http-api.md`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Report a security problem privately, as
[SECURITY.md](./SECURITY.md) says.

## License

MIT
