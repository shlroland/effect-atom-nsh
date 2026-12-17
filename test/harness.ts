/**
 * Test helpers for Effect Atom NSH hooks.
 *
 * Real NSH apps get an owner from the component tree. Unit tests use
 * `runWithOwner` / `renderHook` to simulate that scope.
 */
import { runWithOwner } from "../dev/nsh.ts"
import { RegistryProvider } from "../src/RegistryContext.ts"

export { runWithOwner } from "../dev/nsh.ts"

export type HookSession<A> = {
  readonly result: A
  readonly dispose: () => void
}

/**
 * Runs hook setup under an NSH owner and returns a disposable session.
 */
export const renderHook = <A>(setup: () => A): HookSession<A> => runWithOwner(setup)

/**
 * Runs `setup`, asserts with `assert`, then always disposes the owner.
 */
export const withHook = <A>(setup: () => A, assert: (result: A) => void): void => {
  const session = renderHook(setup)
  try {
    assert(session.result)
  } finally {
    session.dispose()
  }
}

/**
 * Capture the hook result separately from the element returned to NSH.
 */
export const renderInProvider = <A>(setup: () => A): HookSession<A> =>
  renderHook(() => {
    let result!: A
    RegistryProvider({
      get children() {
        result = setup()
        return null
      }
    })
    return result
  })
