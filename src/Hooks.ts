/**
 * NSH hooks for using Effect Atoms from components and computations. The hooks
 * read and write atoms through the current `RegistryContext`, mount atoms for
 * cleanup, subscribe callbacks, seed initial values, and read values from
 * `AtomRef` references.
 *
 * Port of `@effect/atom-solid` Hooks onto NSH reactivity (`signal`, `effect`,
 * `cleanup`, `computed`).
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRef from "effect/reactivity/AtomRef"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { type Accessor, cleanup, computed, effect, signal, untracked } from "nsh"
import { RegistryContext } from "./RegistryContext.ts"

const initialValuesSet = new WeakMap<AtomRegistry.AtomRegistry, WeakSet<Atom.Atom<any>>>()

/**
 * Seeds initial atom values in the current NSH atom registry.
 *
 * For each atom in the current registry, this hook applies the first value
 * supplied through the hook. Later calls for the same atom in that registry are
 * ignored.
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomInitialValues = (
  initialValues: Iterable<readonly [Atom.Atom<any>, any]>
): void => {
  const registry = RegistryContext()
  let set = initialValuesSet.get(registry)
  if (set === undefined) {
    set = new WeakSet()
    initialValuesSet.set(registry, set)
  }
  for (const [atom, value] of initialValues) {
    // Match AtomRegistry.make when a wrapper delegates initialization.
    let target = atom
    while (target.initialValueTarget) target = target.initialValueTarget
    if (!set.has(target)) {
      registry.ensureNode(target).setInitialValue(value)
      set.add(target)
    }
  }
}

/**
 * Returns an accessor that can be read during component setup and follows the
 * selected atom after rendering.
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomValue: {
  <A>(atom: () => Atom.Atom<A>): Accessor<A>
  <A, B>(atom: () => Atom.Atom<A>, f: (_: A) => B): Accessor<B>
} = <A>(atom: () => Atom.Atom<A>, f?: (_: A) => A): Accessor<A> => {
  const registry = RegistryContext()
  return createAtomAccessor(registry, computed(f ? () => Atom.map(atom(), f) : atom))
}

function createSubscribedAccessor<S, A>(
  source: Accessor<S>,
  read: (source: S) => A,
  subscribe: (source: S, set: (value: A) => void) => () => void
): Accessor<A> {
  // A binding can see an intermediate value before subscription (e.g. 0 → 1 → 0).
  // In that case the initial replay must notify even if it matches the original snapshot.
  let needsReplay = false
  // Only compare setup snapshots. Effect has already decided which updates to deliver.
  const value = signal(untracked(() => read(source())), { equals: false })
  let subscribed: S | undefined
  effect(() => {
    const current = source()
    // Subscribe first so a write during reconciliation cannot fall into a gap.
    cleanup(untracked(() => subscribe(current, value.set)))
    subscribed = current
    const latest = untracked(() => read(current))
    if (needsReplay || !Object.is(untracked(value), latest)) value.set(latest)
    needsReplay = false
  })
  return () => {
    const current = source()
    const snapshot = value()
    if (current === subscribed) return snapshot
    const live = untracked(() => read(current))
    if (!Object.is(live, snapshot)) needsReplay = true
    return live
  }
}

function createAtomAccessor<A>(
  registry: AtomRegistry.AtomRegistry,
  atom: Accessor<Atom.Atom<A>>
): Accessor<A> {
  return createSubscribedAccessor(
    atom,
    (current) => registry.get(current),
    (current, set) => registry.subscribe(current, set)
  )
}

function mountAtom<A extends Atom.Atom<any>>(registry: AtomRegistry.AtomRegistry, atom: () => A): Accessor<A> {
  const current = computed(atom)
  effect(() => {
    const target = current()
    return untracked(() => registry.mount(target))
  })
  return current
}

type SetMode = "value" | "promise" | "promiseExit"
type SetOptions<R, Mode extends SetMode> = {
  readonly mode?: ([R] extends [AsyncResult.AsyncResult<any, any>] ? Mode : "value") | undefined
}
type ValueSetter<R, W> = (value: W | ((value: R) => W)) => void
type Setter<R, W, Mode extends SetMode> = [Mode] extends [never] ? ValueSetter<R, W> :
  Mode extends "promise" ? (value: W) => Promise<AsyncResult.AsyncResult.Success<R>> :
  Mode extends "promiseExit" ?
    (value: W) => Promise<Exit.Exit<AsyncResult.AsyncResult.Success<R>, AsyncResult.AsyncResult.Failure<R>>> :
  ValueSetter<R, W>

function setAtom<R, W, Mode extends SetMode>(
  registry: AtomRegistry.AtomRegistry,
  atom: Accessor<Atom.Writable<R, W>>,
  options?: SetOptions<R, Mode>
): Setter<R, W, Mode> {
  const mode = options?.mode
  if (mode === "promise" || mode === "promiseExit") {
    // Interrupt only this owner's waiters. The registry owns the shared atom.
    const controller = new AbortController()
    cleanup(() => controller.abort())
    return ((value: W) => {
      const target = untracked(atom)
      registry.set(target, value)
      const promise = Effect.runPromiseExit(
        AtomRegistry.getResult(registry, target as Atom.Atom<AsyncResult.AsyncResult<any, any>>, {
          suspendOnWaiting: true
        }),
        { signal: controller.signal }
      )
      return mode === "promise" ? promise.then(flattenExit) : promise
    }) as Setter<R, W, Mode>
  }
  return ((value: W | ((value: R) => W)) => {
    const target = untracked(atom)
    if (typeof value === "function") registry.update(target, value as (value: R) => W)
    else registry.set(target, value)
  }) as Setter<R, W, Mode>
}

const flattenExit = <A, E>(exit: Exit.Exit<A, E>): A => {
  if (Exit.isSuccess(exit)) return exit.value
  throw Cause.squash(exit.cause)
}

/**
 * Mounts an atom in the current NSH registry for the lifetime of the current
 * NSH computation.
 *
 * @see {@link useAtomSet} for mounting a writable atom while returning a setter
 * @see {@link useAtomRefresh} for mounting an atom while returning a refresh callback
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomMount = <A>(atom: () => Atom.Atom<A>): void => {
  const registry = RegistryContext()
  mountAtom(registry, atom)
}

/**
 * Returns a setter for a writable atom without subscribing to its value.
 *
 * In `promise` and `promiseExit` modes, the setter observes the atom's next
 * settled result, not a result correlated with that write. Overlapping writes
 * can resolve with another write's result. Serialize writes when each caller
 * needs its own result.
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomSet = <R, W, Mode extends SetMode = never>(
  atom: () => Atom.Writable<R, W>,
  options?: SetOptions<R, Mode>
): Setter<R, W, Mode> => {
  const registry = RegistryContext()
  return setAtom(registry, mountAtom(registry, atom), options)
}

/**
 * Mounts an atom and returns a callback that refreshes the current atom.
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomRefresh = <A>(atom: () => Atom.Atom<A>): () => void => {
  const registry = RegistryContext()
  const current = mountAtom(registry, atom)
  return () => registry.refresh(untracked(current))
}

/**
 * Returns an NSH accessor for a writable atom together with a setter for
 * updating it.
 *
 * @see {@link useAtomValue} for subscribing to an atom without a setter
 * @see {@link useAtomSet} for updating a writable atom without subscribing to its value
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtom = <R, W, const Mode extends SetMode = never>(
  atom: () => Atom.Writable<R, W>,
  options?: SetOptions<R, Mode>
): readonly [value: Accessor<R>, write: Setter<R, W, Mode>] => {
  const registry = RegistryContext()
  const current = computed(atom)
  return [
    createAtomAccessor(registry, current),
    setAtom(registry, current, options)
  ] as const
}

/**
 * Subscribes a callback to an atom in the current NSH registry.
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomSubscribe = <A>(
  atom: () => Atom.Atom<A>,
  f: (_: A) => void,
  options?: { readonly immediate?: boolean }
): void => {
  const registry = RegistryContext()
  const current = computed(atom)
  effect(() => {
    const target = current()
    const notify = (value: A) =>
      untracked(() => {
        // A batched switch can precede cleanup of the previous subscription.
        if (current() === target) f(value)
      })
    return untracked(() => registry.subscribe(target, notify, options))
  })
}

/**
 * Subscribes to an atom ref and returns its value as an NSH accessor.
 *
 * @see {@link useAtomValue} for reading an `Atom` from the current registry
 * @see {@link useAtomRefPropValue} for reading a property ref value
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomRef = <A>(ref: () => AtomRef.ReadonlyRef<A>): Accessor<A> =>
  createSubscribedAccessor(computed(ref), (current) => current.value, (current, set) => current.subscribe(set))

/**
 * Returns an NSH accessor for a property ref derived from an atom ref.
 *
 * The `prop` argument is captured as a plain value. Recreate the hook call when
 * the property key should change.
 *
 * @see {@link useAtomRef} for subscribing to an atom ref value
 * @see {@link useAtomRefPropValue} for subscribing directly to a property value
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomRefProp = <A, K extends keyof A>(
  ref: () => AtomRef.AtomRef<A>,
  prop: K
): Accessor<AtomRef.AtomRef<A[K]>> => computed(() => ref().prop(prop))

/**
 * Returns an NSH accessor for the value of a property ref derived from an atom
 * ref.
 *
 * @see {@link useAtomRef} for subscribing to a whole atom ref value
 * @see {@link useAtomRefProp} for returning the property ref directly
 *
 * @stability unstable
 * @category hooks
 * @since 0.1.0
 */
export const useAtomRefPropValue = <A, K extends keyof A>(
  ref: () => AtomRef.AtomRef<A>,
  prop: K
): Accessor<A[K]> => useAtomRef(() => ref().prop(prop))
