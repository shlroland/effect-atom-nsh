import { describe, expect, test } from "bun:test"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { useAtom, useAtomInitialValues, useAtomValue } from "../src/Hooks.ts"
import { RegistryContext } from "../src/RegistryContext.ts"
import { renderInProvider, withHook } from "./harness.ts"

describe("RegistryContext", () => {
  test("defaults to a shared registry when no provider is present", () => {
    withHook(() => RegistryContext(), (a) => {
      withHook(() => RegistryContext(), (b) => {
        expect(a).toBe(b)
        expect(AtomRegistry.isAtomRegistry(a)).toBe(true)
      })
    })
  })

  test("RegistryProvider supplies an isolated registry and disposes it", () => {
    const countAtom = Atom.make(0)
    const session = renderInProvider(() => {
      const [count, setCount] = useAtom(() => countAtom)
      return { count, setCount, registry: RegistryContext() }
    })
    const { count, setCount, registry } = session.result
    setCount(7)
    expect(count()).toBe(7)
    expect(registry.get(countAtom)).toBe(7)

    session.dispose()
    expect(() => registry.get(countAtom)).toThrow()
  })

  test("useAtomInitialValues seeds only once per registry", () => {
    const userAtom = Atom.make<{ id: string } | null>(null)

    withHook(
      () => {
        useAtomInitialValues([[userAtom, { id: "a" }]])
        useAtomInitialValues([[userAtom, { id: "b" }]])
        return useAtomValue(() => userAtom)
      },
      (user) => {
        expect(user()).toEqual({ id: "a" })
      }
    )
  })

  test("seeds a nested provider independently and releases it with its parent", () => {
    const atom = Atom.make(0)
    const tree = renderInProvider(() => {
      useAtomInitialValues([[atom, 1]])
      const [read, write] = useAtom(() => atom)
      const child = renderInProvider(() => {
        useAtomInitialValues([[atom, 10]])
        return { registry: RegistryContext(), read: useAtomValue(() => atom) }
      })
      const sibling = useAtomValue(() => atom)
      return { read, write, sibling, child: child.result }
    })
    const { read, write, sibling, child } = tree.result
    try {
      expect(read()).toBe(1)
      write(2)
      expect(sibling()).toBe(2)
      expect(child.read()).toBe(10)
    } finally {
      tree.dispose()
    }
    expect(() => child.registry.get(atom)).toThrow("registry is disposed")
  })
})
