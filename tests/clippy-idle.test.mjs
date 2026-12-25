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
        IDLE_TIMES,
        LOOKS,
        lookAt,
        chooseSmallSign,
        smallDelay,
        bigDelay,
        bigAtMost,
        STILL_HOLD_BIG,
        movedEnough,
        BIG_DAY,
        BIG_NIGHT,
        chooseBigMovement,
      } from "./src/features/Clippy/idle.ts";
      export { animations } from "./src/features/Clippy/frameData.ts";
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
  IDLE_TIMES,
  LOOKS,
  lookAt,
  chooseSmallSign,
  smallDelay,
  bigDelay,
  bigAtMost,
  STILL_HOLD_BIG,
  movedEnough,
  BIG_DAY,
  BIG_NIGHT,
  chooseBigMovement,
  animations,
} = await import(url);

// Seeded Park-Miller generator, as in clippy-player.test.mjs.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const HIM = { x: 1300, y: 791, w: 124, h: 93 };
// His centre: (1362, 837.5).
const point = (x, y) => ({ x, y, w: 0, h: 0 });

test("lookAt: the eight directions from him map to the matching Look names", () => {
  assert.equal(lookAt(HIM, point(1600, 837.5)), "LookRight");
  assert.equal(lookAt(HIM, point(1600, 1200)), "LookDownRight");
  assert.equal(lookAt(HIM, point(1362, 1200)), "LookDown");
  assert.equal(lookAt(HIM, point(1000, 1200)), "LookDownLeft");
  assert.equal(lookAt(HIM, point(800, 837.5)), "LookLeft");
  assert.equal(lookAt(HIM, point(1000, 400)), "LookUpLeft");
  assert.equal(lookAt(HIM, point(1362, 300)), "LookUp");
  assert.equal(lookAt(HIM, point(1600, 500)), "LookUpRight");
});

test("lookAt: a rect aims at its centre, not its corner", () => {
  assert.equal(lookAt(HIM, { x: 1500, y: 790, w: 100, h: 95 }), "LookRight");
  assert.equal(lookAt(HIM, { x: 1362, y: 1000, w: 0, h: 100 }), "LookDown");
});

test("lookAt: screen corners of 1440x900", () => {
  assert.equal(lookAt(HIM, point(0, 0)), "LookUpLeft");
  assert.equal(lookAt(HIM, point(1440, 0)), "LookUp");
  assert.equal(lookAt(HIM, point(0, 900)), "LookLeft");
  assert.equal(lookAt(HIM, point(1440, 900)), "LookDownRight");
});

test("lookAt: centre-relative targets and the look at his own centre", () => {
  const cx = HIM.x + HIM.w / 2;
  const cy = HIM.y + HIM.h / 2;
  // A target centred on him has dx = dy = 0: atan2(0, 0) = 0, so LookRight.
  assert.equal(lookAt(HIM, point(cx, cy)), "LookRight");
  // The same rect centred on him, and one centred on him with width/height.
  assert.equal(lookAt(HIM, { x: cx - 50, y: cy - 50, w: 100, h: 100 }), "LookRight");
  // Centre-relative offsets at each of the eight angles.
  const r = 100;
  const around = [
    [r, 0, "LookRight"],
    [r, r, "LookDownRight"],
    [0, r, "LookDown"],
    [-r, r, "LookDownLeft"],
    [-r, 0, "LookLeft"],
    [-r, -r, "LookUpLeft"],
    [0, -r, "LookUp"],
    [r, -r, "LookUpRight"],
  ];
  for (const [dx, dy, name] of around) {
    assert.equal(lookAt(HIM, point(cx + dx, cy + dy)), name, `${dx},${dy}`);
  }
});

test("chooseSmallSign: a window wins over the pointer", () => {
  const r = chooseSmallSign({
    random: () => 0,
    him: HIM,
    pointer: { x: 800, y: 837.5 },
    window: { x: 1500, y: 837.5, w: 0, h: 0 },
  });
  assert.deepEqual(r, { kind: "glance", animation: "LookRight", reason: "window" });
});

test("chooseSmallSign: pointer only gives reason pointer, looking toward it", () => {
  const r = chooseSmallSign({
    random: () => 0,
    him: HIM,
    pointer: { x: 1000, y: 400 },
  });
  assert.deepEqual(r, {
    kind: "glance",
    animation: lookAt(HIM, point(1000, 400)),
    reason: "pointer",
  });
  assert.equal(r.animation, "LookUpLeft");
});

test("chooseSmallSign: no reason with a low random gives a random look", () => {
  let calls = 0;
  const r = chooseSmallSign({
    random: () => (calls++ === 0 ? 0 : 0.5),
    him: HIM,
  });
  assert.equal(r.kind, "glance");
  assert.equal(r.reason, "random");
  assert.ok(LOOKS.includes(r.animation));
  assert.equal(r.animation, LOOKS[Math.floor(0.5 * LOOKS.length)]);
});

test("chooseSmallSign: a fixed random above the share gives IdleEyeBrowRaise", () => {
  // 0.5 is above glanceWithReason (0.35) and above glanceWithoutReason (0.12).
  for (const args of [
    { him: HIM, window: { x: 1500, y: 837.5, w: 0, h: 0 } },
    { him: HIM, pointer: { x: 1000, y: 400 } },
    { him: HIM },
  ]) {
    const r = chooseSmallSign({ random: () => 0.5, ...args });
    assert.deepEqual(r, { kind: "brow", animation: "IdleEyeBrowRaise" });
  }
});

test("chooseSmallSign: seeded share is near the configured glance shares, brow most frequent", () => {
  const draws = 2000;
  const window = { x: 1500, y: 837.5, w: 0, h: 0 };
  const pointer = { x: 1000, y: 400 };

  // With a reason.
  {
    const random = seeded(3);
    const counts = {};
    let glances = 0;
    for (let i = 0; i < draws; i++) {
      const r = chooseSmallSign({ random, him: HIM, window });
      counts[r.animation] = (counts[r.animation] ?? 0) + 1;
      if (r.kind === "glance") {
        glances++;
        assert.equal(r.reason, "window");
      } else {
        assert.deepEqual(r, { kind: "brow", animation: "IdleEyeBrowRaise" });
      }
    }
    const share = glances / draws;
    assert.ok(
      Math.abs(share - IDLE_TIMES.glanceWithReason) < 0.05,
      `reason share ${share} near ${IDLE_TIMES.glanceWithReason}`,
    );
    assert.ok(share < 0.5);
    assert.ok(counts.IdleEyeBrowRaise > counts.LookRight, "brow beats the only glance with a window");
    for (const [name, n] of Object.entries(counts)) {
      if (name !== "IdleEyeBrowRaise") assert.ok(counts.IdleEyeBrowRaise > n, name);
    }
  }

  // Pointer as the reason.
  {
    const random = seeded(11);
    let glances = 0;
    for (let i = 0; i < draws; i++) {
      const r = chooseSmallSign({ random, him: HIM, pointer });
      if (r.kind === "glance") {
        glances++;
        assert.equal(r.reason, "pointer");
        assert.equal(r.animation, "LookUpLeft");
      }
    }
    const share = glances / draws;
    assert.ok(
      Math.abs(share - IDLE_TIMES.glanceWithReason) < 0.05,
      `pointer share ${share} near ${IDLE_TIMES.glanceWithReason}`,
    );
  }

  // Without a reason.
  {
    const random = seeded(17);
    const counts = {};
    let glances = 0;
    for (let i = 0; i < draws; i++) {
      const r = chooseSmallSign({ random, him: HIM });
      counts[r.animation] = (counts[r.animation] ?? 0) + 1;
      if (r.kind === "glance") {
        glances++;
        assert.equal(r.reason, "random");
        assert.ok(LOOKS.includes(r.animation));
      } else {
        assert.deepEqual(r, { kind: "brow", animation: "IdleEyeBrowRaise" });
      }
    }
    const share = glances / draws;
    assert.ok(
      Math.abs(share - IDLE_TIMES.glanceWithoutReason) < 0.04,
      `random share ${share} near ${IDLE_TIMES.glanceWithoutReason}`,
    );
    assert.ok(share < 0.5);
    for (const [name, n] of Object.entries(counts)) {
      if (name !== "IdleEyeBrowRaise") assert.ok(counts.IdleEyeBrowRaise > n, name);
    }
  }
});

test("smallDelay: min and max with first, and quiet multiplies by quietFactor", () => {
  assert.equal(smallDelay(() => 0, false, true), IDLE_TIMES.firstSmallMin);
  assert.equal(smallDelay(() => 1, false, true), IDLE_TIMES.firstSmallMax);
  assert.equal(smallDelay(() => 0, false), IDLE_TIMES.smallMin);
  assert.equal(smallDelay(() => 1, false), IDLE_TIMES.smallMax);
  assert.equal(smallDelay(() => 0.5, false, true), 4500);
  const quietFirst0 = smallDelay(() => 0, true, true);
  const quietFirst1 = smallDelay(() => 1, true, true);
  assert.equal(quietFirst0, 6000);
  assert.equal(quietFirst1, 12000);
  assert.equal(quietFirst0, IDLE_TIMES.firstSmallMin * IDLE_TIMES.quietFactor);
  assert.equal(quietFirst1, IDLE_TIMES.firstSmallMax * IDLE_TIMES.quietFactor);
  assert.equal(smallDelay(() => 0, true), 6000);
  assert.equal(smallDelay(() => 1, true), 12000);
  assert.equal(IDLE_TIMES.quietFactor, 2);
});

test("bigDelay: 20000 to 35000", () => {
  assert.equal(bigDelay(() => 0), 20000);
  assert.equal(bigDelay(() => 1), 35000);
  assert.equal(bigDelay(() => 0.5), 27500);
  const random = seeded(5);
  for (let i = 0; i < 500; i++) {
    const d = bigDelay(random);
    assert.ok(d >= 20000 && d <= 35000, String(d));
  }
});

test("movedEnough: the 150 px threshold", () => {
  assert.equal(movedEnough(0), false);
  assert.equal(movedEnough(149), false);
  assert.equal(movedEnough(149.9), false);
  assert.equal(movedEnough(150), true);
  assert.equal(movedEnough(151), true);
  assert.equal(IDLE_TIMES.pointerMovePx, 150);
});

test("bigAtMost: self-branching movements end early, the rest keep bigAtMost", () => {
  for (const name of STILL_HOLD_BIG) {
    assert.equal(bigAtMost(name), IDLE_TIMES.stillHoldAtMost, name);
    assert.ok(bigAtMost(name) <= 7000, name);
  }
  for (const name of ["IdleHeadScratch", "IdleAtom", "IdleSnooze"]) {
    assert.equal(bigAtMost(name), IDLE_TIMES.bigAtMost, name);
  }
  for (const name of [...BIG_DAY, ...BIG_NIGHT]) {
    assert.ok(bigAtMost(name) > 0, name);
  }
});

test("chooseBigMovement: never repeats last, day and night lists, excludes looks and brow", () => {
  const allBig = new Set([...BIG_DAY, ...BIG_NIGHT]);
  for (const name of LOOKS) assert.ok(!allBig.has(name), name + " is not a big movement");
  assert.ok(!allBig.has("IdleEyeBrowRaise"));

  for (const night of [false, true]) {
    const list = night ? BIG_NIGHT : BIG_DAY;
    const allowed = new Set(list);
    const lasts = [null, ...new Set(list), "LookLeft", "IdleEyeBrowRaise", "IdleAtom"];
    for (const last of lasts) {
      for (const seed of [3, 17, 12345]) {
        const random = seeded(seed);
        for (let i = 0; i < 400; i++) {
          const pick = chooseBigMovement({ random, night, last });
          assert.ok(allowed.has(pick), `${pick} in ${night ? "BIG_NIGHT" : "BIG_DAY"}`);
          assert.notEqual(pick, last);
          if (night) assert.ok(BIG_NIGHT.includes(pick));
          else assert.ok(BIG_DAY.includes(pick));
        }
      }
    }
  }
});

test("every animation name used by idle.ts exists in frameData animations", () => {
  for (const name of [...LOOKS, "IdleEyeBrowRaise", ...BIG_DAY, ...BIG_NIGHT]) {
    assert.ok(Object.hasOwn(animations, name), name + " is in animations");
  }
});
