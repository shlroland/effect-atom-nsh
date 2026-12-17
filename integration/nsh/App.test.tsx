import { expect, open, test } from "nsh/test"

test("reads during setup and catches writes before effects subscribe", async () => {
  const app = await open("./App.tsx")
  expect(app.texts()).toContain("Initial 0 2 x2 Ada Ada")
  expect(app.texts()).toContain("Before subscription 1 to 0")
  expect(app.texts()).toContain("Live 3 x3 Lin Lin")
})

test("an inline factory supplies both reads and functional writes", async () => {
  const app = await open("./App.tsx")
  await app.press("Increment")
  await app.press("Increment")
  expect(app.texts()).toContain("Count 2, factories 1")
})

test("reads the new atom and ignores old events during a batched switch", async () => {
  const app = await open("./App.tsx")
  await app.press("Switch and write")
  expect(app.texts()).toContain("During switch 10 to 11")
  expect(app.texts()).toContain("Selected 11 events 0")
})

test("forwards same-reference updates and signed zero without tracking callback reads", async () => {
  const app = await open("./App.tsx")
  expect(app.texts()).toContain("Object 0 sign +")
  expect(app.texts()).toContain("Observed 1")
  await app.press("Notify")
  expect(app.texts()).toContain("Object 1 sign -")
  expect(app.texts()).toContain("Observed 1")
})

test("switches reads and writes and stops listening to the previous atom", async () => {
  const app = await open("./App.tsx")
  expect(app.texts()).toContain("Selected 0 events 0")
  await app.press("Switch")
  expect(app.texts()).toContain("Selected 10 events 0")
  await app.press("Add one")
  expect(app.texts()).toContain("Selected 11 events 1")
  await app.press("Write A")
  expect(app.texts()).toContain("Selected 11 events 1")
  await app.press("Switch")
  expect(app.texts()).toContain("Selected 7 events 1")
})

test("shares sibling state and seeds the underlying atom on each nested provider mount", async () => {
  const app = await open("./App.tsx")
  expect(app.texts()).toContain("Outer 5")
  expect(app.texts()).toContain("Disposals 0")
  expect(app.texts()).toContain("Inner 20")
  await app.press("Change outer")
  await app.press("Change inner")
  expect(app.texts()).toContain("Outer 6")
  expect(app.texts()).toContain("Sibling 6")
  expect(app.texts()).toContain("Inner 21")
  await app.press("Toggle inner")
  expect(app.texts()).not.toContain("Inner 21")
  expect(app.texts()).toContain("Disposals 1")
  await app.press("Toggle inner")
  expect(app.texts()).toContain("Inner 20")
  expect(app.texts()).toContain("Outer 6")
  await app.press("Toggle inner")
  expect(app.texts()).toContain("Disposals 2")
})

test("disposing a provider rejects pending promises and returns an interrupted Exit", async () => {
  const app = await open("./App.tsx")
  await app.press("Start pending")
  expect(app.texts()).toContain("Active")
  await app.press("Toggle inner")
  await app.waitFor("Interrupted")
})

test("async setters resolve, reject and preserve an Exit failure", async () => {
  const app = await open("./App.tsx")
  await app.press("Run")
  await app.waitFor("Result 6")
  await app.press("Reject")
  await app.waitFor("Rejected negative")
  await app.press("Exit")
  await app.waitFor("Failure negative")
})
