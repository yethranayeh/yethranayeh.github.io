import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "src/utils/windowBounds.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { titleBarReach, windowBounds, clampWindowPlace } = await import(url);

const area = { left: 0, top: 0, right: 1024, bottom: 768 };
const size = { width: 400, height: 300 };
const normal = (overrides = {}) => ({
  area,
  size,
  titleBarHeight: 20,
  staysInside: false,
  ...overrides,
});
const winamp = (overrides = {}) => normal({ staysInside: true, ...overrides });

test("each edge clamps from far outside", () => {
  const limits = normal();
  assert.deepEqual(clampWindowPlace({ x: 300, y: -500 }, limits), { x: 300, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: 300, y: 5000 }, limits), { x: 300, y: 748 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 300 }, limits), { x: -300, y: 300 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 300 }, limits), { x: 924, y: 300 });
});

test("each corner clamps from far outside", () => {
  const limits = normal();
  assert.deepEqual(clampWindowPlace({ x: -5000, y: -5000 }, limits), { x: -300, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: -5000 }, limits), { x: 924, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 5000 }, limits), { x: -300, y: 748 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 5000 }, limits), { x: 924, y: 748 });
});

test("a window taller or wider than the area still clamps to reachable edges", () => {
  const tall = normal({ size: { width: 400, height: 900 } });
  assert.deepEqual(windowBounds(tall), { left: -300, top: 0, right: 924, bottom: 748 });
  assert.deepEqual(clampWindowPlace({ x: 0, y: 5000 }, tall), { x: 0, y: 748 });
  assert.deepEqual(clampWindowPlace({ x: 0, y: -5000 }, tall), { x: 0, y: 0 });

  const wide = normal({ size: { width: 1200, height: 300 } });
  assert.deepEqual(windowBounds(wide), { left: -1100, top: 0, right: 924, bottom: 748 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 100 }, wide), { x: -1100, y: 100 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 100 }, wide), { x: 924, y: 100 });
});

test("a window as large as the area keeps titleBarReach inside, and a narrow one stays fully inside sideways", () => {
  const full = normal({ size: { width: 1024, height: 768 } });
  assert.deepEqual(windowBounds(full), { left: -924, top: 0, right: 924, bottom: 748 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 5000 }, full), { x: -924, y: 748 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: -5000 }, full), { x: 924, y: 0 });

  const narrow = normal({ size: { width: 60, height: 300 } });
  assert.deepEqual(windowBounds(narrow), { left: 0, top: 0, right: 964, bottom: 748 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 300 }, narrow), { x: 0, y: 300 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 300 }, narrow), { x: 964, y: 300 });
});

test("a tiny area shorter than the title bar clamps y to area.top", () => {
  const limits = normal({ area: { left: 0, top: 10, right: 800, bottom: 20 }, titleBarHeight: 20 });
  assert.equal(windowBounds(limits).bottom < windowBounds(limits).top, true);
  assert.deepEqual(clampWindowPlace({ x: 200, y: 5000 }, limits), { x: 200, y: 10 });
  assert.deepEqual(clampWindowPlace({ x: 200, y: -5000 }, limits), { x: 200, y: 10 });
});

test("an allowed place stays exactly the same, including half pixels", () => {
  const limits = normal();
  for (const place of [
    { x: 12.5, y: 40.25 },
    { x: 0.1, y: 0.2 },
    { x: 923.75, y: 747.5 },
    { x: 333.333, y: 222.777 },
  ]) {
    assert.deepEqual(clampWindowPlace(place, limits), place);
  }
  const fractionalArea = normal({
    area: { left: 10.5, top: 20.25, right: 1000.5, bottom: 700.75 },
  });
  assert.deepEqual(clampWindowPlace({ x: 50.125, y: 60.375 }, fractionalArea), {
    x: 50.125,
    y: 60.375,
  });
});

test("running it twice gives the same result as once", () => {
  const limits = normal();
  for (const wanted of [
    { x: -5000, y: -5000 },
    { x: 5000, y: 5000 },
    { x: 12.5, y: 40.25 },
    { x: -123.75, y: 700.5 },
    { x: 1000.25, y: 0.5 },
    { x: -0.5, y: 748.25 },
  ]) {
    const once = clampWindowPlace(wanted, limits);
    assert.deepEqual(clampWindowPlace(once, limits), once, JSON.stringify(wanted));
  }
});

test("Winamp (staysInside) keeps the whole window inside the area", () => {
  const limits = winamp();
  assert.deepEqual(windowBounds(limits), { left: 0, top: 0, right: 624, bottom: 468 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: -5000 }, limits), { x: 0, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 5000 }, limits), { x: 624, y: 468 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 5000 }, limits), { x: 0, y: 468 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: -5000 }, limits), { x: 624, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: 300, y: -5000 }, limits), { x: 300, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 300 }, limits), { x: 624, y: 300 });
  assert.deepEqual(clampWindowPlace({ x: 12.5, y: 40.25 }, limits), { x: 12.5, y: 40.25 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 40.25 }, limits), { x: 0, y: 40.25 });
});

test("Winamp (staysInside) puts a too-large window at the area top left", () => {
  const tooBig = winamp({ size: { width: 1200, height: 900 } });
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 5000 }, tooBig), { x: 0, y: 0 });
  assert.deepEqual(clampWindowPlace({ x: -5000, y: -5000 }, tooBig), { x: 0, y: 0 });
  const full = winamp({ size: { width: 1024, height: 768 } });
  assert.deepEqual(clampWindowPlace({ x: 10.5, y: 20.25 }, full), { x: 0, y: 0 });
  const offArea = winamp({
    area: { left: 100, top: 50, right: 500, bottom: 300 },
    size: { width: 600, height: 400 },
  });
  assert.deepEqual(clampWindowPlace({ x: 200, y: 100 }, offArea), { x: 100, y: 50 });
});

test("windowBounds agrees with clampWindowPlace, clamped to the numeric bounds", () => {
  const limitSets = [
    normal(),
    normal({ size: { width: 1200, height: 900 } }),
    normal({ size: { width: 60, height: 300 } }),
    normal({ area: { left: 0, top: 10, right: 800, bottom: 20 } }),
    normal({ area: { left: 10.5, top: 20.25, right: 1000.75, bottom: 700.5 } }),
    winamp(),
    winamp({ size: { width: 1200, height: 900 } }),
  ];
  const wantedPlaces = [
    { x: -5000, y: -5000 },
    { x: 5000, y: 5000 },
    { x: -5000, y: 5000 },
    { x: 5000, y: -5000 },
    { x: 12.5, y: 40.25 },
    { x: 300, y: 300 },
  ];
  for (const limits of limitSets) {
    const b = windowBounds(limits);
    for (const wanted of wantedPlaces) {
      const fromBounds = {
        x: Math.max(b.left, Math.min(wanted.x, b.right)),
        y: Math.max(b.top, Math.min(wanted.y, b.bottom)),
      };
      assert.deepEqual(clampWindowPlace(wanted, limits), fromBounds);
    }
  }
});

test("titleBarReach is 100 and drives the sideways limit", () => {
  assert.equal(titleBarReach, 100);
  const limits = normal({ size: { width: 400, height: 300 } });
  const bounds = windowBounds(limits);
  assert.equal(bounds.left, area.left - (limits.size.width - titleBarReach));
  assert.equal(bounds.right, area.right - titleBarReach);
  assert.deepEqual(clampWindowPlace({ x: -5000, y: 100 }, limits).x, area.left - 300);
  assert.deepEqual(clampWindowPlace({ x: 5000, y: 100 }, limits).x, area.right - 100);
});
