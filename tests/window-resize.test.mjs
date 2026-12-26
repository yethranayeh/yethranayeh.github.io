import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const importBuilt = async (entry) => {
  const bundle = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
    "base64",
  )}`;
  return import(url);
};

const { titleBarReach, windowBounds } = await importBuilt("src/utils/windowBounds.ts");
const { resizeWindowRect } = await importBuilt("src/utils/windowResize.ts");

const area = { left: 0, top: 0, right: 1024, bottom: 768 };
const baseLimits = (overrides = {}) => ({
  area,
  minWidth: 200,
  minHeight: 150,
  titleBarHeight: 20,
  ...overrides,
});
const baseStart = (overrides = {}) => ({ x: 100, y: 100, width: 400, height: 300, ...overrides });

const pull = (start, handle, dx, dy, limits) =>
  resizeWindowRect(start, handle, { start: { x: 500, y: 500 }, current: { x: 500 + dx, y: 500 + dy } }, limits);

/** The returned rect must satisfy windowBounds for its new size, and stay at or below area.top. */
const assertFits = (rect, limits) => {
  const bounds = windowBounds({
    area: limits.area,
    size: { width: rect.width, height: rect.height },
    titleBarHeight: limits.titleBarHeight,
    staysInside: false,
  });
  assert.ok(rect.width >= limits.minWidth, `width ${rect.width} < min ${limits.minWidth}`);
  assert.ok(rect.height >= limits.minHeight, `height ${rect.height} < min ${limits.minHeight}`);
  assert.ok(
    rect.width <= limits.area.right - limits.area.left,
    `width ${rect.width} > area width ${limits.area.right - limits.area.left}`,
  );
  assert.ok(
    rect.height <= limits.area.bottom - limits.area.top,
    `height ${rect.height} > area height ${limits.area.bottom - limits.area.top}`,
  );
  assert.ok(rect.y >= limits.area.top, `y ${rect.y} above area.top ${limits.area.top}`);
  assert.ok(rect.y >= bounds.top, `y ${rect.y} < bounds.top ${bounds.top}`);
  assert.ok(rect.y <= bounds.bottom, `y ${rect.y} > bounds.bottom ${bounds.bottom}`);
  assert.ok(rect.x >= bounds.left, `x ${rect.x} < bounds.left ${bounds.left}`);
  assert.ok(rect.x <= bounds.right, `x ${rect.x} > bounds.right ${bounds.right}`);
};

test("zero delta returns the start rect exactly for every handle", () => {
  const limits = baseLimits();
  const start = baseStart({ x: 12.5, y: 40.25, width: 333.333, height: 222.777 });
  for (const handle of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    assert.deepEqual(pull(start, handle, 0, 0, limits), start, handle);
  }
});

test("each of the eight handles moves its edges and keeps the opposite edge fixed", () => {
  const limits = baseLimits();
  const start = baseStart();

  const east = pull(start, "e", 50, 999, limits);
  assert.deepEqual(east, { x: 100, y: 100, width: 450, height: 300 });
  assertFits(east, limits);

  const west = pull(start, "w", 50, -999, limits);
  assert.deepEqual(west, { x: 150, y: 100, width: 350, height: 300 });
  assert.equal(west.x + west.width, start.x + start.width);
  assertFits(west, limits);

  const south = pull(start, "s", 999, 40, limits);
  assert.deepEqual(south, { x: 100, y: 100, width: 400, height: 340 });
  assertFits(south, limits);

  const north = pull(start, "n", -999, -40, limits);
  assert.deepEqual(north, { x: 100, y: 60, width: 400, height: 340 });
  assert.equal(north.y + north.height, start.y + start.height);
  assertFits(north, limits);

  const northShrink = pull(start, "n", 0, 40, limits);
  assert.deepEqual(northShrink, { x: 100, y: 140, width: 400, height: 260 });
  assertFits(northShrink, limits);

  const westOut = pull(start, "w", -50, 0, limits);
  assert.deepEqual(westOut, { x: 50, y: 100, width: 450, height: 300 });
  assertFits(westOut, limits);
});

test("min and max limits stop the moving side without sliding the window", () => {
  const limits = baseLimits();
  const start = baseStart();

  // e: width floor is minWidth, ceiling is area width; x stays fixed.
  const eMin = pull(start, "e", -300, 0, limits);
  assert.deepEqual(eMin, { x: 100, y: 100, width: 200, height: 300 });
  assertFits(eMin, limits);
  assert.deepEqual(pull(start, "e", -1000, 0, limits), eMin);
  assert.deepEqual(pull(start, "e", -5000, 10, limits), eMin);

  const eMax = pull(start, "e", 1000, 0, limits);
  assert.deepEqual(eMax, { x: 100, y: 100, width: 1024, height: 300 });
  assertFits(eMax, limits);
  assert.deepEqual(pull(start, "e", 2500, 0, limits), eMax);

  // w: width floor is minWidth, ceiling is area width; right edge stays fixed.
  const wMin = pull(start, "w", 300, 0, limits);
  assert.deepEqual(wMin, { x: 300, y: 100, width: 200, height: 300 });
  assertFits(wMin, limits);
  assert.deepEqual(pull(start, "w", 1000, 0, limits), wMin);

  const wMax = pull(start, "w", -1000, 0, limits);
  assert.deepEqual(wMax, { x: -524, y: 100, width: 1024, height: 300 });
  assertFits(wMax, limits);
  assert.deepEqual(pull(start, "w", -2500, 0, limits), wMax);

  // s: height range is [minHeight, area height]; y stays fixed.
  const sMin = pull(start, "s", 0, -1000, limits);
  assert.deepEqual(sMin, { x: 100, y: 100, width: 400, height: 150 });
  assertFits(sMin, limits);
  assert.deepEqual(pull(start, "s", 0, -2500, limits), sMin);

  const sMax = pull(start, "s", 0, 1000, limits);
  assert.deepEqual(sMax, { x: 100, y: 100, width: 400, height: 768 });
  assertFits(sMax, limits);
  assert.deepEqual(pull(start, "s", 0, 2500, limits), sMax);

  // n: height range is [minHeight, bottom - area.top]; bottom stays fixed.
  const nMin = pull(start, "n", 0, 1000, limits);
  assert.deepEqual(nMin, { x: 100, y: 250, width: 400, height: 150 });
  assertFits(nMin, limits);
  assert.deepEqual(pull(start, "n", 0, 2500, limits), nMin);

  const nMax = pull(start, "n", 0, -1000, limits);
  assert.deepEqual(nMax, { x: 100, y: 0, width: 400, height: 400 });
  assertFits(nMax, limits);
  assert.deepEqual(pull(start, "n", 0, -2500, limits), nMax);
});

test("top limit: n, ne and nw cannot go above area.top", () => {
  const limits = baseLimits();
  const start = baseStart();

  const n = pull(start, "n", 0, -1000, limits);
  assert.equal(n.y, area.top);
  assert.equal(n.y + n.height, start.y + start.height);
  assertFits(n, limits);

  const ne = pull(start, "ne", 50, -1000, limits);
  assert.equal(ne.y, area.top);
  assert.equal(ne.x, start.x);
  assert.equal(ne.width, start.width + 50);
  assert.equal(ne.y + ne.height, start.y + start.height);
  assertFits(ne, limits);

  const nw = pull(start, "nw", -50, -1000, limits);
  assert.equal(nw.y, area.top);
  assert.equal(nw.width, start.width + 50);
  assert.equal(nw.x + nw.width, start.x + start.width);
  assert.equal(nw.y + nw.height, start.y + start.height);
  assertFits(nw, limits);

  // Further upward movement changes nothing.
  assert.deepEqual(pull(start, "ne", 50, -2500, limits), ne);
  assert.deepEqual(pull(start, "nw", -50, -2500, limits), nw);
});

test("corner handles combine both axes independently", () => {
  const limits = baseLimits();
  const start = baseStart();

  const ne = pull(start, "ne", 50, -50, limits);
  assert.deepEqual(ne, { x: 100, y: 50, width: 450, height: 350 });
  assertFits(ne, limits);

  const nw = pull(start, "nw", 50, -50, limits);
  assert.deepEqual(nw, { x: 150, y: 50, width: 350, height: 350 });
  assertFits(nw, limits);

  const se = pull(start, "se", 50, 50, limits);
  assert.deepEqual(se, { x: 100, y: 100, width: 450, height: 350 });
  assertFits(se, limits);

  const sw = pull(start, "sw", -50, 50, limits);
  assert.deepEqual(sw, { x: 50, y: 100, width: 450, height: 350 });
  assertFits(sw, limits);

  // One axis at a limit does not affect the other axis.
  const seWide = pull(start, "se", 1000, 10, limits);
  assert.deepEqual(seWide, { x: 100, y: 100, width: 1024, height: 310 });
  assertFits(seWide, limits);

  const nwTall = pull(start, "nw", 10, -1000, limits);
  assert.deepEqual(nwTall, { x: 110, y: 0, width: 390, height: 400 });
  assertFits(nwTall, limits);
});

test("a window hanging past the left edge stops shrinking at titleBarReach kept inside", () => {
  const limits = baseLimits({ minWidth: 60 });
  const start = baseStart({ x: -100 });
  const floor = Math.max(limits.minWidth, area.left - start.x + titleBarReach);
  assert.equal(floor, 200);

  const pulled = pull(start, "e", -1000, 0, limits);
  assert.deepEqual(pulled, { x: -100, y: 100, width: 200, height: 300 });
  assert.equal(pulled.width, area.left - pulled.x + titleBarReach);
  assertFits(pulled, limits);
  assert.deepEqual(pull(start, "e", -3000, 0, limits), pulled);

  const grown = pull(start, "e", 50, 0, limits);
  assert.deepEqual(grown, { x: -100, y: 100, width: 450, height: 300 });
  assertFits(grown, limits);

  // nw corner: the north edge moves while the west edge shrinks to minWidth (right edge fixed).
  const nw = pull(start, "nw", 1000, -50, limits);
  assert.deepEqual(nw, { x: 240, y: 50, width: 60, height: 350 });
  assertFits(nw, limits);
});

test("a window hanging past the right edge stops shrinking at titleBarReach kept inside", () => {
  const limits = baseLimits({ minWidth: 60 });
  const start = baseStart({ x: 800 });
  const right = start.x + start.width; // 1200
  const floor = Math.max(limits.minWidth, right - area.right + titleBarReach);
  assert.equal(floor, 276);

  const pulled = pull(start, "w", 1000, 0, limits);
  assert.deepEqual(pulled, { x: right - 276, y: 100, width: 276, height: 300 });
  assert.equal(pulled.x + pulled.width, right);
  assertFits(pulled, limits);
  assert.deepEqual(pull(start, "w", 3000, 0, limits), pulled);

  const grown = pull(start, "w", -50, 0, limits);
  assert.deepEqual(grown, { x: 750, y: 100, width: 450, height: 300 });
  assertFits(grown, limits);

  // e grows rightwards while x stays put; it can reach the area width.
  const east = pull(start, "e", 1000, 0, limits);
  assert.deepEqual(east, { x: 800, y: 100, width: 1024, height: 300 });
  assertFits(east, limits);

  // se corner holds the west limit while the south edge moves.
  const se = pull(start, "se", 50, 50, limits);
  assert.deepEqual(se, { x: 800, y: 100, width: 450, height: 350 });
  assertFits(se, limits);
});

test("a window hanging past the bottom edge limits only the north pull", () => {
  const limits = baseLimits();
  const start = baseStart({ y: 700 }); // bottom = 1000, area bottom = 768
  const bottom = start.y + start.height;

  // n shrinking stops when the top edge reaches area.bottom - titleBarHeight.
  const nMin = pull(start, "n", 0, 1000, limits);
  assert.deepEqual(nMin, {
    x: 100,
    y: area.bottom - limits.titleBarHeight,
    width: 400,
    height: bottom - (area.bottom - limits.titleBarHeight),
  });
  assert.deepEqual(nMin, { x: 100, y: 748, width: 400, height: 252 });
  assertFits(nMin, limits);
  assert.deepEqual(pull(start, "n", 0, 3000, limits), nMin);

  // n growing stops at area.top.
  const nMax = pull(start, "n", 0, -1000, limits);
  assert.deepEqual(nMax, { x: 100, y: 232, width: 400, height: 768 });
  assertFits(nMax, limits);

  // s keeps y (already valid) and stays within [minHeight, maxHeight].
  const sMin = pull(start, "s", 0, -1000, limits);
  assert.deepEqual(sMin, { x: 100, y: 700, width: 400, height: 150 });
  assertFits(sMin, limits);

  const sMax = pull(start, "s", 0, 1000, limits);
  assert.deepEqual(sMax, { x: 100, y: 700, width: 400, height: 768 });
  assertFits(sMax, limits);

  // nw corner holds the bottom fixed and the north limit.
  const nw = pull(start, "nw", -50, -1000, limits);
  assert.deepEqual(nw, { x: 50, y: 232, width: 450, height: 768 });
  assertFits(nw, limits);
});

test("widths below titleBarReach follow keepX = min(titleBarReach, width)", () => {
  const limits = baseLimits({ minWidth: 40, minHeight: 50 });

  // Narrow window near the right side: growing e stops at area.right - x (keepX becomes the width).
  const nearRight = baseStart({ x: 944, y: 100, width: 50, height: 300 });
  assertFits(nearRight, limits);
  const eGrow = pull(nearRight, "e", 1000, 0, limits);
  assert.deepEqual(eGrow, { x: 944, y: 100, width: 80, height: 300 });
  assertFits(eGrow, limits);
  assert.deepEqual(pull(nearRight, "e", 3000, 0, limits), eGrow);
  const eShrink = pull(nearRight, "e", -1000, 0, limits);
  assert.deepEqual(eShrink, { x: 944, y: 100, width: 40, height: 300 });
  assertFits(eShrink, limits);

  // Narrow window with a small right edge: growing w stops at right - area.left.
  const nearLeft = baseStart({ x: 40, y: 100, width: 40, height: 300 });
  assertFits(nearLeft, limits);
  const wGrow = pull(nearLeft, "w", -1000, 0, limits);
  assert.deepEqual(wGrow, { x: 0, y: 100, width: 80, height: 300 });
  assertFits(wGrow, limits);
  assert.deepEqual(pull(nearLeft, "w", -3000, 0, limits), wGrow);
  const wShrink = pull(nearLeft, "w", 1000, 0, limits);
  assert.deepEqual(wShrink, { x: 40, y: 100, width: 40, height: 300 });
  assertFits(wShrink, limits);

  // Narrow window well inside the area: shrinking to minWidth is allowed.
  const inside = baseStart({ x: 10, y: 100, width: 60, height: 300 });
  assertFits(inside, limits);
  const insideShrink = pull(inside, "e", -1000, 0, limits);
  assert.deepEqual(insideShrink, { x: 10, y: 100, width: 40, height: 300 });
  assertFits(insideShrink, limits);
  const insideGrow = pull(inside, "e", 1000, 0, limits);
  assert.deepEqual(insideGrow, { x: 10, y: 100, width: 1024, height: 300 });
  assertFits(insideGrow, limits);

  // Crossing titleBarReach from below as the right edge gets past the area side.
  const crossing = baseStart({ x: 80, y: 100, width: 40, height: 300 }); // right = 120
  assertFits(crossing, limits);
  const wCross = pull(crossing, "w", -1000, 0, limits);
  assert.deepEqual(wCross, { x: 120 - 1024, y: 100, width: 1024, height: 300 });
  assertFits(wCross, limits);
});

test("fractional area and rect values stay unrounded", () => {
  const limits = baseLimits({
    area: { left: 10.5, top: 20.25, right: 1000.5, bottom: 700.75 },
  });
  const start = baseStart({ x: 50.125, y: 60.375, width: 400, height: 300 });
  assertFits(start, limits);

  const e = pull(start, "e", 12.25, 0, limits);
  assert.deepEqual(e, { x: 50.125, y: 60.375, width: 412.25, height: 300 });
  assertFits(e, limits);

  const w = pull(start, "w", -12.25, 0, limits);
  assert.deepEqual(w, { x: 37.875, y: 60.375, width: 412.25, height: 300 });
  assertFits(w, limits);

  const s = pull(start, "s", 0, 0.5, limits);
  assert.deepEqual(s, { x: 50.125, y: 60.375, width: 400, height: 300.5 });
  assertFits(s, limits);

  const n = pull(start, "n", 0, -0.5, limits);
  assert.deepEqual(n, { x: 50.125, y: 59.875, width: 400, height: 300.5 });
  assertFits(n, limits);

  const eMax = pull(start, "e", 5000, 0, limits);
  assert.equal(eMax.width, 1000.5 - 10.5);
  assert.deepEqual(eMax, { x: 50.125, y: 60.375, width: 990, height: 300 });
  assertFits(eMax, limits);

  const nw = pull(start, "nw", -0.125, -0.125, limits);
  assert.deepEqual(nw, {
    x: 50.125 - 0.125,
    y: 60.375 - 0.125,
    width: 400.125,
    height: 300.125,
  });
  assertFits(nw, limits);
});

test("maxWidth and maxHeight cap the moving side while keeping the opposite edge fixed", () => {
  const limits = baseLimits({ maxWidth: 600, maxHeight: 500 });
  const start = baseStart();

  // East: width caps at maxWidth, x fixed.
  const e = pull(start, "e", 1000, 0, limits);
  assert.deepEqual(e, { x: 100, y: 100, width: 600, height: 300 });
  assertFits(e, limits);
  assert.deepEqual(pull(start, "e", 3000, 0, limits), e);

  // West: width caps at maxWidth, right edge fixed.
  const w = pull(start, "w", -1000, 0, limits);
  assert.deepEqual(w, { x: 500 - 600, y: 100, width: 600, height: 300 });
  assert.equal(w.x + w.width, start.x + start.width);
  assertFits(w, limits);
  assert.deepEqual(pull(start, "w", -3000, 0, limits), w);

  // South: height caps at maxHeight, y fixed.
  const s = pull(start, "s", 0, 1000, limits);
  assert.deepEqual(s, { x: 100, y: 100, width: 400, height: 500 });
  assertFits(s, limits);
  assert.deepEqual(pull(start, "s", 0, 3000, limits), s);

  // North: height caps at maxHeight, bottom fixed.
  const tallStart = baseStart({ y: 300, height: 300 }); // bottom = 600
  const n = pull(tallStart, "n", 0, -1000, limits);
  assert.deepEqual(n, { x: 100, y: 100, width: 400, height: 500 });
  assert.equal(n.y + n.height, tallStart.y + tallStart.height);
  assertFits(n, limits);
  assert.deepEqual(pull(tallStart, "n", 0, -3000, limits), n);

  // Corners cap both axes.
  const ne = pull(tallStart, "ne", 1000, -1000, limits);
  assert.deepEqual(ne, { x: 100, y: 100, width: 600, height: 500 });
  assertFits(ne, limits);
  const sw = pull(start, "sw", -1000, 1000, limits);
  assert.deepEqual(sw, { x: 500 - 600, y: 100, width: 600, height: 500 });
  assertFits(sw, limits);

  // A max larger than the area still caps at the area size.
  const huge = baseLimits({ maxWidth: 5000, maxHeight: 5000 });
  assert.equal(pull(start, "e", 10000, 0, huge).width, 1024);
  assert.equal(pull(start, "s", 0, 10000, huge).height, 768);
});

test("title-bar position constraints keep using the full area when a max size is set", () => {
  // Near the right edge at x = area.right - titleBarReach, an east pull can still shrink to minWidth.
  const limits = baseLimits({ minWidth: 60, maxWidth: 600 });
  const nearEdge = baseStart({ x: area.right - titleBarReach, width: 200 });
  assertFits(nearEdge, limits);
  const shrunk = pull(nearEdge, "e", -1000, 0, limits);
  assert.deepEqual(shrunk, { x: 924, y: 100, width: 60, height: 300 });
  assertFits(shrunk, limits);

  // Narrow window near the right edge still uses area.right - x as its ceiling.
  const narrow = baseStart({ x: 944, y: 100, width: 50, height: 300 });
  const narrowLimits = baseLimits({ minWidth: 40, maxWidth: 600 });
  const narrowGrow = pull(narrow, "e", 1000, 0, narrowLimits);
  assert.deepEqual(narrowGrow, { x: 944, y: 100, width: 80, height: 300 });
  assertFits(narrowGrow, narrowLimits);

  // Hanging past the left edge uses the full area.left rule for the east width floor.
  const leftHanging = baseStart({ x: -100 });
  const leftShrink = pull(leftHanging, "e", -1000, 0, limits);
  assert.deepEqual(leftShrink, { x: -100, y: 100, width: 200, height: 300 });
  assertFits(leftShrink, limits);

  // Hanging past the right edge uses the full area.right rule for the west width floor.
  const rightHanging = baseStart({ x: 800 });
  const rightShrink = pull(rightHanging, "w", 1000, 0, limits);
  assert.deepEqual(rightShrink, { x: 924, y: 100, width: 276, height: 300 });
  assertFits(rightShrink, limits);

  // Hanging past the bottom edge uses the full area.bottom - titleBarHeight rule for the north floor.
  const bottomHanging = baseStart({ y: 700 });
  const northShrink = pull(bottomHanging, "n", 0, 1000, limits);
  assert.deepEqual(northShrink, { x: 100, y: 748, width: 400, height: 252 });
  assertFits(northShrink, limits);
});

test("omitted maxWidth/maxHeight behave as the area size", () => {
  const omitted = baseLimits();
  const explicit = baseLimits({ maxWidth: area.right - area.left, maxHeight: area.bottom - area.top });
  const starts = [baseStart(), baseStart({ x: -100 }), baseStart({ x: 800 }), baseStart({ y: 700 })];
  const pulls = [
    [-1000, 0],
    [1000, 0],
    [0, -1000],
    [0, 1000],
    [1000, -1000],
    [-1000, 1000],
  ];
  for (const start of starts) {
    for (const handle of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
      for (const [dx, dy] of pulls) {
        assert.deepEqual(
          pull(start, handle, dx, dy, omitted),
          pull(start, handle, dx, dy, explicit),
          `${handle} ${dx},${dy} ${JSON.stringify(start)}`,
        );
      }
    }
  }
});

test("an inverted range resolves to its low limit, as clampWindowPlace does", () => {
  // Area narrower than minWidth.
  const narrowArea = { left: 0, top: 0, right: 80, bottom: 600 };
  const narrowLimits = baseLimits({ area: narrowArea, minWidth: 200 });
  const narrowStart = baseStart({ x: 0, y: 100, width: 200, height: 200 });
  const wide = pull(narrowStart, "e", 50, 0, narrowLimits);
  assert.equal(wide.width, 200);
  assert.equal(wide.x, 0);
  assert.equal(wide.height, 200);

  // Area shorter than the title bar allowance: height range inverts.
  const shortArea = { left: 0, top: 10, right: 800, bottom: 20 };
  const shortLimits = baseLimits({
    area: shortArea,
    minWidth: 100,
    minHeight: 50,
    titleBarHeight: 20,
  });
  const shortStart = baseStart({ x: 100, y: 10, width: 400, height: 100 });

  const n = pull(shortStart, "n", 0, 0, shortLimits);
  assert.deepEqual(n, shortStart); // zero delta still returns start exactly
  const nPull = pull(shortStart, "n", 0, 30, shortLimits);
  const expectedLow = Math.max(50, 110 - (20 - 20)); // bottom - (area.bottom - titleBarHeight) = 110
  assert.equal(expectedLow, 110);
  assert.equal(nPull.height, expectedLow);
  assert.equal(nPull.y, 110 - expectedLow);
  assert.equal(nPull.x, 100);
  assert.equal(nPull.width, 400);

  const sPull = pull(shortStart, "s", 0, 20, shortLimits);
  assert.equal(sPull.height, 50);
  assert.equal(sPull.y, 10);

  // minHeight above the area height.
  const tallLimits = baseLimits({ area: { left: 0, top: 0, right: 800, bottom: 40 }, minHeight: 200 });
  const tallStart = baseStart({ x: 100, y: 0, width: 400, height: 40 });
  const sTall = pull(tallStart, "s", 0, 10, tallLimits);
  assert.equal(sTall.height, 200);
  assert.equal(sTall.y, 0);

  // An inverted range is deterministic: pulling further gives the same rect.
  assert.deepEqual(pull(narrowStart, "e", 500, 0, narrowLimits), wide);
  assert.deepEqual(pull(shortStart, "n", 0, 300, shortLimits), nPull);
});
