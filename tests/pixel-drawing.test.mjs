// Frame stepping, pause and resume of a pixel drawing, and its whole-pixel display scale.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function load(entry) {
  const bundle = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
  );
}

const { pausedPlayback, play, pause, frameAt, playbackFrame } = await load(
  "src/components/PixelDrawing/playback.ts",
);
const { wholePixelScale, scaledSize } = await load("src/components/PixelDrawing/scale.ts");
const { BIG, TINY } = await load("src/components/PixelDrawing/fonts.ts");

// Keys an ad banner or other bitmap text can draw, beyond the plain A-Z and 0-9.
const addedKeys = [
  "Ä",
  "Ö",
  "Ü",
  "Ç",
  "Ğ",
  "Ş",
  "İ",
  "ä",
  "ö",
  "ü",
  "ß",
  "ç",
  "ğ",
  "ı",
  "ş",
  "?",
  ",",
  "-",
];

function checkGlyph(name, key, rows) {
  assert.ok(Array.isArray(rows), `${name} is missing ${key}`);
  assert.ok(rows.length > 0, `${name} ${key} has no rows`);
  for (const row of rows) {
    assert.equal(row.length, rows[0].length, `${name} ${key} row "${row}" is not ${rows[0].length} wide`);
  }
}

test("the frame steps every delay and wraps modulo the frame count", () => {
  assert.equal(frameAt(0, 100, 4), 0);
  assert.equal(frameAt(99, 100, 4), 0);
  assert.equal(frameAt(100, 100, 4), 1);
  assert.equal(frameAt(199, 100, 4), 1);
  assert.equal(frameAt(300, 100, 4), 3);
  assert.equal(frameAt(400, 100, 4), 0);
  assert.equal(frameAt(1000, 100, 4), 2);
});

test("frames that cannot step stay on frame 0", () => {
  assert.equal(frameAt(500, 100, 1), 0);
  assert.equal(frameAt(500, 100, 0), 0);
  assert.equal(frameAt(500, 100, -2), 0);
  assert.equal(frameAt(500, 0, 4), 0);
  assert.equal(frameAt(500, -100, 4), 0);
  assert.equal(frameAt(-1, 100, 4), 0);
});

test("pause holds the frame and resume continues from it", () => {
  const running = play(pausedPlayback(), 1000);
  assert.equal(playbackFrame(running, 1000, 250, 4), 0);
  assert.equal(playbackFrame(running, 1750, 250, 4), 3);
  const held = pause(running, 1750);
  assert.equal(held.startedAt, null);
  assert.equal(held.elapsedMs, 750);
  assert.equal(playbackFrame(held, 50000, 250, 4), 3);
  assert.equal(playbackFrame(held, 999999, 250, 4), 3);

  const resumed = play(held, 100000);
  assert.equal(playbackFrame(resumed, 100000, 250, 4), 3);
  assert.equal(playbackFrame(resumed, 100250, 250, 4), 0);
});

test("pause and play cycles accumulate elapsed time", () => {
  let playback = play(pausedPlayback(), 0);
  playback = pause(playback, 300);
  assert.equal(playback.elapsedMs, 300);
  playback = play(playback, 1000);
  playback = pause(playback, 1200);
  assert.equal(playback.elapsedMs, 500);
  assert.equal(playbackFrame(playback, 50000, 250, 4), 2);

  const resumed = play(playback, 5000);
  assert.equal(playbackFrame(resumed, 5200, 250, 4), 2);
  assert.equal(playbackFrame(resumed, 5250, 250, 4), 3);
});

test("play and pause are no-ops when already in that state", () => {
  const idle = pausedPlayback();
  assert.deepEqual(idle, { elapsedMs: 0, startedAt: null });
  assert.deepEqual(pause(idle, 500), { elapsedMs: 0, startedAt: null });

  const running = play(idle, 100);
  assert.deepEqual(play(running, 900), running);
  assert.equal(play(running, 900).startedAt, 100);
});

test("a clock that runs backwards adds no time", () => {
  const running = { elapsedMs: 200, startedAt: 500 };
  assert.deepEqual(pause(running, 400), { elapsedMs: 200, startedAt: null });
});

test("wholePixelScale returns only 1, 2 or 3", () => {
  for (const input of [0, 0.4, 1, 1.5, 2, 2.4, 2.5, 3, 4, 100, -3, NaN, Infinity, -Infinity]) {
    const result = wholePixelScale(input);
    assert.ok(result === 1 || result === 2 || result === 3, `${input} gave ${result}`);
  }
  assert.equal(wholePixelScale(0), 1);
  assert.equal(wholePixelScale(1), 1);
  assert.equal(wholePixelScale(1.5), 2);
  assert.equal(wholePixelScale(2), 2);
  assert.equal(wholePixelScale(2.4), 2);
  assert.equal(wholePixelScale(2.5), 3);
  assert.equal(wholePixelScale(3), 3);
  assert.equal(wholePixelScale(4), 3);
  assert.equal(wholePixelScale(NaN), 1);
  assert.equal(wholePixelScale(Infinity), 1);
  assert.equal(wholePixelScale(-Infinity), 1);
});

test("scaledSize gives whole pixel sizes", () => {
  assert.deepEqual(scaledSize({ width: 88, height: 31 }, 1), { width: 88, height: 31 });
  assert.deepEqual(scaledSize({ width: 88, height: 31 }, 2), { width: 176, height: 62 });
  assert.deepEqual(scaledSize({ width: 88, height: 31 }, 3), { width: 264, height: 93 });
  assert.deepEqual(scaledSize({ width: 88, height: 31 }, 2.4), { width: 176, height: 62 });
  assert.deepEqual(scaledSize({ width: 468, height: 60 }, 0), { width: 468, height: 60 });
  for (const scale of [0, 0.5, 1.5, 2.5, 2.4, 4, NaN, 100]) {
    const { width, height } = scaledSize({ width: 468, height: 60 }, scale);
    assert.ok(Number.isInteger(width) && Number.isInteger(height), `at ${scale}`);
  }
});

test("BIG has the accented letters, lowercase keys and punctuation, seven rows each", () => {
  for (const key of addedKeys) {
    checkGlyph("BIG", key, BIG.glyphs[key]);
    assert.equal(BIG.glyphs[key].length, 7, `BIG ${key} should have seven rows`);
  }
});

test("TINY has the accented letters, lowercase keys and punctuation, five rows each", () => {
  for (const key of addedKeys) {
    checkGlyph("TINY", key, TINY.glyphs[key]);
    assert.equal(TINY.glyphs[key].length, 5, `TINY ${key} should have five rows`);
  }
});

test("every glyph in both fonts has rows of one width", () => {
  for (const [name, font] of [
    ["BIG", BIG],
    ["TINY", TINY],
  ]) {
    for (const [key, rows] of Object.entries(font.glyphs)) {
      checkGlyph(name, key, rows);
    }
  }
});
