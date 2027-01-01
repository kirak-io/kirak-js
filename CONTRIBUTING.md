# Contributing

Thank you for helping. Small fixes can go straight to a pull request. For anything larger, open an
issue first, so we can agree on the approach before you spend time on it.

- **Bugs and ideas:** open an issue in this repository.
- **Questions:** [Kirak discussions](https://github.com/kirak-io/kirak/discussions).
- **Security problems:** never in public. See [SECURITY.md](SECURITY.md).
- **Bugs in the backend itself:** [kirak-io/kirak](https://github.com/kirak-io/kirak/issues).

By taking part you agree to our [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

You need Node.js 20 or newer.

```bash
git clone https://github.com/kirak-io/kirak-js.git
cd kirak-js
npm install
npm run build       # kirak-react and the type tests read the built kirak
npm run lint
npm run typecheck
npm test            # unit tests, no backend needed
```

| Folder | What it holds |
|---|---|
| `packages/kirak` | The client, and the `kirak setup` command |
| `packages/kirak-react` | The React hooks |
| `test/types` | Code that must, or must not, compile |
| `test/integration` | Tests against a real backend: see [test-app](test-app/README.md) |

## Changesets

A change that users of a package will notice needs a changeset. Run `npm run changeset`, choose the
packages and the kind of version, and commit the file it writes. Maintainers release with
`npm run version-packages` and `npm run release`.

## Pull requests

- Branch from `main` and keep one change per pull request.
- Add or update tests for every change in behaviour. For a bug, start with a test that fails.
- Write the commit subject as an instruction ("Fix token refresh"), in 72 characters or fewer, and
  say why in the body.

Your contribution is licensed under the [MIT License](LICENSE), like the rest of the project.
