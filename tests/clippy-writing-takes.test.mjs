import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { ClippyPlayer, PRIORITY } from "./src/features/Clippy/player.ts";
      export {
        writingTakePaths,
        writingTakeNames,
        buildWritingTake,
        writingTakes,
        clippySet,
        isWritingTake,
        pickWritingTake,
        writingIsActive,
      } from "./src/features/Clippy/writingTakes.ts";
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
const {
  ClippyPlayer,
  PRIORITY,
  writingTakePaths,
  writingTakeNames,
  buildWritingTake,
  writingTakes,
  clippySet,
  isWritingTake,
  pickWritingTake,
  writingIsActive,
  frame,
  sheets,
  animations,
} = await import(url);

const source = animations.Writing;
const totalOf = (name) =>
  writingTakePaths[name].reduce((sum, index) => sum + source.frames[index].duration, 0);

function advance(t, milliseconds) {
  for (let elapsed = 0; elapsed < milliseconds; elapsed += 20) t.mock.timers.tick(20);
}

test("the six takes follow valid source paths and reuse the Writing sheet", () => {
  assert.equal(writingTakeNames.length, 6);
  assert.equal(Object.keys(animations).length, 43);
  assert.equal(Object.keys(clippySet.animations).length, 49);
  assert.equal(clippySet.animations.Writing, animations.Writing);
  assert.equal(clippySet.sheets, sheets);
  assert.equal(clippySet.frame, frame);

  const expectedDurations = {
    Writing_Reverse: 5400,
    Writing_Direct: 5300,
    Writing_Turn: 5500,
    Writing_TwoPasses: 5500,
    Writing_Hold: 5900,
    Writing_Short: 5300,
  };

  for (const name of writingTakeNames) {
    const path = writingTakePaths[name];
    assert.equal(path[0], 0, name + " starts at frame 0");
    assert.equal(path.at(-1), 60, name + " ends at frame 60");
    assert.equal(totalOf(name), expectedDurations[name], name + " duration");

    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i];
      const to = path[i + 1];
      const frame = source.frames[from];
      const branch = frame.branching?.branches.some((entry) => entry.frameIndex === to) ?? false;
      const exit = frame.exitBranch === to;
      assert.ok(to === from + 1 || branch || exit, `${name}: ${from} -> ${to}`);
    }

    const take = writingTakes[name];
    assert.equal(take.sheet, "Writing");
    assert.equal(take.frames.length, path.length);
    take.frames.forEach((frame, position) => {
      const original = source.frames[path[position]];
      assert.equal(frame.cell, original.cell);
      assert.equal(frame.duration, original.duration);
      assert.equal(Object.hasOwn(frame, "branching"), false);
    });
    assert.ok(isWritingTake(name));
    assert.equal(clippySet.animations[name], take);
  }
  assert.equal(isWritingTake("Writing"), false);
  assert.equal(isWritingTake("Wave"), false);

  const built = buildWritingTake(source, writingTakePaths.Writing_Hold);
  assert.deepEqual(built, writingTakes.Writing_Hold);
});

test("leaving during the held frame 28 skips the rest of the hold", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const name = "Writing_Hold";
  const path = writingTakePaths[name];
  const firstHold = path.indexOf(28);
  assert.ok(firstHold > 0);
  assert.equal(path[firstHold + 1], 28);
  assert.equal(path[firstHold + 2], 28);
  assert.equal(path[firstHold + 3], 28);
  assert.equal(writingTakes[name].frames[firstHold].exitBranch, firstHold + 4);
  assert.equal(Object.hasOwn(writingTakes[name].frames[firstHold + 3], "exitBranch"), false);

  const visited = [];
  let ended = false;
  const player = new ClippyPlayer({
    draw() {},
    set: clippySet,
    random: () => {
      throw new Error("random should not be called");
    },
    onFrame: (animation, frame) => {
      if (animation === name) visited.push(path[frame]);
    },
  });
  player.play(name, {
    priority: PRIORITY.idle,
    patient: true,
    atMost: Infinity,
    onEnd: () => {
      ended = true;
    },
  });
  const beforeHold = path
    .slice(0, firstHold)
    .reduce((sum, index) => sum + source.frames[index].duration, 0);
  advance(t, beforeHold);
  assert.equal(visited.at(-1), 28);
  assert.equal(visited.filter((index) => index === 28).length, 1);

  player.leave();
  for (let i = 0; i < 500 && !ended; i++) t.mock.timers.tick(20);
  assert.ok(ended, name + " ended after leaving");
  assert.equal(visited.filter((index) => index === 28).length, 1, "no more frame 28");
  assert.deepEqual(visited.slice(firstHold + 1), [29, 30, 55, 56, 57, 58, 59, 60]);
});

test("every take plays to its end in exactly its duration without random", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const name of writingTakeNames) {
    const path = writingTakePaths[name];
    const expectedDuration = totalOf(name);
    const seen = [];
    let ended = false;
    let finished = false;
    const player = new ClippyPlayer({
      draw() {},
      set: clippySet,
      random: () => {
        throw new Error("random should not be called");
      },
      onFrame: (animation, frame, total) => {
        if (animation === name) seen.push([frame, total]);
      },
    });
    player.play(name, {
      priority: PRIORITY.idle,
      patient: true,
      atMost: Infinity,
      onEnd: (whole) => {
        ended = true;
        finished = whole;
      },
    });
    let elapsed = 0;
    while (!ended && elapsed < expectedDuration + 1000) {
      t.mock.timers.tick(10);
      elapsed += 10;
    }
    assert.ok(ended, name + " ended");
    assert.equal(finished, true);
    assert.equal(elapsed, expectedDuration, name + " exact duration");
    assert.deepEqual(
      seen,
      path.map((_, index) => [index, path.length]),
      name + " played every flattened frame in order",
    );
  }
});

test("leaving at any frame of any take ends in the rest pose", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const name of writingTakeNames) {
    const path = writingTakePaths[name];
    for (let position = 0; position < path.length; position++) {
      let ended = false;
      const drawn = [];
      const seen = [];
      const player = new ClippyPlayer({
        draw: (animation, cell) => drawn.push([animation, cell]),
        set: clippySet,
        random: () => {
          throw new Error("random should not be called");
        },
        onFrame: (animation, frame, total) => seen.push([animation, frame, total]),
      });
      player.play(name, {
        priority: PRIORITY.idle,
        patient: true,
        atMost: Infinity,
        onEnd: () => {
          ended = true;
        },
      });
      if (position > 0) {
        const until = path
          .slice(0, position)
          .reduce((sum, index) => sum + source.frames[index].duration, 0);
        advance(t, until);
      }
      assert.equal(player.current?.frame, position, `${name} at frame ${position}`);
      player.leave();
      for (let i = 0; i < 1000 && !ended; i++) t.mock.timers.tick(20);
      assert.ok(ended, `${name} ended after leaving at ${position}`);
      assert.equal(player.current, null);
      assert.deepEqual(drawn.at(-1), ["RestPose", 0], `${name} ends in RestPose at ${position}`);
      assert.equal(seen.at(-1)[0], "RestPose", `${name} onFrame ends RestPose at ${position}`);
    }
  }
});

test("the picker has equal choices and never repeats back to back", () => {
  const names = writingTakeNames;
  names.forEach((name, index) => {
    assert.equal(
      pickWritingTake(() => (index + 0.5) / names.length, null),
      name,
    );
  });

  for (const previous of names) {
    const choices = names.filter((name) => name !== previous);
    choices.forEach((name, index) => {
      assert.equal(
        pickWritingTake(() => (index + 0.5) / choices.length, previous),
        name,
      );
    });
  }

  let previous = null;
  for (let i = 0; i < 40; i++) {
    const next = pickWritingTake(() => 0, previous);
    assert.notEqual(next, previous);
    assert.ok(names.includes(next));
    previous = next;
  }
  assert.equal(
    pickWritingTake(() => 0.999999, null),
    names.at(-1),
  );
  assert.equal(
    pickWritingTake(() => 0.999999, names[0]),
    names.at(-1),
  );
});

test("a second note skips while Writing or a take is playing or queued", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const playNote = (player, previous) => {
    if (writingIsActive(player)) return previous;
    const animation = pickWritingTake(() => 0, previous);
    player.play(animation, { priority: PRIORITY.idle, patient: true, atMost: Infinity });
    return animation;
  };

  const playing = new ClippyPlayer({
    draw() {},
    set: clippySet,
    random: () => 0.5,
  });
  playing.play("Writing_Reverse", {
    priority: PRIORITY.idle,
    patient: true,
    atMost: Infinity,
  });
  assert.equal(writingIsActive(playing), true);
  const beforePlaying = playing.queue.length;
  playNote(playing, null);
  assert.equal(playing.queue.length, beforePlaying, "second note adds nothing while playing");

  const queued = new ClippyPlayer({
    draw() {},
    set: clippySet,
    random: () => 0.5,
  });
  queued.play("IdleEyeBrowRaise", { priority: PRIORITY.idle });
  const firstPick = playNote(queued, null);
  assert.ok(isWritingTake(firstPick));
  assert.equal(queued.queue.length, 1);
  assert.equal(queued.queue[0].name, firstPick);
  assert.equal(writingIsActive(queued), true);

  const before = queued.queue.length;
  playNote(queued, firstPick);
  assert.equal(queued.queue.length, before, "second note adds nothing to the queue");

  const plain = new ClippyPlayer({ draw() {}, set: clippySet, random: () => 0.5 });
  plain.play("Writing", { priority: PRIORITY.idle });
  assert.equal(writingIsActive(plain), true);
});
