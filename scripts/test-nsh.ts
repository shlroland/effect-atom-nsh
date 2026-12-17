import { $ } from "bun"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { name, version } from "../package.json"

const app = join(import.meta.dir, "../integration/nsh")
const temporary = await mkdtemp(join(tmpdir(), "effect-atom-nsh-"))

try {
  // A unique tarball path avoids reusing the previous build of the same version.
  await $`npm pack --pack-destination ${temporary}`
  const tarball = join(temporary, `${name}-${version}.tgz`)
  await $`npm install --no-save --no-package-lock --ignore-scripts --no-audit --no-fund --prefer-offline ${tarball}`
    .cwd(app)
  await $`nsh check`.cwd(app)
  await $`nsh build`.cwd(app)
  for (const mode of ["debug", "release"]) {
    const report = join(temporary, `${mode}.xml`)
    const flags = mode === "release" ? ["--release"] : []
    await $`nsh test ${flags} --junit ${report}`.cwd(app)
    // NSH exits successfully even if the bundler drops all test registrations.
    if (!(await Bun.file(report).text()).includes("<testcase ")) {
      throw new Error(`NSH ran no ${mode} tests`)
    }
  }
} finally {
  await rm(temporary, { recursive: true, force: true })
}
