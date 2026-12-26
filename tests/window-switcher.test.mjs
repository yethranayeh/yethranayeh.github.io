import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "src/features/WindowSwitcher/switchOrder.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { switcherOrder, initialSwitchIndex, cycleSwitchIndex, isSwitchChord, maxSwitchColumns } =
  await import(url);

const window = (id, minimized = false) => ({ id, minimized });

test("switcher order is top of Z first, pinned first, minimized last", () => {
  const windows = [window("a"), window("b"), window("c"), window("d", true), window("e", true)];
  const stackingOrder = ["d", "b", "a", "e", "c"];
  const pinned = new Set(["c", "e"]);

  assert.deepEqual(switcherOrder(windows, stackingOrder, pinned), ["c", "a", "b", "e", "d"]);
});

test("switcher order ignores stacking ids without an open window", () => {
  const windows = [window("a"), window("b", true)];
  const stackingOrder = ["ghost", "b", "missing", "a"];

  assert.deepEqual(switcherOrder(windows, stackingOrder, new Set()), ["a", "b"]);
});

test("switcher order keeps minimized windows in stack order", () => {
  const windows = [window("a", true), window("b", true)];
  assert.deepEqual(switcherOrder(windows, ["a", "b"], new Set()), ["b", "a"]);
});

test("initial selection starts on the previous window forward and backward", () => {
  const order = ["winamp", "browser", "resume", "terminal", "notepad"];

  assert.equal(initialSwitchIndex(order, "browser", 1), 2);
  assert.equal(initialSwitchIndex(order, "browser", -1), 0);
  assert.equal(initialSwitchIndex(order, "terminal", 1), 4);
  assert.equal(initialSwitchIndex(order, "terminal", -1), 2);
});

test("initial selection wraps at the ends", () => {
  const order = ["winamp", "browser", "resume"];

  assert.equal(initialSwitchIndex(order, "resume", 1), 0);
  assert.equal(initialSwitchIndex(order, "winamp", -1), 2);
});

test("initial selection without an active window picks an end", () => {
  const order = ["a", "b", "c"];

  assert.equal(initialSwitchIndex(order, null, 1), 0);
  assert.equal(initialSwitchIndex(order, null, -1), 2);
  assert.equal(initialSwitchIndex(order, "gone", 1), 0);
  assert.equal(initialSwitchIndex(order, "gone", -1), 2);
});

test("one window and no windows stay predictable", () => {
  assert.equal(initialSwitchIndex([], null, 1), -1);
  assert.equal(initialSwitchIndex(["only"], "only", 1), 0);
  assert.equal(initialSwitchIndex(["only"], "only", -1), 0);
  assert.equal(cycleSwitchIndex(0, 0, 1), -1);
  assert.equal(cycleSwitchIndex(0, 1, 1), 0);
  assert.equal(cycleSwitchIndex(0, 1, -1), 0);
});

test("cycling wraps forward and backward", () => {
  assert.equal(cycleSwitchIndex(0, 4, 1), 1);
  assert.equal(cycleSwitchIndex(3, 4, 1), 0);
  assert.equal(cycleSwitchIndex(0, 4, -1), 3);
  assert.equal(cycleSwitchIndex(2, 4, -1), 1);
});

test("Alt+Q is the only switch chord, even when macOS reports Option as AltGraph", () => {
  const chord = (overrides = {}) => ({
    altKey: true,
    ctrlKey: false,
    metaKey: false,
    code: "KeyQ",
    ...overrides,
  });

  assert.equal(isSwitchChord(chord()), true);
  assert.equal(isSwitchChord(chord({ altGraph: true })), true);
  assert.equal(isSwitchChord(chord({ shiftKey: true })), true);
  assert.equal(isSwitchChord(chord({ altKey: false, ctrlKey: true })), false);
  assert.equal(isSwitchChord(chord({ altKey: false, metaKey: true })), false);
  assert.equal(isSwitchChord(chord({ ctrlKey: true })), false);
  assert.equal(isSwitchChord(chord({ code: "KeyA" })), false);
});

test("column cap steps at the narrow breakpoints", () => {
  assert.equal(maxSwitchColumns(320), 4);
  assert.equal(maxSwitchColumns(419), 4);
  assert.equal(maxSwitchColumns(420), 6);
  assert.equal(maxSwitchColumns(699), 6);
  assert.equal(maxSwitchColumns(700), 7);
  assert.equal(maxSwitchColumns(1440), 7);
});
