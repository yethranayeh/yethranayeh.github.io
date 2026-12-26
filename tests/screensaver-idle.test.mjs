// Automatic screensaver timing: the wait, reading/playback inhibition, hidden tab, resume messages.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/features/ScreenSaver/idle.ts";
      export { createStore } from "jotai";
      export {
        automaticScreensaverInhibitedAtom,
        startAutomaticScreensaverAtom,
        isScreensaverActiveAtom,
      } from "./src/stores/screensaver.atom.ts";
      export {
        winampPlaybackStatusAtom,
        winampPreventsScreensaverAtom,
      } from "./src/stores/winamp.atom.ts";
      export { playingVideoCountAtom, setVideoPlayingAtom } from "./src/stores/videoPlayback.atom.ts";
      export { RESUME_ORIGIN } from "./src/features/Clippy/resumeCopy.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  SCREENSAVER_IDLE_WAIT_MS,
  SCREENSAVER_HIDDEN_WAIT_MS,
  IDLE_ACTIVITY_EVENTS,
  listenForActivity,
  createIdleScheduler,
  isReadingResume,
  isResumeActivityMessage,
  RESUME_ORIGIN,
  createStore,
  automaticScreensaverInhibitedAtom,
  startAutomaticScreensaverAtom,
  isScreensaverActiveAtom,
  winampPlaybackStatusAtom,
  winampPreventsScreensaverAtom,
  playingVideoCountAtom,
  setVideoPlayingAtom,
} = await import(url);

function createClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    schedule(callback, delay) {
      const id = nextId++;
      timers.set(id, { callback, at: now + delay });
      return id;
    },
    cancel(id) {
      timers.delete(id);
    },
    tick(ms) {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const [id, timer] of timers) {
          if (timer.at <= target && (!next || timer.at < next.timer.at)) next = { id, timer };
        }
        if (!next) break;
        timers.delete(next.id);
        now = next.timer.at;
        next.timer.callback();
      }
      now = target;
    },
  };
}

function setup(options = {}) {
  const clock = createClock();
  const state = {
    hidden: options.hidden ?? false,
    reading: options.reading ?? false,
    playback: options.playback ?? false,
    starts: 0,
  };
  const scheduler = createIdleScheduler({
    start: () => {
      state.starts += 1;
    },
    isHidden: () => state.hidden,
    isReadingInhibited: () => state.reading,
    isPlaybackInhibited: () => state.playback,
    schedule: clock.schedule,
    cancel: clock.cancel,
  });
  return { clock, state, scheduler };
}

test("every activity event is registered on the capture phase and removed with capture", () => {
  const expected = [
    "mousemove",
    "keydown",
    "mousedown",
    "touchstart",
    "scroll",
    "wheel",
    "touchmove",
    "pointermove",
  ];
  for (const event of expected) {
    assert.ok(IDLE_ACTIVITY_EVENTS.includes(event), event + " is an activity event");
  }
  const added = [];
  const removed = [];
  const target = {
    addEventListener: (type, listener, options) => added.push({ type, listener, options }),
    removeEventListener: (type, listener, options) => removed.push({ type, listener, options }),
  };
  const onActivity = () => {};
  const stop = listenForActivity(target, onActivity);
  assert.equal(added.length, expected.length);
  for (const event of expected) {
    const entry = added.find((item) => item.type === event);
    assert.ok(entry, event + " was added");
    assert.equal(entry.listener, onActivity);
    assert.deepEqual(entry.options, { capture: true, passive: true }, event);
  }
  stop();
  assert.equal(removed.length, expected.length);
  for (const event of expected) {
    const entry = removed.find((item) => item.type === event);
    assert.ok(entry, event + " was removed");
    assert.deepEqual(entry.options, { capture: true }, event + " removal keeps capture");
  }
});

test("activity resets the wait and 60 seconds of quiet starts the screensaver", () => {
  assert.equal(SCREENSAVER_IDLE_WAIT_MS, 60_000);
  assert.equal(SCREENSAVER_HIDDEN_WAIT_MS, 10_000);

  const quiet = setup();
  quiet.clock.tick(59_999);
  assert.equal(quiet.state.starts, 0);
  quiet.clock.tick(1);
  assert.equal(quiet.state.starts, 1);

  const active = setup();
  active.clock.tick(30_000);
  active.scheduler.activity();
  active.clock.tick(59_999);
  assert.equal(active.state.starts, 0, "activity pushed the wait out");
  active.clock.tick(1);
  assert.equal(active.state.starts, 1);
});

test("reading Resume or focusing an iframe blocks the automatic start past the wait", () => {
  assert.equal(isReadingResume({ iframeFocused: true, activeWindowId: null }), true);
  assert.equal(isReadingResume({ iframeFocused: false, activeWindowId: "resume" }), true);
  assert.equal(isReadingResume({ iframeFocused: false, activeWindowId: "notepad" }), false);
  assert.equal(isReadingResume({ iframeFocused: false, activeWindowId: null }), false);

  const reading = setup({ reading: true });
  reading.clock.tick(60_000);
  assert.equal(reading.state.starts, 0);
  reading.clock.tick(60_000);
  assert.equal(reading.state.starts, 0);
  reading.state.reading = false;
  reading.scheduler.activity();
  reading.clock.tick(60_000);
  assert.equal(reading.state.starts, 1);
});

test("Winamp playing with the preference on inhibits the screensaver, stopped allows it", () => {
  const store = createStore();
  store.set(winampPreventsScreensaverAtom, true);
  store.set(winampPlaybackStatusAtom, "playing");
  assert.equal(store.get(automaticScreensaverInhibitedAtom), true);
  store.set(startAutomaticScreensaverAtom);
  assert.equal(store.get(isScreensaverActiveAtom), false);

  store.set(winampPlaybackStatusAtom, "stopped");
  assert.equal(store.get(automaticScreensaverInhibitedAtom), false);
  store.set(startAutomaticScreensaverAtom);
  assert.equal(store.get(isScreensaverActiveAtom), true);

  const off = createStore();
  off.set(winampPreventsScreensaverAtom, false);
  off.set(winampPlaybackStatusAtom, "playing");
  assert.equal(off.get(automaticScreensaverInhibitedAtom), false);

  const clock = createClock();
  let starts = 0;
  const scheduler = createIdleScheduler({
    start: () => (starts += 1),
    isHidden: () => false,
    isReadingInhibited: () => false,
    isPlaybackInhibited: () => store.get(automaticScreensaverInhibitedAtom),
    schedule: clock.schedule,
    cancel: clock.cancel,
  });
  store.set(winampPlaybackStatusAtom, "playing");
  scheduler.activity();
  clock.tick(120_000);
  assert.equal(starts, 0, "playing Winamp keeps the screensaver away");
  store.set(winampPlaybackStatusAtom, "stopped");
  scheduler.activity();
  clock.tick(60_000);
  assert.equal(starts, 1);
});

test("a playing video inhibits the screensaver through its own atom", () => {
  const store = createStore();
  assert.equal(store.get(playingVideoCountAtom), 0);
  assert.equal(store.get(automaticScreensaverInhibitedAtom), false);

  store.set(setVideoPlayingAtom, true);
  assert.equal(store.get(playingVideoCountAtom), 1);
  assert.equal(store.get(automaticScreensaverInhibitedAtom), true);
  store.set(startAutomaticScreensaverAtom);
  assert.equal(store.get(isScreensaverActiveAtom), false);

  store.set(setVideoPlayingAtom, true);
  assert.equal(store.get(playingVideoCountAtom), 2);
  store.set(setVideoPlayingAtom, false);
  assert.equal(store.get(playingVideoCountAtom), 1);
  assert.equal(store.get(automaticScreensaverInhibitedAtom), true);

  store.set(setVideoPlayingAtom, false);
  assert.equal(store.get(playingVideoCountAtom), 0);
  assert.equal(store.get(automaticScreensaverInhibitedAtom), false);
  store.set(setVideoPlayingAtom, false);
  assert.equal(store.get(playingVideoCountAtom), 0, "the count never goes below zero");
  store.set(startAutomaticScreensaverAtom);
  assert.equal(store.get(isScreensaverActiveAtom), true);

  const clock = createClock();
  let starts = 0;
  const scheduler = createIdleScheduler({
    start: () => (starts += 1),
    isHidden: () => false,
    isReadingInhibited: () => false,
    isPlaybackInhibited: () => store.get(automaticScreensaverInhibitedAtom),
    schedule: clock.schedule,
    cancel: clock.cancel,
  });
  store.set(setVideoPlayingAtom, true);
  scheduler.activity();
  clock.tick(120_000);
  assert.equal(starts, 0, "a playing video keeps the screensaver away");
  store.set(setVideoPlayingAtom, false);
  scheduler.activity();
  clock.tick(60_000);
  assert.equal(starts, 1);
});

test("a hidden tab starts after 10 seconds and returning before then restarts the 1-minute wait", () => {
  const short = setup({ hidden: true });
  short.clock.tick(9_000);
  assert.equal(short.state.starts, 0);
  short.clock.tick(1_000);
  assert.equal(short.state.starts, 1);

  const back = setup({ hidden: true });
  back.clock.tick(9_000);
  assert.equal(back.state.starts, 0);
  back.state.hidden = false;
  back.scheduler.visibilityChanged();
  back.clock.tick(59_999);
  assert.equal(back.state.starts, 0, "coming back cancels the hidden start");
  back.clock.tick(1);
  assert.equal(back.state.starts, 1);

  const reading = setup({ hidden: true, reading: true });
  reading.clock.tick(10_000);
  assert.equal(reading.state.starts, 1, "reading Resume does not block the hidden start");

  const playback = setup({ hidden: true, playback: true });
  playback.clock.tick(10_000);
  assert.equal(playback.state.starts, 0, "playback still blocks the hidden start");
  playback.clock.tick(60_000);
  assert.equal(playback.state.starts, 0);
  playback.state.playback = false;
  playback.clock.tick(10_000);
  assert.equal(playback.state.starts, 1);
});

test("resume messages are accepted only from the resume iframe, origin and shape", () => {
  const good = [
    { type: "resume-scroll" },
    { type: "resume-copy", part: "agents" },
    { type: "resume-copy", part: "" },
    { type: "resume-scroll", extra: 1 },
  ];
  for (const data of good) {
    assert.equal(
      isResumeActivityMessage({ origin: RESUME_ORIGIN, sourceMatches: true, data }),
      true,
      JSON.stringify(data),
    );
  }

  for (const origin of [
    "http://resume.aktasalper.com",
    "https://resume.aktasalper.com/",
    "https://resume.aktasalper.com.evil.example",
    "https://www.aktasalper.com",
    "null",
    "",
  ]) {
    assert.equal(
      isResumeActivityMessage({
        origin,
        sourceMatches: true,
        data: { type: "resume-scroll" },
      }),
      false,
      origin,
    );
  }

  assert.equal(
    isResumeActivityMessage({
      origin: RESUME_ORIGIN,
      sourceMatches: false,
      data: { type: "resume-scroll" },
    }),
    false,
  );

  const bad = [
    null,
    undefined,
    "resume-scroll",
    42,
    true,
    [],
    ["resume-scroll"],
    {},
    { type: "other" },
    { type: "resume-copy" },
    { type: "resume-copy", part: 7 },
    { type: "resume-copy", part: null },
    { type: "resume-copy", part: ["agents"] },
    { type: 1 },
  ];
  for (const data of bad) {
    assert.equal(
      isResumeActivityMessage({ origin: RESUME_ORIGIN, sourceMatches: true, data }),
      false,
      String(JSON.stringify(data)),
    );
  }
});

test("an accepted resume message counts as activity and resets the wait", () => {
  const { clock, state, scheduler } = setup();
  clock.tick(30_000);
  const data = { type: "resume-scroll" };
  assert.equal(
    isResumeActivityMessage({ origin: RESUME_ORIGIN, sourceMatches: true, data }),
    true,
  );
  scheduler.activity();
  clock.tick(59_999);
  assert.equal(state.starts, 0);
  clock.tick(1);
  assert.equal(state.starts, 1);
});
