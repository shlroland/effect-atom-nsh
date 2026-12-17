/**
 * The synchronous subset of NSH used by the adapter's Bun tests. A render
 * owns its computations and flushes effects after setup. Real TSX bindings,
 * event scheduling and rendering are covered by integration/nsh.
 *
 * @internal
 */
export interface SignalOptions<T> {
  readonly equals?: false | ((previous: T, next: T) => boolean)
}

export type Accessor<T> = () => T

export interface Signal<T> extends Accessor<T> {
  set(value: T): void
  update(fn: (value: T) => T): void
}

// Unit tests have no native view handles.
type Element = string | number | boolean | null | undefined | (() => Element) | Array<Element>

export interface Context<T> extends Accessor<T> {
  Provider: (props: { value: T; children?: Element }) => Element
}

type Task = () => void

type Owner = {
  readonly parent: Owner | undefined
  readonly children: Set<Owner>
  readonly cleanups: Array<Task>
  readonly contexts: Map<symbol, unknown>
  disposed: boolean
}

let currentOwner: Owner | undefined
let currentListener: Task | undefined
let pending: Set<Task> | undefined

const createOwner = (): Owner => {
  const owner: Owner = {
    parent: currentOwner,
    children: new Set(),
    cleanups: [],
    contexts: new Map(),
    disposed: false
  }
  currentOwner?.children.add(owner)
  return owner
}

const reset = (owner: Owner): void => {
  for (const child of owner.children) dispose(child)
  for (const fn of owner.cleanups.splice(0).reverse()) fn()
}

const dispose = (owner: Owner): void => {
  if (owner.disposed) return
  owner.disposed = true
  owner.parent?.children.delete(owner)
  reset(owner)
}

const inScope = <A>(owner: Owner, fn: () => A, listener?: Task): A => {
  const parent = currentOwner
  const previous = currentListener
  currentOwner = owner
  currentListener = listener
  try {
    return fn()
  } finally {
    currentOwner = parent
    currentListener = previous
  }
}

export const batch = <A>(fn: () => A): A => {
  if (pending) return fn()
  pending = new Set()
  try {
    const result = fn()
    for (const run of pending) {
      pending.delete(run)
      run()
    }
    return result
  } finally {
    pending = undefined
  }
}

export const runWithOwner = <A>(fn: () => A): { readonly result: A; readonly dispose: Task } => {
  const owner = createOwner()
  try {
    return { result: batch(() => inScope(owner, fn)), dispose: () => dispose(owner) }
  } catch (error) {
    dispose(owner)
    throw error
  }
}

export const cleanup = (fn: Task): void => {
  currentOwner?.cleanups.push(fn)
}

export const untracked = <A>(fn: () => A): A => {
  const previous = currentListener
  currentListener = undefined
  try {
    return fn()
  } finally {
    currentListener = previous
  }
}

export const signal = <T>(initial: T, options?: SignalOptions<T>): Signal<T> => {
  let value = initial
  const listeners = new Set<Task>()
  const equals = options?.equals ?? ((a: T, b: T) => a === b)
  const read: Signal<T> = () => {
    const listener = currentListener
    if (listener && !listeners.has(listener)) {
      listeners.add(listener)
      cleanup(() => listeners.delete(listener))
    }
    return value
  }
  read.set = (next) => {
    if (equals && equals(value, next)) return
    value = next
    batch(() => {
      for (const listener of Array.from(listeners)) listener()
    })
  }
  read.update = (fn) => read.set(fn(value))
  return read
}

const observe = (fn: Task, deferred: boolean): void => {
  const owner = createOwner()
  const run = () => {
    if (owner.disposed) return
    reset(owner)
    inScope(owner, fn, notify)
  }
  const notify = () => {
    if (deferred && pending) pending.add(run)
    else run()
  }
  notify()
}

export const effect = (fn: () => void | Task): void => {
  observe(() => {
    const stop = fn()
    if (typeof stop === "function") cleanup(stop)
  }, true)
}

export const computed = <T>(fn: (previous: T | undefined) => T, options?: SignalOptions<T>): Accessor<T> => {
  let value: Signal<T> | undefined
  observe(() => {
    const next = fn(value && untracked(value))
    if (value) value.set(next)
    else value = signal(next, options)
  }, false)
  return () => value!()
}

export const context = <T>(defaultValue: T): Context<T> => {
  const id = Symbol("nsh.context")
  const read: Context<T> = () => {
    for (let owner = currentOwner; owner; owner = owner.parent) {
      if (owner.contexts.has(id)) return owner.contexts.get(id) as T
    }
    return defaultValue
  }
  read.Provider = (props) => {
    const owner = createOwner()
    owner.contexts.set(id, props.value)
    return inScope(owner, () => props.children)
  }
  return read
}
