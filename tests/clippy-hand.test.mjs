import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export {
        HAND,
        newHand,
        strokeHand,
        resting,
        isDrag,
        isMousePointer,
        hoverSeconds,
        iconHoverReport,
        canLift,
        longCarryDue,
      } from "./src/features/Clippy/hand.ts";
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
  HAND,
  newHand,
  strokeHand,
  resting,
  isDrag,
  isMousePointer,
  hoverSeconds,
  iconHoverReport,
  canLift,
  longCarryDue,
} = await import(url);

test("HAND constants", () => {
  assert.deepEqual(HAND, {
    restMs: 5000,
    restSeconds: 5,
    hoverMs: 3000,
    hoverSeconds: 3,
    strokeStepPx: 3,
    petWayPx: 400,
    petTurns: 5,
    dragThresholdPx: 5,
    touchDragThresholdPx: 14,
    quickTapMs: 200,
    quickTapPx: 28,
    longCarryMs: 8000,
  });
});

test("a finger may roll while it taps, a mouse may not", () => {
  assert.equal(isDrag("mouse", 5, 50), false);
  assert.equal(isDrag("mouse", 6, 50), true);
  assert.equal(isDrag("pen", 6, 50), true);
  assert.equal(isDrag("touch", 25, 120), false, "a quick, untidy tap");
  assert.equal(isDrag("touch", 29, 120), true, "a quick swipe is a drag");
  assert.equal(isDrag("touch", 14, 400), false);
  assert.equal(isDrag("touch", 15, 400), true);
});

test("newHand starts on, not done, at the pointer", () => {
  assert.deepEqual(newHand(100, 20, 30), {
    on: true,
    done: false,
    since: 100,
    x: 20,
    y: 30,
    way: 0,
    dir: 0,
    turns: 0,
  });
});

test("strokeHand ignores steps under 3 px and leaves the hand unchanged", () => {
  const hand = newHand(0, 100, 100);
  const under = strokeHand(hand, 500, 102, 100);
  assert.equal(under.hand, hand);
  assert.equal(under.pet, false);
  const underDiag = strokeHand(hand, 500, 102, 102); // hypot ~2.83 < 3
  assert.equal(underDiag.hand, hand);
  assert.equal(hand.way, 0);
  // Exactly 3 px counts.
  const atThree = strokeHand(hand, 500, 103, 100);
  assert.equal(atThree.pet, false);
  assert.equal(atThree.hand.way, 3);
  assert.equal(atThree.hand.x, 103);
  assert.equal(atThree.hand.y, 100);
  assert.equal(atThree.hand.since, 500);
  assert.equal(atThree.hand.dir, 1);
  assert.equal(atThree.hand.turns, 1);
  assert.equal(hand.way, 0, "original hand is not mutated");
});

test("strokeHand counts direction changes along the dominant axis", () => {
  let hand = newHand(0, 0, 0);
  hand = strokeHand(hand, 100, 10, 0).hand;
  assert.equal(hand.turns, 1);
  assert.equal(hand.dir, 1);
  // Same direction: no new turn.
  hand = strokeHand(hand, 200, 25, 0).hand;
  assert.equal(hand.turns, 1);
  assert.equal(hand.dir, 1);
  assert.equal(hand.way, 25);
  // Down has the same sign as right: still no new turn.
  hand = strokeHand(hand, 300, 25, 20).hand;
  assert.equal(hand.turns, 1);
  assert.equal(hand.dir, 1);
  assert.equal(hand.way, 45);
  // Up is -1: a new turn.
  hand = strokeHand(hand, 400, 25, 10).hand;
  assert.equal(hand.turns, 2);
  assert.equal(hand.dir, -1);
  assert.equal(hand.way, 55);
  // Left is also -1: not a new turn.
  hand = strokeHand(hand, 500, 10, 10).hand;
  assert.equal(hand.turns, 2);
  assert.equal(hand.dir, -1);
  assert.equal(hand.way, 70);
});

test("strokeHand pets after more than 400 px and 5 turns", () => {
  let hand = newHand(0, 0, 0);
  const points = [100, 0, 100, 0, 100]; // 5 strokes of 100 px each
  for (let i = 0; i < points.length; i++) {
    const r = strokeHand(hand, (i + 1) * 100, points[i], 0);
    hand = r.hand;
    assert.equal(hand.way, (i + 1) * 100);
    assert.equal(hand.turns, i + 1);
    if (i < 4) {
      assert.equal(r.pet, false, `no pet on stroke ${i + 1}`);
      assert.equal(hand.done, false);
    } else {
      assert.equal(r.pet, true, "pet on the fifth stroke");
      assert.equal(hand.done, true);
      assert.equal(hand.way, 500);
      assert.equal(hand.turns, 5);
    }
  }
  // Done: further strokes are ignored.
  const after = strokeHand(hand, 1000, 0, 0);
  assert.equal(after.hand, hand);
  assert.equal(after.pet, false);
});

test("strokeHand does not pet when a bubble is open, and pets once it closes", () => {
  let hand = newHand(0, 0, 0);
  const points = [100, 0, 100, 0, 100];
  for (let i = 0; i < points.length; i++) {
    const r = strokeHand(hand, (i + 1) * 100, points[i], 0, true);
    assert.equal(r.pet, false, `bubble open on stroke ${i + 1}`);
    hand = r.hand;
  }
  assert.equal(hand.way, 500);
  assert.equal(hand.turns, 5);
  assert.equal(hand.done, false);
  // The next stroke with the bubble closed meets the conditions.
  const r = strokeHand(hand, 600, 0, 0, false);
  assert.equal(r.pet, true);
  assert.equal(r.hand.done, true);
});

test("strokeHand needs both over 400 px and 5 turns", () => {
  // Many turns but little distance: back and forth 10 px.
  let hand = newHand(0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const r = strokeHand(hand, i * 10, i % 2 === 0 ? 10 : 0, 0);
    assert.equal(r.pet, false);
    hand = r.hand;
  }
  assert.ok(hand.way <= 400);
  // Distance over 400 px but only 2 turns.
  hand = newHand(0, 0, 0);
  let r = strokeHand(hand, 100, 300, 0);
  hand = r.hand;
  r = strokeHand(hand, 200, 0, 0);
  hand = r.hand;
  r = strokeHand(hand, 300, 300, 0);
  assert.equal(r.pet, false);
  assert.equal(r.hand.way, 900);
  assert.equal(r.hand.turns, 3);
  // Off or done hands are ignored.
  assert.equal(strokeHand({ ...newHand(0, 0, 0), on: false }, 100, 50, 0).pet, false);
  assert.equal(strokeHand({ ...newHand(0, 0, 0), done: true }, 100, 50, 0).pet, false);
});

test("resting is true at 5 seconds exactly when nothing holds him back", () => {
  const hand = newHand(0, 50, 50);
  const clear = { pressing: false, bubbleOpen: false, away: false };
  assert.equal(resting(hand, 4999, clear), false);
  assert.equal(resting(hand, 5000, clear), true);
  assert.equal(resting(hand, 6000, clear), true);
  for (const key of ["pressing", "bubbleOpen", "away"]) {
    assert.equal(resting(hand, 5000, { ...clear, [key]: true }), false, key);
  }
  assert.equal(resting({ ...hand, on: false }, 5000, clear), false);
  assert.equal(resting({ ...hand, done: true }, 5000, clear), false);
  // A stroke resets the clock.
  const stroked = strokeHand(hand, 3000, 70, 50).hand;
  assert.equal(resting(stroked, 7999, clear), false);
  assert.equal(resting(stroked, 8000, clear), true);
});

test("isMousePointer accepts only mouse", () => {
  assert.equal(isMousePointer("mouse"), true);
  assert.equal(isMousePointer("touch"), false);
  assert.equal(isMousePointer("pen"), false);
  assert.equal(isMousePointer(""), false);
});

test("hoverSeconds rounds and iconHoverReport reports from 3 seconds", () => {
  assert.equal(hoverSeconds(1000, 1000), 0);
  assert.equal(hoverSeconds(1000, 2600), 2);
  assert.equal(hoverSeconds(1000, 4000), 3);
  assert.equal(hoverSeconds(1000, 4500), 4);
  assert.equal(iconHoverReport(0, 2499), null);
  assert.equal(iconHoverReport(0, 2500), 3);
  assert.equal(iconHoverReport(0, 2999), 3);
  assert.equal(iconHoverReport(0, 3200), 3);
  assert.equal(iconHoverReport(0, 3500), 4);
  assert.equal(iconHoverReport(1000, 3499), null);
  assert.equal(iconHoverReport(1000, 3500), 3);
});

test("canLift refuses while away or in GoodBye/Greeting/Hide/Show", () => {
  for (const name of ["GoodBye", "Greeting", "Hide", "Show"]) {
    assert.equal(canLift(false, name), false, name);
    assert.equal(canLift(true, name), false, name);
  }
  for (const name of [null, undefined, "Idle", "GetAttention", "LookLeft"]) {
    assert.equal(canLift(false, name), true, String(name));
    assert.equal(canLift(true, name), false, String(name));
  }
});

test("longCarryDue after 8 seconds only when not asked and no bubble", () => {
  assert.equal(longCarryDue(1000, 8999, false, false), false);
  assert.equal(longCarryDue(1000, 9000, false, false), true);
  assert.equal(longCarryDue(1000, 10000, false, false), true);
  assert.equal(longCarryDue(1000, 9000, true, false), false);
  assert.equal(longCarryDue(1000, 9000, false, true), false);
  assert.equal(longCarryDue(1000, 9000, true, true), false);
});
