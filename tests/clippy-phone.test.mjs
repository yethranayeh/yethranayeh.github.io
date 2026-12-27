import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export {
        PHONE_MAX_WIDTH,
        EDGE_FREE_PX,
        LEAN,
        LEAN_OUTLINE,
        LEAN_LOOKS,
        leanExtent,
        WIDE_PX,
        LEAN_AWAY_PX,
        leanPose,
        PHONE_TIMES,
        placeForFreeBelow,
        windowRoom,
        DOCK,
        DOCK_CHROME_PX,
        dockFieldHeight,
        dockHeight,
        dockFitsAt360,
        resumeScrollReportMs,
      } from "./src/features/Clippy/phone.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  PHONE_MAX_WIDTH,
  EDGE_FREE_PX,
  LEAN,
  LEAN_OUTLINE,
  LEAN_LOOKS,
  leanExtent,
  WIDE_PX,
  LEAN_AWAY_PX,
  leanPose,
  PHONE_TIMES,
  placeForFreeBelow,
  windowRoom,
  DOCK,
  DOCK_CHROME_PX,
  dockFieldHeight,
  dockHeight,
  dockFitsAt360,
  resumeScrollReportMs,
} = await import(url);

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test("constants: phone width, edge room, lean settings and outline", () => {
  assert.equal(PHONE_MAX_WIDTH, 768);
  assert.equal(EDGE_FREE_PX, 93);
  assert.deepEqual(LEAN, { angle: 35, tuckedAngle: 40, visiblePercent: 80, edge: 13 });
  assert.equal(LEAN_OUTLINE.length, 25);
  assert.deepEqual(LEAN_OUTLINE[0], [-17, -16]);
  assert.deepEqual(LEAN_OUTLINE[24], [-17, -12]);
  assert.equal(LEAN_AWAY_PX, 52);
  assert.deepEqual(PHONE_TIMES, {
    duck: 120,
    nothing: 120,
    pop: 250,
    overshoot: 6,
    gap: 4,
    settle: 600,
    scrollReport: 200,
    back: 200,
  });
  assert.equal(resumeScrollReportMs, PHONE_TIMES.scrollReport);
  assert.deepEqual(DOCK, { figureWidth: 94, minField: 86, step: 4, gap: 4 });
  assert.equal(DOCK_CHROME_PX, 6);
});

test("LEAN_LOOKS: every look cell is inside the 31-cell sprite", () => {
  assert.ok(LEAN_LOOKS.length > 0);
  for (const [cell, ms] of LEAN_LOOKS) {
    assert.ok(Number.isInteger(cell) && cell >= 0 && cell < 31, `cell ${cell}`);
    assert.ok(ms > 0);
  }
});

test("leanExtent: rotated outline at 35 and 40 degrees", () => {
  const e35 = leanExtent(35);
  const e40 = leanExtent(40);
  // Every outline point stays inside its rotated extent.
  const a = (35 * Math.PI) / 180;
  let left = Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const [u, v] of LEAN_OUTLINE) {
    const x = u * Math.cos(a) + v * Math.sin(a);
    const y = v * Math.cos(a) - u * Math.sin(a);
    left = Math.min(left, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  assert.ok(close(e35.left, left));
  assert.ok(close(e35.top, top));
  assert.ok(close(e35.bottom, bottom));
  // A larger tilt rotates the outline: its left and bottom change and its height shrinks.
  assert.notEqual(e40.left, e35.left);
  assert.notEqual(e40.bottom, e35.bottom);
  assert.ok(e40.bottom - e40.top < e35.bottom - e35.top + 5);
  // WIDE_PX is what shows past the edge at 35 degrees.
  assert.ok(close(WIDE_PX, LEAN.edge - e35.left));
  assert.ok(WIDE_PX > 0);
});

test("leanPose: out at the edge, tucked shows the same px at any angle, away to the right", () => {
  const out = leanPose("out");
  assert.deepEqual(out, { x: 0, y: 0, angle: 35 });
  const away = leanPose("away");
  assert.deepEqual(away, { x: 52, y: 0, angle: 35 });
  assert.ok(away.x > 0);

  const rest = leanExtent(35);
  for (const angle of [35, 40, 25, 60]) {
    const p = leanPose("tucked", angle);
    assert.equal(p.angle, angle);
    const e = leanExtent(angle);
    // Protrusion past the edge: edge - extent.left - x = 80 % of WIDE_PX.
    assert.ok(close(LEAN.edge - e.left - p.x, (WIDE_PX * 80) / 100), `angle ${angle}`);
    // Bottom stays aligned with the leaning-out bottom.
    assert.ok(close(p.y + e.bottom, rest.bottom), `angle ${angle}`);
  }
  // Default tucked angle is LEAN.tuckedAngle.
  assert.deepEqual(leanPose("tucked"), leanPose("tucked", LEAN.tuckedAngle));
});

test("placeForFreeBelow: edge below 93 px, stand at 93 and above", () => {
  assert.equal(placeForFreeBelow(0), "edge");
  assert.equal(placeForFreeBelow(92), "edge");
  assert.equal(placeForFreeBelow(93), "stand");
  assert.equal(placeForFreeBelow(94), "stand");
});

test("windowRoom: full and short windows, with and without dock and safe area", () => {
  const base = { viewportH: 640, top: 56 };
  // Full window, no dock: the whole room below the navbar.
  assert.equal(
    windowRoom({ ...base, safeBottom: 34, dockH: null, full: true }),
    640 - 56,
  );
  // Full window with dock: dock height plus the 4 px gap.
  assert.equal(windowRoom({ ...base, safeBottom: 34, dockH: 200, full: true }), 640 - 56 - 204);
  // Short window, no dock: keeps 93 px plus the safe area free below it.
  assert.equal(windowRoom({ ...base, safeBottom: 34, dockH: null, full: false }), 640 - 56 - 127);
  assert.equal(windowRoom({ ...base, safeBottom: 0, dockH: null, full: false }), 640 - 56 - 93);
  // Short window with a dock higher than the footer room: gives way by the dock.
  assert.equal(windowRoom({ ...base, safeBottom: 34, dockH: 150, full: false }), 640 - 56 - 154);
  // Short window with a small dock: still keeps the footer room.
  assert.equal(windowRoom({ ...base, safeBottom: 34, dockH: 100, full: false }), 640 - 56 - 127);
});

test("dockFieldHeight: at least 86, then up in 4 px steps from 86", () => {
  assert.equal(dockFieldHeight(0), 86);
  assert.equal(dockFieldHeight(50), 86);
  assert.equal(dockFieldHeight(86), 86);
  assert.equal(dockFieldHeight(87), 90);
  assert.equal(dockFieldHeight(90), 90);
  assert.equal(dockFieldHeight(91), 94);
  assert.equal(dockFieldHeight(158), 158);
});

test("dockHeight adds chrome and the bottom safe area", () => {
  assert.equal(dockHeight(86, 0), 92);
  assert.equal(dockHeight(86, 34), 126);
  assert.equal(dockHeight(140, 24), 140 + 6 + 24);
  assert.equal(dockHeight(140, 24, 10), 140 + 6 + 24 + 10);
});

test("dockFitsAt360: the longest German remark fits in the narrow dock", () => {
  const json = JSON.parse(fs.readFileSync(path.join(root, "src/i18n/de/clippy.json"), "utf8"));
  let longest = "";
  const walk = (node, underLines) => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item, underLines);
      return;
    }
    if (!node || typeof node !== "object") {
      if (underLines && typeof node === "string") {
        const text = node.replace(/\*/g, "");
        if (text.length > longest.length) longest = text;
      }
      return;
    }
    for (const [key, value] of Object.entries(node)) walk(value, underLines || key === "lines");
  };
  walk(json, false);
  assert.ok(longest.length > 100, `longest remark found (${longest.length})`);
  assert.equal(dockFitsAt360(longest.length, 3), true);
  assert.equal(dockFitsAt360(2000, 3), false);
});
