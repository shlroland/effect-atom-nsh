# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-17

### Fixed

- Atom and AtomRef accessors now support synchronous reads during NSH setup and reconcile changes made before subscription.
- Inline factories share their atom across reads, writes, mounts and refreshes within each hook. Async setters wait on the atom they wrote to.
- Atom notifications respect Effect's equality policy. Subscription callbacks ignore stale sources during a batch and no longer add dependencies to the writer.
- Initial values follow the same target as registry initialization, including wrapped atoms.
- Disposing a hook interrupts its pending async waits. Setter return types now cover all possible modes for a union.
- `RegistryProvider` derives its JSX types from the NSH context provider.
- The npm package exposes ESM and declarations at the existing entry points and works with the default NSH TypeScript configuration.

### Tests

- Added lifecycle and asynchronous setter regressions, including a headless NSH 0.10.0 consumer of the packed library in debug and release modes.

## [1.0.0] - 2026-11-19

### Added

- Stable 1.0 release of NSH bindings for Effect Atom
- npm Trusted Publishing via GitHub Actions OIDC (`.github/workflows/publish.yml`)
- Release flow with `bumpp` (`bun run release` / `release:patch|minor|major`)

## [0.1.0] - 2026-11-18

### Added

- Initial NSH bindings for Effect Atom (`useAtom`, `useAtomValue`, `useAtomSet`, `useAtomMount`, `useAtomRefresh`, `useAtomSubscribe`, `useAtomRef*`, `useAtomInitialValues`)
- `RegistryContext` / `RegistryProvider` for scoped `AtomRegistry` state
- Local `dev/nsh.ts` reactivity shim for typecheck and unit tests
- Bun test harness (`test/harness.ts`) and CI check workflow

[Unreleased]: https://github.com/shlroland/effect-atom-nsh/compare/v1.0.1...master
[1.0.1]: https://github.com/shlroland/effect-atom-nsh/releases/tag/v1.0.1
[1.0.0]: https://github.com/shlroland/effect-atom-nsh/releases/tag/v1.0.0
[0.1.0]: https://github.com/shlroland/effect-atom-nsh/tree/v0.1.0
