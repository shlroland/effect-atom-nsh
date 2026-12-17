import { expect, test } from "bun:test"
import { batch, cleanup, computed, context, effect, signal, untracked } from "nsh"
import { renderHook } from "./harness.ts"

test("computed is synchronous, effects run after setup and clean up before reruns", () => {
  const order: Array<string> = []
  const n = signal(1)
  const session = renderHook(() => {
    const twice = computed(() => n() * 2)
    effect(() => {
      const value = twice()
      order.push(`effect ${value}`)
      cleanup(() => order.push(`cleanup ${value}`))
      return () => order.push(`returned ${value}`)
    })
    order.push(`render ${twice()}`)
    return twice
  })
  expect(order).toEqual(["render 2", "effect 2"])
  batch(() => {
    n.set(2)
    n.set(3)
    expect(session.result()).toBe(6)
  })
  session.dispose()
  session.dispose()
  n.set(4)
  expect(order).toEqual(["render 2", "effect 2", "returned 2", "cleanup 2", "effect 6", "returned 6", "cleanup 6"])
})

test("computed tracks only its latest inputs and suppresses equal results", () => {
  const left = signal(1)
  const right = signal(1)
  const chooseRight = signal(false)
  const calls: Array<number | undefined> = []
  const values: Array<number> = []
  const session = renderHook(() => {
    const selection = computed((previous: number | undefined) => {
      calls.push(previous)
      return chooseRight() ? right() : left()
    })
    effect(() => {
      values.push(selection())
      untracked(right)
    })
  })
  right.set(3)
  right.set(1)
  chooseRight.set(true)
  left.set(2)
  right.set(4)
  session.dispose()
  right.set(5)
  expect(calls).toEqual([undefined, 1, 1])
  expect(values).toEqual([1, 4])
})

test("disposing an owner cancels queued work and does not leak its context", () => {
  const scope = context("root")
  const seen: Array<string> = []
  const session = renderHook(() => {
    scope.Provider({
      value: "child",
      get children() {
        effect(() => {
          seen.push(scope())
        })
        const removed = renderHook(() =>
          effect(() => {
            seen.push("removed")
          })
        )
        removed.dispose()
        return null
      }
    })
    seen.push(scope())
  })
  session.dispose()
  expect(seen).toEqual(["root", "child"])
})

test("failed setup releases computations and discards pending effects", () => {
  const source = signal(0)
  const seen: Array<number> = []
  expect(() =>
    renderHook(() => {
      computed(() => seen.push(source()))
      effect(() => {
        seen.push(99)
      })
      cleanup(() => seen.push(-1))
      throw new Error("setup failed")
    })
  ).toThrow("setup failed")
  source.set(1)
  expect(seen).toEqual([0, -1])
})
