import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { signal } from "nsh"
import { useAtom, useAtomSet } from "../src/Hooks.ts"
import { renderHook, renderInProvider } from "./harness.ts"

const failure = new Error("negative input")
const makeTask = () =>
  Atom.fn((n: number) =>
    Effect.gen(function*() {
      yield* Effect.yieldNow
      if (n < 0) return yield* Effect.fail(failure)
      return n * 2
    })
  )

describe("asynchronous setters", () => {
  test("setter types include every possible return mode", () => {
    const mode = signal<"value" | "promise" | "promiseExit">("value")
    const session = renderHook(() => ({
      run: useAtomSet(makeTask, { mode: mode() }),
      write: useAtom(makeTask, { mode: mode() })[1]
    }))
    type Result = void | Promise<number> | Promise<Exit.Exit<number, Error>>
    expectTypeOf<ReturnType<typeof session.result.run>>().toEqualTypeOf<Result>()
    expectTypeOf<ReturnType<typeof session.result.write>>().toEqualTypeOf<Result>()
    session.dispose()
  })

  test("disposing a provider interrupts pending promise and promiseExit waits", async () => {
    const task = () => Atom.fn((_n: number) => Effect.never)
    const session = renderInProvider(() => ({
      run: useAtomSet(task, { mode: "promise" }),
      runExit: useAtom(task, { mode: "promiseExit" })[1]
    }))
    const result = session.result.run(1)
    const exit = session.result.runExit(2)
    session.dispose()
    const [value, outcome] = await Promise.allSettled([result, exit])
    expect(value.status).toBe("rejected")
    expect(outcome.status === "fulfilled" && Exit.hasInterrupts(outcome.value)).toBe(true)
  })

  test("promise waits for the next settled value and rejects with the underlying error", async () => {
    const session = renderHook(() => useAtomSet(makeTask, { mode: "promise" }))
    try {
      const result: number = await session.result(2)
      expect(result).toBe(4)
      await expect(session.result(-1)).rejects.toBe(failure)
      expect(await session.result(3)).toBe(6)
    } finally {
      session.dispose()
    }
  })

  test("promiseExit preserves success and failure and useAtom observes the same result", async () => {
    const task = makeTask()
    const session = renderHook(() => ({
      run: useAtomSet(() => task, { mode: "promiseExit" }),
      pair: useAtom(() => task, { mode: "promiseExit" })
    }))
    const { run, pair: [state, write] } = session.result
    try {
      const success: Exit.Exit<number, Error> = await run(2)
      expect(Exit.isSuccess(success) && success.value).toBe(4)
      const failed = await run(-1)
      expect(Exit.isFailure(failed) && Cause.squash(failed.cause)).toBe(failure)
      expect(AsyncResult.isFailure(state())).toBe(true)
      const next = await write(7)
      expect(Exit.isSuccess(next) && next.value).toBe(14)
      expect(AsyncResult.isSuccess(state())).toBe(true)
    } finally {
      session.dispose()
    }
  })

  test("waits on the written atom even when the write changes the selection", async () => {
    const switched = signal(false)
    const a = Atom.writable(() => AsyncResult.success(0), (ctx, n: number) => {
      ctx.setSelf(AsyncResult.success(n))
      switched.set(true)
    })
    const b = Atom.writable(() => AsyncResult.success(10), (ctx, n: number) => ctx.setSelf(AsyncResult.success(n)))
    const session = renderHook(() => useAtomSet(() => switched() ? b : a, { mode: "promise" }))
    try {
      expect(await session.result(7)).toBe(7)
      expect(await session.result(11)).toBe(11)
    } finally {
      session.dispose()
    }
  })
})
