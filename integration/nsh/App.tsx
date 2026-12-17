import {
  RegistryProvider,
  useAtom,
  useAtomInitialValues,
  useAtomMount,
  useAtomRef,
  useAtomRefPropValue,
  useAtomSet,
  useAtomSubscribe,
  useAtomValue
} from "effect-atom-nsh"
import { useAtomRefProp } from "effect-atom-nsh/Hooks"
import { RegistryContext } from "effect-atom-nsh/RegistryContext"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRef from "effect/reactivity/AtomRef"
import { batch, computed, effect, mount, signal, Text, View } from "nsh"
import { Button } from "nsh/base"

function Action(props: { label: string; onPress: () => void }) {
  return (
    <Button
      class="rounded-(--radius) bg-primary px-3 py-2 hover:bg-primary/90 active:opacity-80 focus-visible:ring-2"
      onPress={props.onPress}
    >
      <Text class="text-primary-foreground">{props.label}</Text>
    </Button>
  )
}

function Snapshots() {
  let calls = 0
  const [count, setCount] = useAtom(() => {
    calls++
    return Atom.make(0)
  })
  const atom = Atom.make(2)
  const value = useAtomValue(() => atom)
  const mapped = useAtomValue(() => atom, (n) => `x${n}`)
  const form = AtomRef.make({ name: "Ada" })
  const ref = useAtomRef(() => form)
  const name = useAtomRefPropValue(() => form, "name")
  const field = useAtomRefProp(() => form, "name")

  // Capture during setup, before JSX bindings or post-render effects can run.
  const initial = `Initial ${count()} ${value()} ${mapped()} ${ref().name} ${name()}`
  setCount(1)
  const mirror = computed(count)
  const during = mirror()
  setCount(0)
  RegistryContext().set(atom, 3)
  field().set("Lin")

  return (
    <View class="gap-2">
      <Text>{initial}</Text>
      <Text>Before subscription {during} to {mirror()}</Text>
      <Text>Live {value()} {mapped()} {ref().name} {name()}</Text>
      <Text>{`Count ${count()}, factories ${calls}`}</Text>
      <Action label="Increment" onPress={() => setCount((n) => n + 1)} />
    </View>
  )
}

function Switcher() {
  const a = Atom.make(0)
  const b = Atom.make(10)
  const selected = signal(false)
  const source = () => selected() ? b : a
  const [value, write] = useAtom(source)
  const setA = useAtomSet(() => a)
  const events = signal(0)
  const duringSwitch = signal("")
  useAtomSubscribe(source, () => events.update((n) => n + 1))

  const switchAndWrite = () =>
    batch(() => {
      selected.set(true)
      setA(7)
      const before = value()
      write((n) => n + 1)
      duringSwitch.set(`During switch ${before} to ${value()}`)
    })

  return (
    <View class="gap-2">
      <Text>Selected {value()} events {events()}</Text>
      <View class="flex-row gap-2">
        <Action label="Switch" onPress={() => selected.update((s) => !s)} />
        <Action label="Add one" onPress={() => write((n) => n + 1)} />
        <Action label="Write A" onPress={() => setA(7)} />
      </View>
      <Action label="Switch and write" onPress={switchAndWrite} />
      <Text>{duringSwitch()}</Text>
    </View>
  )
}

function Notifications() {
  const object = { count: 0 }
  const [value, publish] = useAtom(() => Atom.withEquality(Atom.make(object), () => false))
  const count = computed(() => value().count)
  const [zero, setZero] = useAtom(() => Atom.make(0))

  const counter = Atom.make(0)
  const write = useAtomSet(() => counter)
  const extra = signal(0)
  const observed = signal(0)
  useAtomSubscribe(() => counter, (n) => observed.set(n + extra()))
  let writes = 0
  effect(() => write(++writes))

  const update = () => {
    object.count++
    publish(object)
    setZero(-0)
    extra.set(1)
  }
  return (
    <View class="gap-2">
      <Text>Object {count()} sign {Object.is(zero(), -0) ? "-" : "+"}</Text>
      <Text>Observed {observed()}</Text>
      <Action label="Notify" onPress={update} />
    </View>
  )
}

const shared = Atom.make(0)

function Reader(props: { label: string }) {
  const value = useAtomValue(() => shared)
  return <Text>{props.label} {value()}</Text>
}

function Inner(props: { onDispose: () => void; onInterrupted: () => void }) {
  useAtomInitialValues([[Atom.withRefresh(shared, 60_000), 20]])
  useAtomInitialValues([[shared, 99]])
  // A keep-alive atom is finalized by registry disposal, even after its last observer leaves.
  useAtomMount(() =>
    Atom.keepAlive(Atom.make((get) => {
      get.addFinalizer(props.onDispose)
      return 0
    }))
  )
  const write = useAtomSet(() => shared)
  const pending = () => Atom.fn((_n: number) => Effect.never)
  const run = useAtomSet(pending, { mode: "promise" })
  const runExit = useAtomSet(pending, { mode: "promiseExit" })
  const start = () => {
    const rejected = run(1).then(() => false, () => true)
    void Promise.all([rejected, runExit(2)]).then(([failed, exit]) => {
      if (failed && Exit.hasInterrupts(exit)) props.onInterrupted()
    })
  }
  return (
    <View class="gap-2">
      <Reader label="Inner" />
      <View class="flex-row gap-2">
        <Action label="Change inner" onPress={() => write((n) => n + 1)} />
        <Action label="Start pending" onPress={start} />
      </View>
    </View>
  )
}

function Providers() {
  const show = signal(true)
  const disposals = signal(0)
  const interrupted = signal(false)
  const write = useAtomSet(() => shared)
  return (
    <View class="gap-2">
      <Reader label="Outer" />
      <Reader label="Sibling" />
      <Text>Disposals {disposals()}</Text>
      <Text>{interrupted() ? "Interrupted" : "Active"}</Text>
      <View class="flex-row gap-2">
        <Action label="Change outer" onPress={() => write((n) => n + 1)} />
        <Action label="Toggle inner" onPress={() => show.update((s) => !s)} />
      </View>
      <If when={show()}>
        <RegistryProvider>
          <Inner onDispose={() => disposals.update((n) => n + 1)} onInterrupted={() => interrupted.set(true)} />
        </RegistryProvider>
      </If>
    </View>
  )
}

function Tasks() {
  const task = Atom.fn((n: number) =>
    Effect.gen(function*() {
      yield* Effect.yieldNow
      if (n < 0) return yield* Effect.fail("negative")
      return n * 2
    })
  )
  const run = useAtomSet(() => task, { mode: "promise" })
  const runExit = useAtomSet(() => task, { mode: "promiseExit" })
  const result = signal("Ready")
  const save = async (input: number) => {
    try {
      const value: number = await run(input)
      result.set(`Result ${value}`)
    } catch (error) {
      result.set(`Rejected ${error}`)
    }
  }
  const fail = async () => {
    const exit: Exit.Exit<number, string> = await runExit(-1)
    if (Exit.isFailure(exit)) result.set(`Failure ${Cause.squash(exit.cause)}`)
  }
  return (
    <View class="gap-2">
      <Text>{result()}</Text>
      <View class="flex-row gap-2">
        <Action label="Run" onPress={() => save(3)} />
        <Action label="Reject" onPress={() => save(-1)} />
        <Action label="Exit" onPress={fail} />
      </View>
    </View>
  )
}

function App() {
  return (
    <RegistryProvider initialValues={[[shared, 5]]}>
      <View class="flex-1 gap-4 bg-background p-4">
        <Snapshots />
        <Switcher />
        <Providers />
        <Tasks />
        <Notifications />
      </View>
    </RegistryProvider>
  )
}

mount(App)
