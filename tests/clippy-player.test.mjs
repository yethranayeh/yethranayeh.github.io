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
      export { ClippyPlayer } from "./src/features/Clippy/player.ts";
      export { frame, sheets, animations } from "./src/features/Clippy/frameData.ts";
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
const { ClippyPlayer, frame, sheets, animations } = await import(url);
const SET = { frame, sheets, animations };

test("the frame data is complete and matches the sheets in public/clippy", () => {
  const names = Object.keys(animations);
  assert.equal(names.length, 43);
  assert.ok(names.includes("RestPose"));
  for (const name of names) {
    assert.ok(animations[name].frames.length > 0, name + " has frames");
    assert.ok(Object.hasOwn(sheets, animations[name].sheet), name + "'s sheet is in sheets");
  }
  const sheetNames = Object.keys(sheets);
  assert.equal(sheetNames.length, 39);
  const dir = path.join(root, "public/clippy");
  const files = new Set(fs.readdirSync(dir));
  for (const name of sheetNames) {
    assert.ok(files.has(name + ".webp"), name + ".webp is in public/clippy");
  }
});

test("every animation starts and ends in RestPose and leaves soon when asked", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const set = SET;
  const names = Object.keys(set.animations);
  assert.equal(names.length, 43);
  let s = 3;
  const random = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (const name of names)
    for (const interruptAt of [Infinity, 500, 2000]) {
      let place,
        ended = false,
        spent = 0;
      const p = new ClippyPlayer({
        draw: (_, cell) => (place = cell),
        set,
        random,
        away: name === "Greeting" || name === "Show",
      });
      p.play(name, { onEnd: () => (ended = true) });
      while (!ended && spent < 60000) {
        if (spent === interruptAt) p.leave();
        t.mock.timers.tick(10);
        spent += 10;
      }
      assert.ok(ended, name + " ends");
      if (interruptAt < Infinity)
        assert.ok(spent - interruptAt < 6500, name + " left after " + (spent - interruptAt));
      assert.deepEqual(place, name === "GoodBye" || name === "Hide" ? null : 0, name);
    }
});

test("a remark cuts an idle movement at once, but never a ride or the headphones", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const set = SET;
  const make = (away = false) => {
    const seen = [];
    return {
      seen,
      p: new ClippyPlayer({
        draw() {},
        set,
        random: () => 0.99,
        away,
        onFrame: (n) => seen.push(n),
      }),
    };
  };
  const idle = make();
  idle.p.play("IdleAtom", { priority: 0 });
  t.mock.timers.tick(500);
  idle.p.play("Wave", { cut: true });
  assert.equal(idle.seen.at(-1), "Wave", "in the same moment");
  const smooth = make();
  smooth.p.play("IdleAtom", { priority: 0 });
  t.mock.timers.tick(500);
  smooth.p.play("Wave");
  assert.equal(smooth.seen.at(-1), "IdleAtom", "without hurry he finishes");
  for (const name of ["GoodBye", "Greeting", "Hearing_1"]) {
    const w = make(name === "Greeting");
    let ended = null;
    w.p.play(name, {
      onEnd: (whole) => (ended = whole),
      hold: name === "Hearing_1",
    });
    t.mock.timers.tick(300);
    if (name === "Hearing_1") w.p.release(name);
    w.p.play("Wave", { cut: true });
    assert.equal(w.seen.at(-1), name);
    assert.equal(w.p.pose("GetAttention", 7), false);
    for (let i = 0; i < 900 && ended === null; i++) t.mock.timers.tick(10);
    assert.equal(ended, true, name + " played to its end");
  }
  const held = make();
  assert.ok(held.p.pose("GetAttention", 7));
  t.mock.timers.tick(20000);
  assert.equal(held.seen.at(-1), "GetAttention");
  held.p.leave();
  assert.equal(held.seen.at(-1), "RestPose");
});

test("a sheet that is not there yet: he finishes what he does, then the new animation starts", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const have = new Set(["IdleSideToSide", "RestPose"]),
    asked = {},
    seen = [];
  const sheets = {
    has: (n) => have.has(n),
    load: (n, done) => {
      asked[n] = (ok = true) => {
        if (ok) have.add(n);
        done(ok);
      };
    },
  };
  const make = (away = false) =>
    new ClippyPlayer({
      draw() {},
      set: SET,
      sheets,
      random: () => 0.99,
      away,
      onFrame: (n) => seen.push(n),
    });
  const p = make();
  p.play("IdleSideToSide", { priority: 0 });
  t.mock.timers.tick(500);
  p.play("Wave", { cut: true });
  t.mock.timers.tick(200);
  assert.equal(seen.at(-1), "IdleSideToSide");
  asked.Wave();
  assert.equal(seen.at(-1), "Wave");
  p.play("Print", { cut: true });
  t.mock.timers.tick(5000);
  asked.Print();
  assert.notEqual(seen.at(-1), "Print", "too late for a small movement");
  let ended = null;
  const r = make(true);
  r.play("Greeting", { priority: 2, onEnd: (x) => (ended = x) });
  assert.equal(seen.at(-1), "away");
  asked.Greeting(false);
  assert.equal(ended, false);
  assert.equal(r.away, false, "he is there even if the picture is missing");
  const d = make();
  d.pose("GetAttention", 7);
  d.unpose();
  asked.GetAttention();
  t.mock.timers.tick(100);
  assert.equal(d.current, null, "dropped before the picture came");
});

test("asleep he stays down until he wakes; with headphones on he only looks aside", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const at = [],
    p = new ClippyPlayer({
      draw() {},
      set: SET,
      random: () => 0.99,
      onFrame: (n, i) => at.push([n, i]),
    });
  p.play("IdleSnooze", { hold: true });
  for (let i = 0; i < 500; i++) t.mock.timers.tick(20);
  at.length = 0;
  for (let i = 0; i < 3000; i++) t.mock.timers.tick(20);
  assert.ok(at.length > 100 && at.every(([n, i]) => n === "IdleSnooze" && i >= 20 && i <= 81));
  p.release("IdleSnooze");
  for (let i = 0; i < 300; i++) t.mock.timers.tick(20);
  assert.equal(p.current, null);
  p.play("Hearing_1", { hold: true });
  for (let i = 0; i < 100; i++) t.mock.timers.tick(20);
  assert.ok(p.lookAside());
  assert.deepEqual(at.at(-1), ["Hearing_1", 21]);
  t.mock.timers.tick(5000);
  assert.equal(at.at(-1)[0], "Hearing_1");
});
