// The course of the rain and the loudness of the drops on Clippy's sheet.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "src/features/Rain/timing.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { rainStrength, createSheetLoudness, SHELTER_FROM, SHELTER_UNTIL, RAIN_SECONDS } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
);

test("a drizzle comes first, the sheet when it gets heavier, and the end is dry", () => {
  assert.equal(rainStrength(0), 0);
  assert.ok(rainStrength(3) > 0.05 && rainStrength(3) < 0.2);
  assert.ok(rainStrength(SHELTER_FROM) > rainStrength(3));
  assert.ok(rainStrength(10) > 0.99);
  assert.equal(rainStrength(RAIN_SECONDS), 0);
  assert.ok(SHELTER_UNTIL > RAIN_SECONDS);
});

test("it never jumps", () => {
  for (let t = 0; t < RAIN_SECONDS; t += 0.05)
    assert.ok(Math.abs(rainStrength(t + 0.05) - rainStrength(t)) < 0.05, `at ${t} s`);
});

test("the sheet is as loud as the drops that hit it, and silent soon after the last one", () => {
  const sheet = createSheetLoudness(20);
  const run = (seconds, perSecond) => {
    let level = 0;
    for (let i = 0; i < seconds * 60; i++) {
      if (perSecond && i % Math.round(60 / perSecond) === 0) sheet.hit();
      level = sheet.step(1 / 60);
    }
    return level;
  };
  assert.equal(run(1, 0), 0);
  const faint = run(3, 2);
  const full = run(3, 20);
  assert.ok(faint > 0 && faint < 0.6, `faint ${faint}`);
  assert.ok(full > 0.85, `full ${full}`);
  assert.equal(run(2.5, 0), 0);
});
