import { describe, expect, test } from "bun:test"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRef from "effect/reactivity/AtomRef"
import { batch, computed, effect, signal } from "nsh"
import {
  useAtom,
  useAtomInitialValues,
  useAtomMount,
  useAtomRef,
  useAtomRefProp,
  useAtomRefPropValue,
  useAtomRefresh,
  useAtomSet,
  useAtomSubscribe,
  useAtomValue
} from "../src/Hooks.ts"
import { RegistryContext } from "../src/RegistryContext.ts"
import { renderHook, withHook } from "./harness.ts"

describe("render and subscription timing", () => {
  test("reads synchronously and observes changes between setup and subscription", () => {
    const atom = Atom.make(2)
    const form = AtomRef.make({ name: "Ada" })
    withHook(() => {
      const [value, write] = useAtom(() => atom)
      const read = useAtomValue(() => atom)
      const mapped = useAtomValue(() => atom, (n) => `x${n}`)
      const ref = useAtomRef(() => form)
      const name = useAtomRefPropValue(() => form, "name")
      const snapshot = () => [value(), read(), mapped(), ref(), name()]
      const initial = snapshot()
      const listeners = RegistryContext().ensureNode(atom).listeners.size
      write((n) => n + 1)
      form.set({ name: "Lin" })
      return { initial, listeners, snapshot }
    }, ({ initial, listeners, snapshot }) => {
      expect(initial).toEqual([2, 2, "x2", { name: "Ada" }, "Ada"])
      expect(listeners).toBe(0)
      expect(snapshot()).toEqual([3, 3, "x3", { name: "Lin" }, "Lin"])
    })
  })

  test("uses one inline atom for the subscription and each write", () => {
    let calls = 0
    withHook(() =>
      useAtom(() => {
        calls++
        return Atom.make(0)
      }), ([count, write]) => {
      write((n) => n + 1)
      write((n) => n + 1)
      expect(count()).toBe(2)
      expect(calls).toBe(1)
    })
  })

  test("reconciles a binding created between two writes that restore the initial value", () => {
    withHook(() => {
      const [value, write] = useAtom(() => Atom.make(0))
      write(1)
      const mirror = computed(value)
      const during = mirror()
      write(0)
      return { mirror, during }
    }, ({ mirror, during }) => {
      expect(during).toBe(1)
      expect(mirror()).toBe(0)
    })
  })

  test.each([1, NaN])("does not invalidate a render when replaying %p", (initial) => {
    const seen: Array<number> = []
    withHook(() => {
      effect(() => {
        if (seen.length < 2) seen.push(useAtomValue(() => Atom.make(initial))())
      })
    }, () => expect(seen).toEqual([initial]))
  })

  test("forwards same-reference changes accepted by the atom's equality policy", () => {
    const item = { count: 0 }
    const atom = Atom.withEquality(Atom.make(item), () => false)
    withHook(() => {
      const [value, write] = useAtom(() => atom)
      return { count: computed(() => value().count), write }
    }, ({ count, write }) => {
      expect(count()).toBe(0)
      item.count++
      write(item)
      expect(count()).toBe(1)
    })
  })

  test("preserves the sign of zero when the registry changes it", () => {
    withHook(() => useAtom(() => Atom.make(0)), ([value, write]) => {
      write(-0)
      expect(Object.is(value(), -0)).toBe(true)
    })
  })

  test("initializes a wrapped atom and its target only once", () => {
    const base = Atom.make(0)
    const wrapped = Atom.withRefresh(base, 60000)
    withHook(() => {
      useAtomInitialValues([[wrapped, 42]])
      useAtomInitialValues([[base, 10]])
      const [value, write] = useAtom(() => base)
      return { value, write, derived: useAtomValue(() => wrapped) }
    }, ({ value, write, derived }) => {
      expect(value()).toBe(42)
      expect(derived()).toBe(42)
      write((n) => n + 1)
      expect(derived()).toBe(43)
    })
  })

  test("mounts the exact instances used by setters and refresh callbacks", () => {
    const instances: Array<Atom.Writable<number>> = []
    let evaluations = 0
    let factories = 0
    withHook(() => {
      const write = useAtomSet(() => {
        const atom = Atom.make(0)
        instances.push(atom)
        return atom
      })
      const refresh = useAtomRefresh(() => {
        factories++
        return Atom.make(() => ++evaluations)
      })
      return { registry: RegistryContext(), write, refresh }
    }, ({ registry, write, refresh }) => {
      write(7)
      refresh()
      expect(instances).toHaveLength(1)
      expect(registry.get(instances[0]!)).toBe(7)
      expect(factories).toBe(1)
      expect(evaluations).toBe(2)
    })
  })
})

describe("switching and cleanup", () => {
  test("reads the new atom and ref during a batched switch before the subscription moves", () => {
    const selected = signal(false)
    const a = Atom.make(0)
    const b = Atom.make(10)
    const left = AtomRef.make("left")
    const right = AtomRef.make("right")
    withHook(() => {
      const [value, write] = useAtom(() => selected() ? b : a)
      const ref = useAtomRef(() => selected() ? right : left)
      return { value, write, ref }
    }, ({ value, write, ref }) => {
      batch(() => {
        selected.set(true)
        expect(value()).toBe(10)
        expect(ref()).toBe("right")
        write((n) => n + 1)
        right.set("updated")
        expect(value()).toBe(11)
        expect(ref()).toBe("updated")
      })
      expect(value()).toBe(11)
      expect(ref()).toBe("updated")
    })
  })

  test("moves subscriptions and mounts, then disposes without re-subscribing", () => {
    const selected = signal(false)
    const a = Atom.make(0)
    const b = Atom.make(10)
    const source = () => selected() ? b : a
    const seen: Array<number> = []
    const session = renderHook(() => {
      useAtomMount(source)
      useAtomSubscribe(source, (n) => seen.push(n))
      const [value, write] = useAtom(source)
      return { value, write, registry: RegistryContext() }
    })
    const { registry, value, write } = session.result
    const listeners = () => [registry.ensureNode(a).listeners.size, registry.ensureNode(b).listeners.size]
    try {
      expect(listeners()).toEqual([3, 0])
      write(1)
      batch(() => {
        selected.set(true)
        registry.set(a, 98)
      })
      expect(value()).toBe(10)
      expect(listeners()).toEqual([0, 3])
      registry.set(a, 99)
      expect(value()).toBe(10)
      write((n) => n + 1)
      expect(registry.get(b)).toBe(11)
      expect(seen).toEqual([1, 11])
    } finally {
      session.dispose()
    }
    selected.set(false)
    registry.set(a, 42)
    expect(listeners()).toEqual([0, 0])
    expect(seen).toEqual([1, 11])
  })

  test("ignores signal reads in immediate subscription callbacks", () => {
    const atom = Atom.make(1)
    const extra = signal(0)
    const seen: Array<number> = []
    withHook(() => {
      useAtomSubscribe(() => atom, (n) => seen.push(n + extra()), { immediate: true })
      return useAtomSet(() => atom)
    }, (write) => {
      extra.set(10)
      write(2)
      expect(seen).toEqual([1, 12])
    })
  })

  test("callback reads do not become dependencies of the writing effect", () => {
    const atom = Atom.make(0)
    const extra = signal(0)
    let writes = 0
    withHook(() => {
      useAtomSubscribe(() => atom, () => extra())
      const write = useAtomSet(() => atom)
      effect(() => write(++writes))
    }, () => {
      extra.set(1)
      expect(writes).toBe(1)
    })
  })

  test("switches property refs and stops observing them on disposal", () => {
    const selected = signal(false)
    const a = AtomRef.make({ id: 1 })
    const b = AtomRef.make({ id: 2 })
    const source = () => selected() ? b : a
    const session = renderHook(() => {
      const field = useAtomRefProp(source, "id")
      return { field, value: useAtomRef(field), name: useAtomRefPropValue(source, "id") }
    })
    const { field, value, name } = session.result
    try {
      const first = field()
      expect(field()).toBe(first)
      selected.set(true)
      first.set(10)
      expect(value()).toBe(2)
      field().set(20)
      expect(name()).toBe(20)
      expect(b.value.id).toBe(20)
    } finally {
      session.dispose()
    }
    b.set({ id: 30 })
    selected.set(false)
    expect(value()).toBe(20)
    expect(name()).toBe(20)
  })
})
