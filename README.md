# effect-atom-nsh

[![npm version](https://img.shields.io/npm/v/effect-atom-nsh)](https://www.npmjs.com/package/effect-atom-nsh)
[![CI](https://github.com/shlroland/effect-atom-nsh/actions/workflows/check.yml/badge.svg?branch=master)](https://github.com/shlroland/effect-atom-nsh/actions/workflows/check.yml)
[![License](https://img.shields.io/badge/license-MIT-blue)](https://github.com/shlroland/effect-atom-nsh/blob/master/LICENSE)

Use [Effect Atom](https://effect.website) in [Native Shell](https://nsh.dev) TSX components. Effect owns the state and decides when a value changes. The hooks expose NSH accessors and setters, then release subscriptions when the component unmounts.

[Example app](https://github.com/shlroland/effect-atom-nsh/blob/master/integration/nsh/App.tsx) · [API](#api) · [Changelog](https://github.com/shlroland/effect-atom-nsh/blob/master/CHANGELOG.md) · [Contributing](https://github.com/shlroland/effect-atom-nsh/blob/master/CONTRIBUTING.md)

## Install

Run this inside an existing NSH project.

```sh
bun add effect-atom-nsh 'effect@^4.1.4'
```

NSH provides the `nsh` module and generates its types under `.nsh/types`. The package ships ESM and TypeScript declarations and works with the default NSH `tsconfig.json`.

CI tests the packed library with NSH 0.10.0, Effect 4.1.4 and Bun 1.4.4.

## A counter in App.tsx

```tsx
import { RegistryProvider, useAtom, useAtomValue } from "effect-atom-nsh"
import * as Atom from "effect/reactivity/Atom"
import { mount, Text, View } from "nsh"
import { Button } from "nsh/base"

const countAtom = Atom.make(0)

function Counter() {
  const [count, setCount] = useAtom(() => countAtom)
  const doubled = useAtomValue(() => countAtom, (n) => n * 2)

  return (
    <View>
      <Text>Count {count()} / Double {doubled()}</Text>
      <Button onPress={() => setCount((n) => n + 1)}>
        <Text>Increment</Text>
      </Button>
    </View>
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

Run `nsh check` and `nsh dev` from the app directory. Press **Increment** twice to see **Count 2 / Double 4**.

Reading `count()` during setup gives you the current snapshot, including the initial `0`. Read it in JSX or an NSH computation to follow later changes.

## Choosing which state to share

- **One component instance** — `useAtom(() => Atom.make(0))` creates a local atom shared by that hook's accessor and setter.
- **Multiple components** — pass the same atom instance under the same registry. Without a provider, hooks share a default registry.
- **Independent subtrees** — wrap each subtree in its own `RegistryProvider`. Each provider creates a registry on mount and disposes it on unmount. Provider options apply at creation.

For a dynamic selection, return the current atom from a reactive factory. In this example, **Switch** moves both the accessor and setter to the other counter.

```tsx
import { useAtom } from "effect-atom-nsh"
import * as Atom from "effect/reactivity/Atom"
import { mount, signal, Text, View } from "nsh"
import { Button } from "nsh/base"

const first = Atom.make(0)
const second = Atom.make(10)

function Switcher() {
  const selected = signal(false)
  const [count, setCount] = useAtom(() => selected() ? second : first)
  return (
    <View>
      <Text>Current {count()}</Text>
      <Button onPress={() => selected.update((s) => !s)}>
        <Text>Switch</Text>
      </Button>
      <Button onPress={() => setCount((n) => n + 1)}>
        <Text>Increment</Text>
      </Button>
    </View>
  )
}

mount(Switcher)
```

## API

All hooks are named exports from `effect-atom-nsh`. Pass a function that returns an atom or ref as `source`, such as `() => countAtom`. The API follows [`@effect/atom-solid`](https://www.npmjs.com/package/@effect/atom-solid) and uses NSH's own reactive primitives.

| Export                                         | Purpose                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| `useAtom(source, options?)`                    | Return a value accessor and a setter for the same writable atom.     |
| `useAtomValue(source, selector?)`              | Read the whole value or a selected part through an accessor.         |
| `useAtomSet(source, options?)`                 | Mount a writable atom and return its setter.                         |
| `useAtomMount(source)`                         | Keep an atom mounted for the current NSH owner's lifetime.           |
| `useAtomRefresh(source)`                       | Return a callback that refreshes the current atom.                   |
| `useAtomSubscribe(source, callback, options?)` | Run a callback when the atom changes.                                |
| `useAtomRef(source)`                           | Read an AtomRef through an accessor.                                 |
| `useAtomRefProp(source, key)`                  | Access the property ref itself, including its setter.                |
| `useAtomRefPropValue(source, key)`             | Read the current value of a property ref.                            |
| `useAtomInitialValues(entries)`                | Seed each target once per registry through this hook.                |
| `RegistryProvider`                             | Scope a registry to a subtree and optionally supply `initialValues`. |
| `RegistryContext()`                            | Get the current Effect `AtomRegistry`.                               |

### Subscriptions and asynchronous writes

`useAtomSubscribe` starts listening when its NSH effect runs. It ignores events from a deselected atom. Pass `{ immediate: true }` to receive the current value when the subscription starts or switches.

For asynchronous atoms, `useAtom` and `useAtomSet` accept a `mode` option.

| Mode                | Setter result                                                         |
| ------------------- | --------------------------------------------------------------------- |
| `"value"` (default) | Writes immediately and returns `void`.                                |
| `"promise"`         | Resolves with the success value or rejects with the underlying error. |
| `"promiseExit"`     | Resolves with an Effect `Exit` preserving success or failure.         |

Both promise modes observe the next settled result of the written atom. Serialize overlapping writes when each caller needs its own result. Disposing the hook's owner interrupts pending waits. The promise rejects in `promise` mode and resolves with an interrupted `Exit` in `promiseExit` mode.

## Development

Run `bun install --frozen-lockfile` and `bun run check` for the local suite. Run `bun run test:nsh` for the packed-package checks in both debug and release modes.

See the [contribution guide](https://github.com/shlroland/effect-atom-nsh/blob/master/CONTRIBUTING.md) for setup, test coverage and reporting issues.

## License

[MIT](https://github.com/shlroland/effect-atom-nsh/blob/master/LICENSE)
