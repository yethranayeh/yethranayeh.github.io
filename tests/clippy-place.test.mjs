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
        HOME,
        HIM_SIZE,
        NEAR_HOME_PX,
        BUBBLE_GAP,
        BUBBLE_MARGIN,
        SMALL_STAGE_WIDTH,
        clampNumber,
        clampPlace,
        rectOfPlace,
        placeOfRect,
        nearHome,
        dragPlace,
        droppedPlace,
        dropIsHome,
        asidePlace,
        peekSide,
        chooseBubbleSide,
        besideBubbleWidth,
        bubbleBox,
        smallBubble,
        smallBubbleWidth,
        smallBubbleMaxHeight,
        freePlace,
        lookAt,
      } from "./src/features/Clippy/place.ts";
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
  HOME,
  HIM_SIZE,
  NEAR_HOME_PX,
  BUBBLE_GAP,
  BUBBLE_MARGIN,
  SMALL_STAGE_WIDTH,
  clampNumber,
  clampPlace,
  rectOfPlace,
  placeOfRect,
  nearHome,
  dragPlace,
  droppedPlace,
  dropIsHome,
  asidePlace,
  peekSide,
  chooseBubbleSide,
  besideBubbleWidth,
  bubbleBox,
  smallBubble,
  smallBubbleWidth,
  smallBubbleMaxHeight,
} = await import(url);

const DESKTOP = { x: 0, y: 0, w: 1440, h: 844 };
const SMALL = { x: 0, y: 0, w: 390, h: 788 };

test("constants: his size, home corner and bubble spacing", () => {
  assert.deepEqual(HIM_SIZE, { w: 124, h: 93 });
  assert.deepEqual(HOME, { right: 16, bottom: 16 });
  assert.equal(NEAR_HOME_PX, 24);
  assert.equal(BUBBLE_GAP, 12);
  assert.equal(BUBBLE_MARGIN, 4);
  assert.equal(SMALL_STAGE_WIDTH, 600);
});

test("clampNumber and clampPlace keep him inside the stage", () => {
  assert.equal(clampNumber(5, 0, 10), 5);
  assert.equal(clampNumber(-3, 0, 10), 0);
  assert.equal(clampNumber(12, 0, 10), 10);
  // 1440x844: right max 1316, bottom max 751.
  assert.deepEqual(clampPlace({ right: 2000, bottom: -5 }, DESKTOP), {
    right: 1316,
    bottom: 0,
  });
  // 300x200: right max 176, bottom max 107.
  assert.deepEqual(clampPlace({ right: 500, bottom: 400 }, { x: 0, y: 0, w: 300, h: 200 }), {
    right: 176,
    bottom: 107,
  });
  assert.deepEqual(clampPlace(HOME, DESKTOP), HOME);
  // Smaller than him: both answer 0, not negative.
  assert.deepEqual(clampPlace({ right: 50, bottom: 50 }, { x: 0, y: 0, w: 100, h: 50 }), {
    right: 0,
    bottom: 0,
  });
});

test("rectOfPlace and placeOfRect round-trip, with and without a stage offset", () => {
  const place = { right: 40, bottom: 70 };
  const rect = rectOfPlace(place, DESKTOP);
  assert.deepEqual(rect, { x: 1440 - 40 - 124, y: 844 - 70 - 93, w: 124, h: 93 });
  assert.deepEqual(rect, { x: 1276, y: 681, w: 124, h: 93 });
  assert.deepEqual(placeOfRect(rect, DESKTOP), place);
  // Home sits at x 1300, y 735 on 1440x844.
  assert.deepEqual(rectOfPlace(HOME, DESKTOP), { x: 1300, y: 735, w: 124, h: 93 });
  const offset = { x: 10, y: 20, w: 1440, h: 844 };
  const shifted = rectOfPlace(place, offset);
  assert.deepEqual(shifted, { x: 1286, y: 701, w: 124, h: 93 });
  assert.deepEqual(placeOfRect(shifted, offset), place);
  // Place on the small phone stage.
  assert.deepEqual(rectOfPlace(HOME, SMALL), { x: 390 - 16 - 124, y: 788 - 16 - 93, w: 124, h: 93 });
  assert.deepEqual(rectOfPlace(HOME, SMALL), { x: 250, y: 679, w: 124, h: 93 });
});

test("a stage below the navbar keeps him inside the sub-rect, never under it", () => {
  const stage = { x: 0, y: 56, w: 1440, h: 844 };
  // Drag past the top: bottom clamps to stage.h - him.h, so his top stays at stage.y.
  const top = rectOfPlace(clampPlace({ right: 2000, bottom: 9999 }, stage), stage);
  assert.deepEqual(top, { x: 0, y: 56, w: 124, h: 93 });
  // Drag past the bottom: bottom clamps to 0, so his bottom stays at stage.y + stage.h.
  const bottom = rectOfPlace(clampPlace({ right: -50, bottom: -500 }, stage), stage);
  assert.deepEqual(bottom, { x: 1316, y: 56 + 844 - 93, w: 124, h: 93 });
  const home = rectOfPlace(HOME, stage);
  assert.ok(home.y >= stage.y, "home sits below the navbar");
  assert.ok(home.y + home.h <= stage.y + stage.h, "home sits inside the stage");
});

test("dragPlace subtracts the pointer movement and clamps", () => {
  assert.deepEqual(dragPlace({ right: 100, bottom: 200 }, 30, -40, DESKTOP), {
    right: 70,
    bottom: 240,
  });
  // Moving left (dx negative) grows right; moving down (dy positive) shrinks bottom.
  assert.deepEqual(dragPlace({ right: 100, bottom: 200 }, -50, 60, DESKTOP), {
    right: 150,
    bottom: 140,
  });
  // Clamped on a 300x200 stage.
  assert.deepEqual(
    dragPlace({ right: 100, bottom: 100 }, -500, 100, { x: 0, y: 0, w: 300, h: 200 }),
    { right: 176, bottom: 0 },
  );
});

test("nearHome: the 24 px radius", () => {
  assert.equal(nearHome(HOME), true);
  assert.equal(nearHome({ right: 40, bottom: 16 }), true); // exactly 24 px
  assert.equal(nearHome({ right: 41, bottom: 16 }), false);
  assert.equal(nearHome({ right: 16, bottom: 40 }), true);
  assert.equal(nearHome({ right: 16, bottom: 41 }), false);
  assert.equal(nearHome({ right: 16 + 16, bottom: 16 + 12 }), true); // hypot 20
  assert.equal(nearHome({ right: 0, bottom: 0 }), true); // hypot(16,16) ~ 22.6
  assert.equal(nearHome({ right: 16 + 17, bottom: 16 + 17 }), false); // ~24.04
});

test("droppedPlace and dropIsHome", () => {
  assert.equal(droppedPlace({ right: 16, bottom: 16 }), null);
  assert.equal(droppedPlace({ right: 40, bottom: 16 }), null);
  assert.deepEqual(droppedPlace({ right: 46, bottom: 16 }), { right: 46, bottom: 16 });
  const spot = { right: 400, bottom: 300 };
  const dropped = droppedPlace(spot);
  assert.notEqual(dropped, spot);

  assert.equal(dropIsHome({ right: 16, bottom: 16 }, false), true);
  assert.equal(dropIsHome({ right: 16, bottom: 16 }, true), false);
  assert.equal(dropIsHome({ right: 400, bottom: 300 }, false), false);
  assert.equal(dropIsHome({ right: 400, bottom: 300 }, true), false);
});

test("asidePlace: home steps aside when covered and returns when free", () => {
  assert.deepEqual(asidePlace(null, [], DESKTOP), HOME);
  // A window covering home (home rect 1300..1424, 735..828).
  const cover = { x: 1200, y: 650, w: 300, h: 250 };
  assert.deepEqual(asidePlace(null, [cover], DESKTOP), { right: 16, bottom: 194 });
  // That free place is above the window, touching its top edge, and does not overlap it.
  const moved = rectOfPlace(asidePlace(null, [cover], DESKTOP), DESKTOP);
  assert.deepEqual(moved, { x: 1300, y: 557, w: 124, h: 93 });
  // Window gone: back home.
  assert.deepEqual(asidePlace(null, [], DESKTOP), HOME);
});

test("asidePlace: a visitor-placed spot never moves aside, only clamps on shrink", () => {
  const place = { right: 200, bottom: 300 };
  const cover = { x: 1000, y: 400, w: 400, h: 300 };
  // It is covered by the window (x 1116..1240, y 451..544) and stays there anyway.
  assert.deepEqual(asidePlace(place, [cover], DESKTOP), place);
  // On a phone stage 390x788: right max 266, bottom max 695.
  assert.deepEqual(asidePlace({ right: 400, bottom: 900 }, [], SMALL), {
    right: 266,
    bottom: 695,
  });
  assert.deepEqual(asidePlace({ right: 400, bottom: 900 }, [cover], SMALL), {
    right: 266,
    bottom: 695,
  });
});

test("peekSide: left edge for the left half, right otherwise", () => {
  // Home: x 1300, centre 1362 > 720.
  assert.equal(peekSide(HOME, DESKTOP), "right");
  // right 800: x 516, centre 578 < 720.
  assert.equal(peekSide({ right: 800, bottom: 100 }, DESKTOP), "left");
  // Centre exactly at 720: right 658 -> x 658, centre 720 -> "right".
  assert.equal(peekSide({ right: 658, bottom: 100 }, DESKTOP), "right");
  assert.equal(peekSide({ right: 659, bottom: 100 }, DESKTOP), "left");
  // Small stage: home centre 312 > 195.
  assert.equal(peekSide(HOME, SMALL), "right");
  assert.equal(peekSide({ right: 260, bottom: 16 }, SMALL), "left");
});

test("chooseBubbleSide: above, below, then beside toward the stage middle", () => {
  // Home y 735: above needs height <= 721.
  assert.equal(chooseBubbleSide(HOME, DESKTOP, 100), "above");
  assert.equal(chooseBubbleSide(HOME, DESKTOP, 721), "above");
  assert.equal(chooseBubbleSide(HOME, DESKTOP, 722), "left");
  // Top of the stage: bottom 695 -> y 56. Above needs height <= 42.
  const top = { right: 16, bottom: 695 };
  assert.equal(chooseBubbleSide(top, DESKTOP, 42), "above");
  assert.equal(chooseBubbleSide(top, DESKTOP, 50), "below");
  // Taller than the room above and below: beside, left when his centre is right of the middle.
  assert.equal(chooseBubbleSide(top, DESKTOP, 800), "left");
  // Left half (x 516, centre 578): right.
  assert.equal(chooseBubbleSide({ right: 800, bottom: 16 }, DESKTOP, 800), "right");
  // Small stage: home is right of the middle (312 > 195).
  assert.equal(chooseBubbleSide(HOME, SMALL, 700), "left");
  assert.equal(chooseBubbleSide({ right: 260, bottom: 16 }, SMALL, 700), "right");
});

test("besideBubbleWidth clamps to the room on that side", () => {
  // Home x 1300: left room 1300 - 12 - 4 = 1284; right room 1440 - 1300 - 124 - 16 = 0.
  assert.equal(besideBubbleWidth(HOME, DESKTOP, "left", 400), 400);
  assert.equal(besideBubbleWidth(HOME, DESKTOP, "left", 2000), 1284);
  assert.equal(besideBubbleWidth(HOME, DESKTOP, "right", 400), 0);
  // Left half at right 800: x 516. Right room 1440 - 516 - 124 - 16 = 784; left room 500.
  const left = { right: 800, bottom: 16 };
  assert.equal(besideBubbleWidth(left, DESKTOP, "right", 400), 400);
  assert.equal(besideBubbleWidth(left, DESKTOP, "right", 1000), 784);
  assert.equal(besideBubbleWidth(left, DESKTOP, "left", 600), 500);
  // Phone 390x788, home x 250: left room 234, right room 0.
  assert.equal(besideBubbleWidth(HOME, SMALL, "left", 400), 234);
  assert.equal(besideBubbleWidth(HOME, SMALL, "right", 400), 0);
});

test("bubbleBox: above keeps left and tail inside the bubble and stage", () => {
  // Home, above, width 300 height 100: left = 1300 + 124 - 4 - 300 = 1120; top = 735 - 12 - 100.
  assert.deepEqual(
    bubbleBox({ spot: HOME, stage: DESKTOP, side: "above", width: 300, height: 100 }),
    { side: "above", left: 1120, top: 623, width: 300, tail: 232 },
  );
  // Left-half spot (x 516, centre 578), width 1000: left clamps to max 1440 - 1000 - 4 = 436.
  const clamped = bubbleBox({
    spot: { right: 800, bottom: 16 },
    stage: DESKTOP,
    side: "above",
    width: 1000,
    height: 100,
  });
  assert.equal(clamped.left, 436);
  assert.equal(clamped.top, 623);
  assert.equal(clamped.tail, 578 - 436 - 10);
  // Tail lower clamp: right half, width 60 -> tail floor 6.
  const lowTail = bubbleBox({
    spot: HOME,
    stage: DESKTOP,
    side: "above",
    width: 60,
    height: 50,
  });
  assert.equal(lowTail.left, 1360);
  assert.equal(lowTail.tail, 6);
  // Tail upper clamp: left half, width 50 -> tail cap width - 30 = 20.
  const highTail = bubbleBox({
    spot: { right: 800, bottom: 16 },
    stage: DESKTOP,
    side: "above",
    width: 50,
    height: 50,
  });
  assert.equal(highTail.left, 520);
  assert.equal(highTail.tail, 20);
});

test("bubbleBox: below and beside positioning and clamps", () => {
  // Top spot (y 56), below, width 300 height 50: top = 56 + 93 + 12 = 161.
  assert.deepEqual(
    bubbleBox({
      spot: { right: 16, bottom: 695 },
      stage: DESKTOP,
      side: "below",
      width: 300,
      height: 50,
    }),
    { side: "below", left: 1120, top: 161, width: 300, tail: 232 },
  );
  // Beside left at home, width 300 height 200:
  // left 1300 - 12 - 300 = 988; top clamp min 735 + 46.5 - 100 = 681.5 vs max 844 - 200 - 2 = 642.
  const besideLeft = bubbleBox({
    spot: HOME,
    stage: DESKTOP,
    side: "left",
    width: 300,
    height: 200,
  });
  assert.deepEqual(besideLeft, {
    side: "left",
    left: 988,
    top: 642,
    width: 300,
    tail: 735 + 46.5 - 642 - 10,
  });
  // Beside right from the left half (x 516, y 735), width 300 height 100:
  // left 516 + 124 + 12 = 652; top 735 + 46.5 - 50 = 731.5; tail = 781.5 - 731.5 - 10 = 40.
  const besideRight = bubbleBox({
    spot: { right: 800, bottom: 16 },
    stage: DESKTOP,
    side: "right",
    width: 300,
    height: 100,
  });
  assert.equal(besideRight.left, 652);
  assert.equal(besideRight.top, 731.5);
  assert.equal(besideRight.tail, 40);
  // Short bubble beside, no vertical clamp: top = 735 + 46.5 - 5 = 776.5.
  const short = bubbleBox({
    spot: { right: 800, bottom: 16 },
    stage: DESKTOP,
    side: "right",
    width: 300,
    height: 10,
  });
  assert.equal(short.top, 776.5);
});

test("smallBubble layout: under 600 px wide, width w - 12, height floor(h / 3)", () => {
  assert.equal(smallBubble(SMALL), true);
  assert.equal(smallBubble({ w: 599 }), true);
  assert.equal(smallBubble({ w: 600 }), false);
  assert.equal(smallBubble({ w: 1440 }), false);
  assert.equal(smallBubbleWidth(SMALL), 378);
  assert.equal(smallBubbleWidth({ w: 1440 }), 1428);
  assert.equal(smallBubbleMaxHeight(SMALL), 262);
  assert.equal(smallBubbleMaxHeight({ h: 844 }), 281);
});
