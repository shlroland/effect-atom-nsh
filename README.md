# effect-atom-nsh

NSH (Native Shell) bindings for [Effect Atom](https://effect.website) — a port of [`@effect/atom-solid`](https://www.npmjs.com/package/@effect/atom-solid) onto NSH’s Solid-like reactivity.

## Install

```sh
bun add effect-atom-nsh effect
```

Native Shell provides `nsh` at runtime and generates its declarations under `.nsh/types`. The npm package ships ESM and TypeScript declarations. The default NSH `tsconfig.json` works without enabling `allowImportingTsExtensions`.

## Usage

```tsx
import { RegistryProvider, useAtom } from "effect-atom-nsh"
import * as Atom from "effect/reactivity/Atom"
import { mount, Text } from "nsh"
import { Button } from "nsh/base"

const countAtom = Atom.make(0)

function Counter() {
  const [count, setCount] = useAtom(() => countAtom)
  return (
    <Button onPress={() => setCount((n) => n + 1)}>
      <Text>Count {count()}</Text>
    </Button>
  )
}

function App() {
  return (
    <RegistryProvider>
      <Counter />
    </RegistryProvider>
  )
}

mount(App)
```

Accessors can be read during setup. A read in the component body gives a snapshot. Read the accessor in JSX or a computation to follow changes.

An inline factory such as `useAtom(() => Atom.make(0))` gives one hook its own atom. To share state between components, pass the same atom instance under the same registry. A reactive factory such as `() => selected() ? b : a` switches the accessor and setter together. NSH releases the previous subscription when the effect reruns and the last subscription when the owner goes away.

`useAtomSubscribe` starts listening when its NSH effect runs. It ignores updates from a deselected atom. Use `{ immediate: true }` to also receive the current value when the subscription starts or switches.

For an asynchronous atom, `{ mode: "promise" }` returns the success value or rejects with the underlying error. `{ mode: "promiseExit" }` resolves to an Effect `Exit`. Both watch the next settled result of the written atom. Serialize overlapping writes if each caller needs its own result.

When NSH disposes the hook's owner, pending waits are interrupted. The promise rejects in `promise` mode and resolves with an interrupted `Exit` in `promiseExit` mode. The registry still controls the shared atom's lifetime.

### Hooks

| Hook                                                    | Role                                    |
| ------------------------------------------------------- | --------------------------------------- |
| `useAtomValue`                                          | Subscribe to an atom as an NSH accessor |
| `useAtomSet`                                            | Write without reading                   |
| `useAtom`                                               | Read + write                            |
| `useAtomMount`                                          | Keep an atom mounted                    |
| `useAtomRefresh`                                        | Remount / refresh                       |
| `useAtomSubscribe`                                      | Callback on change                      |
| `useAtomRef` / `useAtomRefProp` / `useAtomRefPropValue` | `AtomRef` helpers                       |
| `useAtomInitialValues`                                  | Seed values in the current registry     |
| `RegistryProvider`                                      | Scope a registry to a subtree           |

## Development

```sh
bun install
bun run check          # lint + types + tests
bun run test           # bun:test
bun run test:coverage  # coverage report
bun run build          # emit ESM and declarations
bun run pack:dry       # preview npm pack contents
bun run test:nsh       # install and test the tarball in a real NSH consumer
```

Local typechecking and Bun tests resolve `nsh` to `dev/nsh.ts`. The shim defers effects until hook setup completes. Test helpers live in `test/harness.ts` (`renderHook`, `renderInProvider`, `withHook`).

For the headless integration suite, install [NSH](https://nsh.dev/docs/installation) 0.10.0 and have npm on your path. Run `bun run test:nsh` from the repository root. It runs `npm pack` (which builds via `prepack`), installs that archive with Effect 4.1.4 in `integration/nsh`, then runs `nsh check`, `nsh build`, `nsh test` and `nsh test --release` in order. Rerun the script after library changes to refresh the installed package.

## Publish (Trusted Publishing)

Releases publish from GitHub Actions with [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) (OIDC). No long-lived `NPM_TOKEN`.

### One-time setup on npm

1. Ensure the package exists on npm (first publish may still need interactive OTP once).
2. Bind this repo’s workflow as a trusted publisher (needs OTP / web login):

```sh
bun run trust:github
# equivalent:
# npm trust github effect-atom-nsh --repo shlroland/effect-atom-nsh --file publish.yml -y
```

Or in the npm UI: **Package → Settings → Trusted Publisher → GitHub Actions**

| Field                | Value             |
| -------------------- | ----------------- |
| Organization or user | `shlroland`       |
| Repository           | `effect-atom-nsh` |
| Workflow filename    | `publish.yml`     |

Complete a successful CI publish within **2 days** so the binding validates.

### Cut a release

Uses [bumpp](https://github.com/antfu-collective/bumpp) locally (bump → commit → tag → push). CI publishes — do not put `npm publish` in bumpp `--execute`.

```sh
bun run release          # interactive bump
bun run release:patch    # non-interactive patch
bun run release:minor
bun run release:major
# → pushes v* tag → .github/workflows/publish.yml (OIDC npm publish)
```

`publish.yml` requires `id-token: write`, Node 24, and npm ≥ 11.5.1. Provenance is generated automatically (`publishConfig.provenance`).
