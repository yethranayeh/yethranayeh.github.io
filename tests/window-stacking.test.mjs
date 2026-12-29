import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "src/utils/windowStacking.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { WINDOW_Z_BASE, windowZIndex, aboveWindowsZIndex } = await import(url);

test("window rank maps to increasing z-index from the base", () => {
  assert.equal(windowZIndex(0), WINDOW_Z_BASE);
  assert.equal(windowZIndex(1), WINDOW_Z_BASE + 1);
  assert.equal(windowZIndex(7), WINDOW_Z_BASE + 7);
  assert.equal(windowZIndex(3) > windowZIndex(2), true);
});

test("negative ranks clamp to the lowest window layer", () => {
  assert.equal(windowZIndex(-1), WINDOW_Z_BASE);
});

test("overlays sit above every window in the stack", () => {
  assert.equal(aboveWindowsZIndex(0), WINDOW_Z_BASE);
  assert.equal(aboveWindowsZIndex(1), WINDOW_Z_BASE + 1);
  assert.equal(aboveWindowsZIndex(4), WINDOW_Z_BASE + 4);
  for (const count of [1, 4, 12]) {
    assert.equal(aboveWindowsZIndex(count) > windowZIndex(count - 1), true);
  }
});
