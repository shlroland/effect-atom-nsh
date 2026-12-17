# Contributing to effect-atom-nsh

This package connects Effect Atom to Native Shell. Effect manages atom values, equality and asynchronous work. NSH owns reactive tracking and component lifetimes. A useful change makes those two systems work together with less application code.

## Report a problem

[Open an issue](https://github.com/shlroland/effect-atom-nsh/issues/new/choose) with a small reproduction. Mention the installed versions of `effect-atom-nsh`, Effect, NSH and Bun. For a rendering bug, include what you read during setup, what you see after rendering and the action that triggers the mismatch.

Remove credentials and private data from logs. See the [security reporting guide](.github/SECURITY.md) for sensitive reports and the [community guidelines](.github/CODE_OF_CONDUCT.md) for discussions.

## Set up a checkout

Use Bun 1.4.4, Node.js 20 or newer and npm. For integration tests, install [NSH 0.10.0](https://nsh.dev/docs/installation) and check that `nsh --version` works.

```sh
bun install --frozen-lockfile
bun run check
```

Keep the public API focused on the bridge. Follow the named exports and relative `.ts` imports in [src](src). The local [Effect guide](AGENTS.md) points to the version installed by the lockfile.

## Choose a test

| What changed                               | Where to reproduce it                                                                 | Command            |
| ------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------ |
| A hook, setter or provider                 | [Bun tests](test)                                                                     | `bun test`         |
| Rendering, cleanup, JSX or package imports | [NSH app](integration/nsh/App.tsx) and [headless tests](integration/nsh/App.test.tsx) | `bun run test:nsh` |
| npm contents or declarations               | The generated archive and `dist/src`                                                  | `bun run pack:dry` |

For a bug fix, reproduce the failure first. The [Bun harness](test/harness.ts) gives each test an owner it can dispose. The [shim](dev/nsh.ts) models a subset of NSH scheduling. Use a real TSX test when the result depends on when NSH renders, tracks dependencies or runs cleanup.

`bun run test:nsh` packs the current checkout, installs the tarball with Effect 4.1.4 into `integration/nsh`, then runs `nsh check`, `nsh build`, `nsh test` and `nsh test --release` in order. Rerun the script after library edits to refresh the installed package. Keep generated `.nsh`, `dist` and `node_modules` files out of commits.

## Send a pull request

Describe the change from the caller's perspective and include the checks you ran. `bun run check` covers formatting, lint, types and Bun tests. [CI](.github/workflows/check.yml) also runs the packed NSH suite. Mention any checks you could not run locally.

Maintainers can find the publishing steps in the [release guide](.github/RELEASING.md).
