# Publishing effect-atom-nsh

A push of any tag matching `v*` starts [Publish Package](workflows/publish.yml). The workflow publishes to npm with GitHub Actions OIDC and provenance. A GitHub Release can then describe the version using the existing tag.

## Verify the candidate

1. Check the intended version in [package.json](../package.json) and record the user-facing changes in [CHANGELOG.md](../CHANGELOG.md).
2. Run `bun run check`, `bun run test:nsh` and `bun run pack:dry`. Check that the tarball includes the ESM and declaration files under `dist/src`.
3. Check the PR's [CI run](https://github.com/shlroland/effect-atom-nsh/actions/workflows/check.yml). The tag workflow runs the Bun checks, while PR and branch CI also exercise the real NSH consumer.

## Publish once

Choose one path for a release.

- **Version already bumped in a PR** — verify the version on the tested commit. Create an annotated tag for that exact commit and push only that tag. For example, substitute the intended values in `git tag -a vX.Y.Z <commit> -m "Release vX.Y.Z"` and `git push origin refs/tags/vX.Y.Z`.
- **Version still needs a bump** — on the intended clean branch, use `bun run release` for an interactive bump or `bun run release:patch`, `bun run release:minor` or `bun run release:major` for the corresponding increment. These scripts use bumpp to commit, tag and push immediately.

Watch the [publish run](https://github.com/shlroland/effect-atom-nsh/actions/workflows/publish.yml). Before retrying a failed run, check `npm view effect-atom-nsh@X.Y.Z version gitHead` against the tagged commit. After publication, check the installed package in a clean NSH app and create release notes with `gh release create vX.Y.Z --verify-tag --notes-file <notes-file>`.

## Trusted publishing setup

The npm trusted publisher is the GitHub repository `shlroland/effect-atom-nsh` and workflow file `publish.yml`. If the binding needs to be established again, use the npm package settings or `bun run trust:github` with the appropriate npm account. Keep the workflow's `id-token: write` permission scoped to the publishing job.
