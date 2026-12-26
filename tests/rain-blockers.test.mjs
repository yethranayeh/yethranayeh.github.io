import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { isRainBlocked } from "./src/features/Rain/blockers.ts";
      export { DEFAULT_WIND } from "./src/features/Rain/rain.ts";
      export { SHELTER_ART } from "./src/features/Rain/shelterArt.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  bundle.outputFiles[0].contents,
).toString("base64")}`;
const { isRainBlocked, DEFAULT_WIND, SHELTER_ART } = await import(moduleUrl);

const clear = {
  screensaver: false,
  malwarePhase: "idle",
  keyboardOpen: false,
  fullscreenOpen: false,
  videoPlaying: false,
};

test("rain is allowed when nothing is in its way", () => {
  assert.equal(isRainBlocked(clear), false);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "unsupported" }), false);
});

test("each blocker stops the rain", () => {
  assert.equal(isRainBlocked({ ...clear, screensaver: true }), true);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "armed" }), true);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "capturing" }), true);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "playing" }), true);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "dialog" }), true);
  assert.equal(isRainBlocked({ ...clear, malwarePhase: "bsod" }), true);
  assert.equal(isRainBlocked({ ...clear, keyboardOpen: true }), true);
  assert.equal(isRainBlocked({ ...clear, fullscreenOpen: true }), true);
  assert.equal(isRainBlocked({ ...clear, videoPlaying: true }), true);
});

test("the engine keeps its default wind and shelter art", () => {
  assert.equal(DEFAULT_WIND, 0.12);
  assert.ok(SHELTER_ART.startsWith("data:image/webp;base64,"));
});
