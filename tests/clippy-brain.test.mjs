// Clippy's brain, tested through the TypeScript modules.
// Every expected sentence is read from src/i18n/<lang>/clippy.json and filled here; only ids,
// dates, numbers, keys and other data are fixed. The wording can change freely.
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
        createBrain,
        CHATTINESS,
        temper,
        KEY,
        LIMIT,
        RULES,
        KINDS,
      } from "./src/features/Clippy/brain.ts";
      export { createWords } from "./src/features/Clippy/words.ts";
      export { LINES, PARTS } from "./src/features/Clippy/lines.ts";
      export { describeCopy } from "./src/features/Clippy/copied.ts";
      export { freePlace, lookAt } from "./src/features/Clippy/place.ts";
      export { clippyData, clippyNames } from "./src/features/Clippy/data.ts";
      export { cDriveRoot } from "./src/features/ComputerWindow/cDrive.ts";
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
  createBrain,
  CHATTINESS,
  temper,
  KEY,
  LIMIT,
  RULES,
  KINDS,
  createWords,
  LINES,
  PARTS,
  describeCopy,
  freePlace,
  lookAt,
  clippyData,
  clippyNames,
  cDriveRoot,
} = await import(url);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const LANGS = ["en", "de", "tr"];
const TEXTS = Object.fromEntries(
  LANGS.map((l) => [l, readJson(`src/i18n/${l}/clippy.json`)]),
);
const LOCALES = { en: "en-GB", de: "de-DE", tr: "tr-TR" };
const DATA = clippyData;

// Independent copies of the formatting rules in words.ts, using Intl and the files directly.
const intl = (l, Ctor, options) => new Ctor(LOCALES[l], options);
function fmtDuration(l, ms) {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const minutes = Math.round(ms / 60000);
  const [n, unit] =
    seconds < 60
      ? [seconds, "second"]
      : minutes < 60
        ? [minutes, "minute"]
        : [Math.round(ms / 3600000), "hour"];
  return intl(l, Intl.NumberFormat, { style: "unit", unit, unitDisplay: "long" }).format(n);
}
const fmtClock = (l, t) =>
  intl(l, Intl.DateTimeFormat, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t);
const fmtDate = (l, t) => intl(l, Intl.DateTimeFormat, { dateStyle: "long" }).format(t);
const NAME_FACTS = [
  "window",
  "lastWindow",
  "first",
  "second",
  "icon",
  "where",
  "fileMenu",
  "copyDisk",
];

function fill(l, group, key, facts = {}) {
  // A key is a path into the nested texts, such as "resume.copied.agents".
  const template = key.split(".").reduce((tree, part) => tree?.[part], TEXTS[l][group]);
  assert.equal(typeof template, "string", `clippy.json has ${l}.${group}.${key}`);
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const v = facts[name];
    if (v === undefined || v === null || v === "") return "{" + name + "}";
    if (name === "what") return fill(l, group, v, facts);
    if (name === "duration" || name === "away") return fmtDuration(l, v);
    if (name === "time" || name === "lastTime") return fmtClock(l, v);
    if (NAME_FACTS.includes(name)) return clippyNames[l][v] ?? v;
    return typeof v === "number" ? intl(l, Intl.NumberFormat, {}).format(v) : String(v);
  });
}
const render = (group, key, facts = {}, l = "en") => fill(l, group, key, facts);

function logoFilesFromCDrive() {
  const folder = (entry, name) =>
    entry.children.find((e) => e.kind === "folder" && e.name === name);
  const logo = folder(folder(folder(cDriveRoot, "My Documents"), "Pictures"), "Logo");
  assert.ok(logo && logo.kind === "folder", "the Logo folder is on drive C:");
  return logo.children.filter((e) => e.kind === "file").map((e) => e.name);
}

const SECOND = 1000,
  MINUTE = 60 * SECOND,
  HOUR = 60 * MINUTE;
let lang = "en";
const words = createWords({ texts: TEXTS, names: clippyNames, lang: () => lang });
const inLanguage = (l, run) => {
  lang = l;
  try {
    return run();
  } finally {
    lang = "en";
  }
};

function setup({ at = new Date(2026, 5, 10, 14, 0), seed = 1, data = DATA, storage, chattiness } = {}) {
  let t = at.getTime(),
    s = seed;
  const map = new Map();
  storage ||= {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
  const random = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const brain = createBrain({
    now: () => t,
    random,
    storage,
    data,
    lines: LINES,
    words,
    describeCopy,
    chattiness,
  });
  const said = [];
  const keep = (todo) => {
    said.push(...todo.filter((x) => x.do === "say").map((x) => x.id));
    return todo;
  };
  return {
    brain,
    map,
    storage,
    said,
    // What the page does: a window that is opened comes on top, and he is there once the ride in is over.
    go(type, more) {
      if (type === "open") keep(brain.handle({ type: "top", what: more.what }));
      const todo = keep(brain.handle({ type, ...more }));
      return has(todo, "ride-in") ? todo.concat(keep(brain.handle({ type: "here" }))) : todo;
    },
    keys: () => brain.state().notes.map((n) => n[1]),
    count: (key) => brain.state().notes.filter((n) => n[1] === key).length,
    here: () => keep(brain.handle({ type: "here" })),
    wait(ms, step = SECOND) {
      const todo = [];
      for (let left = ms; left > 0; left -= step) {
        t += Math.min(step, left);
        todo.push(...keep(brain.tick()));
      }
      return todo;
    },
    jump(ms) {
      t += ms;
    },
    // Away and back, with everything closed.
    again(ms) {
      this.go("leave");
      t += ms;
      return this.go("arrive");
    },
    now: () => t,
  };
}
const say = (todo) => todo.find((x) => x.do === "say");
const has = (todo, what) => todo.some((x) => x.do === what);
const twoLogos = (c) => {
  c.go("open", { what: "logos" });
  return c.go("open", { what: "logos" });
};

test("memory constants: key, limit and the one setting", () => {
  assert.equal(KEY, "portfolio-clippy");
  assert.equal(LIMIT, 50 * 1024);
  assert.equal(CHATTINESS, 0.5);
});

function seeded(value) {
  const map = new Map([[KEY, JSON.stringify(value)]]);
  return {
    map,
    storage: {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    },
  };
}

test("memory version 4: a version 3 memory keeps its data and place, and saves as v4", () => {
  const place = { right: 10, bottom: 20 };
  const store = seeded({
    version: 3,
    visits: 4,
    lastSeen: 1000,
    opens: { resume: 2 },
    clicks: 7,
    place,
    notes: [[1000, "visit.back", {}]],
    firsts: ["resume"],
    resumeVisits: 1,
    session: { arrivedAt: 1000, opened: 1, order: ["resume"] },
  });
  const c = setup({ storage: store.storage });
  const state = c.brain.state();
  assert.equal(state.version, 4);
  assert.equal(state.visits, 4);
  assert.equal(state.clicks, 7);
  assert.deepEqual(state.opens, { resume: 2 });
  assert.deepEqual(state.place, place);
  assert.equal(state.notes.length, 1);
  assert.equal(state.notes[0][1], "visit.back");
  // The v3 session is merged with a fresh session.
  assert.equal(state.session.arrivedAt, 1000);
  assert.equal(state.session.opened, 1);
  assert.deepEqual(state.session.order, ["resume"]);
  assert.ok(Array.isArray(state.session.trail));
  assert.equal(state.session.greeted, false);
  assert.deepEqual(c.brain.place(), place);

  // The next save writes version 4.
  c.brain.handle({ type: "moved" });
  const saved = JSON.parse(store.map.get(KEY));
  assert.equal(saved.version, 4);
  assert.deepEqual(saved.place, place);
  assert.equal(saved.visits, 4);
  assert.equal(saved.notes.length, 1);
});

test("memory version 3 with a malformed place drops only the place", () => {
  const bad = [
    null,
    "corner",
    [10, 20],
    {},
    { right: 10 },
    { bottom: 20 },
    { right: "10", bottom: 20 },
    { right: 10, bottom: null },
  ];
  for (const place of bad) {
    const store = seeded({
      version: 3,
      visits: 2,
      place,
      notes: [[1000, "visit.firstTime", {}]],
      session: { arrivedAt: 500, opened: 3 },
    });
    const c = setup({ storage: store.storage });
    const state = c.brain.state();
    assert.equal(state.version, 4, JSON.stringify(place));
    assert.equal(state.place, null, JSON.stringify(place));
    assert.equal(state.visits, 2);
    assert.equal(state.notes.length, 1);
    assert.equal(state.session.arrivedAt, 500);
    assert.equal(state.session.opened, 3);
  }
});

test("memory version 2 and other versions still start fresh", () => {
  for (const version of [1, 2, 5, undefined]) {
    const store = seeded({
      version,
      visits: 9,
      place: { right: 10, bottom: 20 },
      notes: [[1000, "visit.back", {}]],
      session: { arrivedAt: 1000 },
    });
    const c = setup({ storage: store.storage });
    const state = c.brain.state();
    assert.equal(state.version, 4, String(version));
    assert.equal(state.visits, 0, String(version));
    assert.equal(state.place, null, String(version));
    assert.deepEqual(state.notes, [], String(version));
    assert.equal(state.session, null, String(version));
  }
});

test("icon names include the love-letter file from the menu texts", () => {
  for (const l of LANGS) {
    assert.equal(
      clippyNames[l].loveletter,
      readJson(`src/i18n/${l}/menu.json`).window.loveLetter,
      l,
    );
  }
});

test("day and night change the logo line, and the facts come from the data", () => {
  // The count and the glowing number come from the Logo folder on drive C:, not from literals.
  const logoFiles = logoFilesFromCDrive();
  assert.equal(DATA.count, logoFiles.length);
  assert.equal(DATA.glowing, logoFiles.indexOf("08-depth.png") + 1);

  const day = setup();
  day.go("arrive");
  const dayLine = say(twoLogos(day));
  assert.equal(dayLine.id, "logos");
  assert.equal(dayLine.text, render("lines", "logos.day", DATA));

  const nightData = { ...DATA, count: 16 };
  const night = setup({ at: new Date(2026, 5, 10, 1, 0), data: nightData });
  night.go("arrive");
  night.go("read");
  night.wait(3 * MINUTE);
  night.go("read");
  night.wait(5 * MINUTE);
  night.go("read");
  night.wait(5 * MINUTE);
  const nightLine = say(twoLogos(night));
  assert.equal(nightLine.id, "logos");
  assert.equal(nightLine.text, render("lines", "logos.night", nightData));
});

test("a line with a missing fact does not qualify", () => {
  const c = setup({ data: {} });
  c.go("arrive");
  assert.equal(say(twoLogos(c)), undefined);
});

test("a dismissed line never returns, not even months later", () => {
  const c = setup();
  c.go("arrive");
  assert.equal(say(twoLogos(c)).id, "logos");
  c.go("dismiss");
  for (let i = 0; i < 5; i++) {
    c.go("leave");
    c.jump(60 * 24 * HOUR);
    c.go("arrive");
    c.go("read");
    c.wait(3 * MINUTE);
    twoLogos(c);
    c.go("read");
  }
  assert.equal(c.said.filter((id) => id === "logos").length, 1);
});

test("dismissing only closes the bubble, however often", () => {
  const c = setup();
  c.go("arrive");
  assert.equal(say(twoLogos(c)).maySendAway, false, "nobody is annoyed yet");
  assert.ok(!has(c.go("dismiss"), "ride-out"));
  for (let i = 0; i < 4; i++) {
    assert.equal(say(c.go("click")).maySendAway, true, "the last bubble was dismissed");
    assert.ok(!has(c.go("dismiss"), "ride-out"));
  }
  assert.equal(c.brain.state().session.away, null);
  c.jump(6 * MINUTE);
  assert.equal(say(c.go("click")).maySendAway, false, "that was a while ago");
});

test("reading a line takes the button away again", () => {
  const c = setup();
  c.go("arrive");
  c.go("click");
  c.go("dismiss");
  assert.equal(say(c.go("click")).maySendAway, true);
  c.go("read");
  assert.equal(say(c.go("click")).maySendAway, false);
});

test("sent away: he leaves, returns once after a minute, then stays quiet until clicked", () => {
  const c = setup();
  c.go("arrive");
  twoLogos(c);
  assert.ok(!has(c.go("dismiss"), "ride-out"));
  c.go("click");
  assert.ok(has(c.go("send-away"), "ride-out"));
  assert.ok(!has(c.wait(55 * SECOND), "ride-in"));
  assert.ok(has(c.wait(10 * SECOND), "ride-in"));
  const returned = say(c.here());
  assert.equal(returned.id, "bikeRide.promise");
  assert.equal(returned.text, render("lines", "bikeRide.promise"));
  c.go("read");
  c.wait(5 * MINUTE);
  assert.equal(say(c.go("battery", { percent: 9 })), undefined);
  assert.equal(say(c.go("stare", { seconds: 5 })), undefined);
  assert.deepEqual(c.wait(3 * SECOND), [], "touching him does not break the promise, only a click does");
  assert.equal(say(c.go("click")).id, "clicked.duringPromise");
  c.go("dismiss");
  c.jump(3 * HOUR);
  c.go("lift");
  assert.ok(has(c.go("send-away"), "ride-out"));
  assert.ok(!has(c.wait(20 * MINUTE), "ride-in"), "only one return per visit");
  const notes = c.brain.notesText();
  const left = render("notes", "bikeRide.left");
  const cameBack = render("notes", "bikeRide.returned");
  assert.ok(notes.includes(left + "\n"), "the bike-out note stands on its own line");
  assert.ok(notes.includes(cameBack), "the bike-in note is there");
  assert.ok(notes.indexOf(left) < notes.indexOf(cameBack));
});

test("rule 11: the promise is spoken the first time ever, later he returns without words", () => {
  const c = setup();
  c.go("arrive");
  c.go("click");
  c.go("dismiss");
  c.go("lift");
  c.go("send-away");
  const back = c.wait(61 * SECOND).find((x) => x.do === "ride-in");
  assert.ok(back.peek, "he peeks around the edge first");
  assert.equal(say(c.here()).id, "bikeRide.promise");
  c.go("read");
  c.again(48 * HOUR);
  c.go("read");
  for (const kind of ["pet", "stare"]) {
    c.go(kind, { seconds: 5 });
    assert.ok(say(c.wait(3 * SECOND)));
    c.go(kind === "pet" ? "dismiss" : "send-away");
  }
  assert.ok(c.brain.state().session.away, "away again");
  assert.ok(has(c.wait(61 * SECOND), "ride-in"));
  assert.deepEqual(c.here().filter((x) => x.do === "say"), []);
  assert.deepEqual(c.wait(2 * MINUTE).filter((x) => x.do === "say"), []);
  assert.equal(c.said.filter((id) => id === "bikeRide.promise").length, 1);
});

test("he rides in on time, but does not talk to somebody who types", () => {
  const c = setup();
  c.go("arrive");
  c.go("click");
  c.go("dismiss");
  c.go("lift");
  c.go("send-away");
  c.wait(58 * SECOND);
  c.go("typing", { where: "terminal" });
  assert.ok(has(c.wait(4 * SECOND), "ride-in"));
  assert.equal(say(c.here()), undefined);
  assert.equal(say(c.wait(8 * SECOND)).id, "bikeRide.promise");
});

test("no line while they type, play, watch, listen or read, or while he rides in", () => {
  for (const [type, more] of [
    ["typing", { where: "terminal" }],
    ["busy", { what: "game", on: true }],
    ["busy", { what: "video", on: true }],
    ["music", { on: true }],
  ]) {
    const c = setup();
    c.go("arrive");
    c.go(type, more);
    assert.equal(say(c.go("battery", { percent: 9 })), undefined, type);
    c.wait(5 * SECOND);
    assert.deepEqual(c.said, [], type);
  }
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "resume" });
  c.wait(10 * SECOND);
  assert.equal(say(c.go("battery", { percent: 9 })), undefined);
  assert.match(c.brain.thoughts().now.why, /reading/);
  const early = setup();
  early.brain.handle({ type: "arrive" });
  assert.equal(say(early.go("battery", { percent: 9 })), undefined);
  assert.equal(say(early.here()).id, "device.batteryLow");
});

test("a line about a window needs that window on top, when it is chosen and while it stands there", () => {
  const cases = [
    ["sourceCode.day", (c) => c.go("open", { what: "source" })],
    [
      "resume.copied.agents",
      (c) => {
        c.go("open", { what: "resume" });
        c.go("copy", { text: "I direct AI coding agents every day", from: "resume", part: "agents" });
      },
    ],
    ["logos", twoLogos],
    [
      "floppy.changedFile",
      (c) => {
        c.go("top", { what: "floppy" });
        c.go("change-file", { name: "readme.txt" });
      },
    ],
    [
      "copying.anythingElse",
      (c) => {
        c.go("top", { what: "projects" });
        c.go("copy", { text: "a curious workshop", from: "projects" });
      },
    ],
    ["clippyLog.found", (c) => c.go("open", { what: "log" })],
  ];
  for (const [id, act] of cases) {
    const c = setup();
    c.go("arrive");
    act(c);
    assert.deepEqual(c.said, [id]);
    assert.ok(c.brain.fits(id), id);
    assert.ok(has(c.go("top", { what: "other" }), "hush"), id + " is dropped when another window comes up");
    assert.ok(!c.brain.fits(id), id);
    // Not said yet, and another window comes up at once: never said.
    const late = setup();
    late.brain.handle({ type: "arrive" });
    act(late);
    late.go("top", { what: "other" });
    late.here();
    late.wait(20 * SECOND);
    assert.ok(!late.said.includes(id), id + " over another window");
  }
});

test("a dropped line counts neither as read nor as dismissed", () => {
  const c = setup();
  c.go("arrive");
  twoLogos(c);
  c.go("top", { what: null });
  const m = c.brain.state();
  assert.equal(m.lines.logos.dismissed, undefined);
  assert.deepEqual(m.topics, {});
  assert.equal(m.session.dismissedInRow, 0);
});

const LINE = (id, worth, special, on) => ({
  id,
  topic: id,
  animation: "Wave",
  worth,
  special,
  when: (c) => c.on(on),
});
function plainBrain(lines, chattiness) {
  let t = new Date(2026, 5, 10, 14, 0).getTime();
  const brain = createBrain({
    now: () => t,
    random: () => 0,
    storage: { getItem: () => null, setItem() {}, removeItem() {} },
    lines,
    words: { ...words, line: (key) => key },
    describeCopy,
    chattiness,
  });
  brain.handle({ type: "arrive" });
  brain.handle({ type: "here" });
  return {
    brain,
    wait: (ms) => {
      t += ms;
    },
    tries: (type) => {
      const x = brain.handle({ type, percent: 9, icon: "x", seconds: 5 });
      if (say(x)) brain.handle({ type: "read" });
      return !!say(x);
    },
  };
}

test("a remark keeps him quiet for a few minutes: a special line can beat that, an ordinary one can't", () => {
  const make = () =>
    plainBrain([
      LINE("first", 1, 0, "clock"),
      LINE("ordinary", 0.9, 0, "battery"),
      LINE("special", 0.9, 1, "hover"),
    ]);
  let b = make();
  assert.ok(b.tries("clock"));
  b.wait(16 * SECOND);
  assert.ok(!b.tries("battery"), "ordinary after 16 seconds");
  assert.ok(b.tries("hover"), "special after 16 seconds");
  b = make();
  b.tries("clock");
  b.wait(4 * MINUTE);
  assert.ok(b.tries("battery"), "ordinary after four minutes");
});

test("dismissals make it fade more slowly", () => {
  const recent = (end) => {
    const b = plainBrain([LINE("first", 1, 0, "clock")]);
    b.brain.handle({ type: "clock" });
    b.brain.handle({ type: end });
    b.wait(2 * MINUTE);
    b.brain.tick();
    return b.brain.thoughts().now.recent;
  };
  assert.ok(recent("dismiss") > recent("read") * 1.3);
});

test("two hard limits: 15 seconds between remarks, three in five minutes", () => {
  const rare = ["a", "b", "c", "d", "e"].map((id) => ({
    ...LINE(id, 1, 0, "clock"),
    worth: 50,
    special: 1,
  }));
  const b = plainBrain(rare);
  assert.ok(b.tries("clock"));
  b.wait(14 * SECOND);
  assert.ok(!b.tries("clock"));
  b.wait(2 * SECOND);
  assert.ok(b.tries("clock"));
  b.wait(16 * SECOND);
  assert.ok(b.tries("clock"));
  b.wait(MINUTE);
  assert.ok(!b.tries("clock"));
  assert.match(b.brain.thoughts().now.why, /3 remarks in five minutes/);
  b.wait(4 * MINUTE);
  assert.ok(b.tries("clock"));
});

test("one setting decides how talkative he is, limits included", () => {
  assert.equal(CHATTINESS, 0.5);
  assert.deepEqual([temper(0.5).gap, temper(0.5).inWindow], [15 * SECOND, 3]);
  for (let c = 0; c < 1; c += 0.25) {
    const a = temper(c),
      b = temper(c + 0.25);
    assert.ok(
      a.gap > b.gap &&
        a.inWindow < b.inWindow &&
        a.silence > b.silence &&
        a.remarkCosts > b.remarkCosts &&
        a.remarkHalves > b.remarkHalves,
    );
  }
  const remarks = (c) => {
    const b = plainBrain(
      "abcdefgh".split("").map((id) => LINE(id, 0.8, 0.5, "clock")),
      () => c,
    );
    let n = 0;
    for (let i = 0; i < 30; i++) {
      n += b.tries("clock");
      b.wait(10 * SECOND);
    }
    return n;
  };
  assert.ok(remarks(0) < remarks(0.5) && remarks(0.5) < remarks(1), [remarks(0), remarks(0.5), remarks(1)].join());
});

test("rule 6: first visit, one suggestion after two minutes on a bare desktop, whichever suits", () => {
  const suggestions = LINES.filter((l) => l.topic === "suggestions");
  assert.ok(suggestions.length > 0, "there are suggestions");
  const fitOf = (line, belief) =>
    KINDS.reduce((sum, k) => sum + belief[k] * (line.fit?.[k] ?? 1), 0);
  const scoreOf = (line, belief) =>
    (line.worth + RULES.special * (line.special ?? 0)) * fitOf(line, belief);

  const suggestion = (at) => {
    const c = setup({ at });
    c.go("arrive");
    c.go("read");
    // Which suggestion fits is read from the line data and the belief after arriving at that time.
    const belief = c.brain.state().belief;
    const expected = [...suggestions].sort((a, b) => scoreOf(b, belief) - scoreOf(a, belief))[0];
    const early = c.wait(110 * SECOND).filter((x) => x.do === "say");
    c.go("read");
    assert.ok(!early.some((x) => x.follow), "not before two minutes");
    const all = [];
    for (let i = 0; i < 60; i++) {
      const x = say(c.wait(10 * SECOND));
      if (x && x.follow) all.push(x);
      c.go("read");
    }
    return { all, expected };
  };
  const work = suggestion(new Date(2026, 5, 10, 10, 0)),
    code = suggestion(new Date(2026, 5, 10, 1, 0)),
    look = suggestion(new Date(2026, 5, 10, 19, 0));
  const cases = [
    ["work", work, "suggestion.resume"],
    ["code", code, "suggestion.projects"],
    ["look", look, "suggestion.music"],
  ];
  for (const [name, got, want] of cases) {
    assert.deepEqual(got.all.map((x) => x.id), [want], name);
    assert.equal(got.expected.id, want, name + ": the line data says this suggestion fits");
    assert.equal(got.all[0].follow.open, got.expected.follow.open, name);
    assert.equal(got.all[0].follow.label, got.expected.follow.label, name);
  }
  assert.deepEqual(
    [work, code, look].map((t) => t.all[0].follow.open),
    ["resume", "projects", "winamp"],
  );
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "projects" });
  c.go("close", { what: "projects", quiet: true });
  c.go("top", { what: null });
  c.wait(5 * MINUTE);
  assert.deepEqual(c.said, [], "something was opened already");
  const auto = setup();
  auto.go("arrive");
  auto.go("open", { what: "website", auto: true });
  auto.go("moved");
  auto.wait(3 * MINUTE);
  assert.equal(auto.said.length, 1, "a start page that opened by itself is not opened by them");
  assert.match(auto.said[0], /^suggestion\./);
  assert.equal(auto.brain.state().opens.website, undefined);
  assert.deepEqual(auto.brain.state().firsts, [null]);
  for (const l of LINES) {
    if (l.follow && typeof l.follow.open === "string")
      assert.ok(["resume", "projects", "winamp"].includes(l.follow.open), l.id);
    if (l.about || ["greeting.floppy"].includes(l.id)) continue;
    if (!l.key)
      assert.doesNotMatch(render("lines", l.id), /logo|sketch|2021|clippy\.log|logPath/i, l.id);
  }
});

test("battery: only when it is low and not charging", () => {
  const c = setup();
  c.go("arrive");
  assert.equal(say(c.go("battery", { percent: 9, charging: true })), undefined);
  assert.equal(say(c.go("battery", { percent: 60, charging: false })), undefined);
  assert.equal(
    say(c.go("battery", { percent: 9, charging: false })).text,
    render("lines", "device.batteryLow", { battery: 9 }),
  );
  assert.ok(has(c.go("battery", { percent: 9, charging: true }), "hush"), "plugged in while he says it");
});

test("pointer on him: a look first, then a line, and no repeats", () => {
  for (const [kind, ids] of [
    ["stare", ["touched.staredAt.1", "touched.staredAt.2", "touched.staredAt.3", "touched.staredAt.4"]],
    ["pet", ["touched.petted.1", "touched.petted.2"]],
  ]) {
    const c = setup();
    c.go("arrive");
    for (let i = 0; i < 4; i++) {
      const look = c.go(kind, { seconds: 5 });
      assert.ok(has(look, "gesture"));
      assert.equal(say(look), undefined);
      c.wait(3 * SECOND);
      c.go("read");
    }
    assert.deepEqual(c.said, ids);
    assert.equal(c.brain.state().session.remarks.length, 0, "asked lines are not counted as remarks");
    const gone = setup();
    gone.go("arrive");
    gone.go(kind, { seconds: 5 });
    gone.go("unhand");
    gone.wait(5 * SECOND);
    assert.deepEqual(gone.said, []);
  }
});

test("carried: first, again, for long, and back into his corner; the place is remembered", () => {
  const c = setup();
  c.go("arrive");
  twoLogos(c);
  const lift = c.go("lift");
  assert.equal(say(lift).id, "touched.pickedUp");
  assert.equal(say(lift).text, render("lines", "touched.pickedUp"));
  c.go("read");
  c.go("drop", { place: { right: 300, bottom: 200 }, seconds: 4, home: false });
  assert.deepEqual(c.brain.place(), { right: 300, bottom: 200 });
  assert.equal(say(c.go("lift")).id, "touched.pickedUpAgain");
  c.go("still-carried");
  assert.equal(say(c.wait(3 * SECOND)), undefined, "waits until the first line is over");
  c.go("read");
  assert.equal(say(c.wait(3 * SECOND)).id, "touched.carriedForLong");
  c.go("read");
  c.go("drop", { place: { right: 6, bottom: 4 }, seconds: 12, home: true });
  assert.equal(say(c.wait(2 * SECOND)).id, "touched.backInHisCorner");
  const notes = c.brain.notesText();
  const carried = render("notes", "touched.carried", { duration: 4000 });
  const home = render("notes", "touched.backInHisCorner");
  assert.ok(notes.includes(carried + "\n"));
  assert.ok(notes.includes(home));
  assert.ok(notes.indexOf(carried) < notes.indexOf(home));
  const again = setup({ at: new Date(2026, 5, 10, 14, 5), storage: c.storage });
  assert.equal(again.brain.place(), null, "his corner is no special place");
  again.brain.forget();
  assert.equal(again.brain.place(), null);
});

test("what kind of text was copied", () => {
  const kind = (t) => describeCopy(t).kind;
  assert.equal(kind("https://example.com/a?b=1"), "link");
  assert.equal(kind("example.com"), "link");
  assert.equal(kind("hello@example.com"), "email");
  assert.equal(kind("Write to hello@example.com please"), "email");
  assert.equal(kind("const a = 1;\nrun(a);"), "code");
  assert.equal(kind('<div class="x">\n  {name}\n</div>'), "code");
  assert.equal(kind("npm run build"), "code");
  assert.equal(kind("nostalgic"), "single");
  assert.equal(kind("word ".repeat(200)), "long");
  assert.equal(kind("1997, 2004, 2021"), "plain");
  assert.equal(kind("I like it; you do too."), "plain");
  assert.equal(describeCopy("  \n "), null);
});

test("rule 3: a line for every kind of copy, and the text itself is never kept", () => {
  const texts = {
    "copying.link": "https://example.com/secretpath",
    "copying.email": "secret@example.com",
    "copying.code": "const secret = 1;\nrun(secret);",
    "copying.singleWord": "secretly",
    "copying.longText": "secretly ".repeat(100),
    "copying.anythingElse": "Secret 1997",
  };
  for (const [id, text] of Object.entries(texts)) {
    const c = setup({ chattiness: () => 0.8 });
    c.go("arrive");
    c.go("open", { what: "projects" });
    assert.equal(say(c.go("copy", { text })).id, id);
    assert.doesNotMatch(
      c.map.get(KEY) + JSON.stringify(c.brain.thoughts()) + c.brain.notesText(),
      /secret/i,
      id,
    );
    c.go("read");
    c.wait(3 * MINUTE);
    c.go("read");
    c.wait(3 * MINUTE);
    const again = say(c.go("copy", { text }));
    assert.equal(again && again.id, "copying.sameTextAgain");
  }
  const c = setup();
  c.go("arrive");
  for (const from of ["terminal", "floppy", "log"])
    assert.deepEqual(c.go("copy", { text: "a curious workshop", from }), [], from);
  assert.equal(c.count("copying.text"), 0);
});

test("rule 3: several remarks about copying, each one different; the fourth copy of a visit gets its own, once", () => {
  const c = setup({ chattiness: () => 1 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  const texts = [
    "https://example.com/a",
    "hello@example.com",
    "1997, 2004",
    "nostalgic",
    "a curious workshop",
    "https://example.com/b",
    "2, 3",
    "x@example.com",
  ];
  for (const text of texts) {
    c.go("copy", { text });
    c.go("read");
    c.go("moved");
    c.wait(3 * MINUTE);
  }
  assert.equal(new Set(c.said).size, c.said.length, c.said.join());
  assert.equal(c.said.indexOf("copying.often.1"), 3, c.said.join());
  assert.ok(c.said.length >= 5, c.said.join());
  c.again(24 * HOUR);
  c.go("read");
  c.go("copy", { text: "5, 6" });
  assert.notEqual(c.said.at(-1), "copying.often.1");
});

test("many copies: three jokes, each once, after four, eight and twelve copies of a visit", () => {
  const c = setup();
  c.go("arrive");
  const at = {};
  for (let i = 1; i <= 16; i++) {
    const line = say(c.go("copy", { text: `plain words number ${i}` }));
    if (line?.id.startsWith("copying.often.")) at[line.id] = i;
    c.go("read");
    c.go("moved");
    c.wait(3 * MINUTE);
  }
  assert.deepEqual(at, { "copying.often.1": 4, "copying.often.2": 8, "copying.often.3": 12 });
});

test("rule 1: dismissing a line silences its siblings for this visit, and the line for ever", () => {
  for (const kind of ["stare", "pet"]) {
    const c = setup();
    c.go("arrive");
    const touch = () => {
      c.go(kind, { seconds: 5 });
      c.wait(3 * SECOND);
    };
    touch();
    c.go("dismiss");
    touch();
    const id = { stare: "touched.staredAt.", pet: "touched.petted." }[kind];
    assert.deepEqual(c.said, [id + 1]);
    c.again(24 * HOUR);
    c.go("read");
    c.said.length = 0;
    touch();
    assert.deepEqual(c.said, [id + 2]);
  }
  const c = setup({ chattiness: () => 1 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  c.go("copy", { text: "https://example.com" });
  c.go("dismiss");
  c.wait(3 * MINUTE);
  c.go("copy", { text: "hello@example.com" });
  c.wait(MINUTE);
  assert.deepEqual(c.said, ["copying.link"]);
});

test("rule 2: one greeting per visit, the most specific one that is true", () => {
  const c = setup();
  c.go("arrive");
  c.go("change-file", { name: "a.txt" });
  c.go("read");
  c.go("drop", { place: { right: 200, bottom: 90 }, seconds: 2 });
  c.go("open", { what: "projects" });
  c.wait(2 * MINUTE);
  c.go("read");
  c.said.length = 0;
  c.again(24 * HOUR);
  assert.deepEqual(c.said, ["greeting.floppy"]); // also true: yesterday, left-there
  c.go("read");
  c.wait(20 * MINUTE);
  assert.deepEqual(c.said, ["greeting.floppy"]);
  c.said.length = 0;
  c.go("open", { what: "projects" });
  c.again(24 * HOUR);
  assert.deepEqual(c.said, ["greeting.yesterday"], "floppy was just used");
  c.go("dismiss");
  c.said.length = 0;
  c.again(24 * HOUR);
  assert.deepEqual(c.said, ["greeting.floppy"], "rested for two days");
  c.go("read");
  c.said.length = 0;
  c.again(24 * HOUR);
  assert.deepEqual(c.said, ["greeting.leftOutsideHisCorner"], "yesterday was dismissed for ever");
  c.go("read");
  c.said.length = 0;
  c.again(30 * 24 * HOUR);
  assert.deepEqual(c.said, ["greeting.weeksLater"]);
});

test("rule 5: yesterday needs six hours, and the window that was still open", () => {
  const visit = (at, hours, open) => {
    const c = setup({ at });
    c.go("arrive");
    c.go("read");
    if (open) c.go("open", { what: open });
    c.wait(2 * MINUTE);
    c.go("read");
    c.said.length = 0;
    const todo = c.again(hours * HOUR);
    return { c, say: say(todo) };
  };
  assert.notEqual(visit(new Date(2026, 5, 10, 23, 0), 2, "projects").say?.id, "greeting.yesterday");
  const { c, say: line } = visit(new Date(2026, 5, 10, 22, 0), 10, "projects");
  const leftAt = new Date(2026, 5, 10, 22, 2).getTime();
  assert.equal(line.text, render("lines", "greeting.yesterday", { lastTime: leftAt, lastWindow: "projects" }));
  assert.deepEqual(line.follow, { label: "openAgain", open: "projects" });
  assert.equal(c.brain.state().session.days, 1);
  assert.equal(visit(new Date(2026, 5, 10, 14, 0), 24, null).say, undefined, "nothing was open");
  assert.equal(visit(new Date(2026, 5, 10, 14, 0), 24, "log").say, undefined, "his own notes don't count");
});

test("rule 7: a window he opened himself is not their habit", () => {
  const c = setup();
  c.go("arrive");
  c.go("moved");
  c.go("open", { what: "resume", by: "clippy" });
  const m = c.brain.state();
  assert.equal(m.opens.resume, undefined);
  assert.deepEqual(m.firsts, [null]);
  assert.deepEqual(m.session.order, []);
  assert.equal(m.session.opened, 1, "but the desktop is not empty any more");
  c.jump(2 * SECOND);
  c.go("close", { what: "resume" });
  c.wait(5 * SECOND);
  assert.deepEqual(c.said, []);
});

test("rule 8: touched with headphones on, a small gesture and no words", () => {
  const c = setup();
  c.go("arrive");
  c.go("music", { on: true });
  for (const type of ["click", "stare", "pet", "lift"])
    assert.deepEqual(
      c.go(type, { seconds: 5 }).map((x) => [x.do, x.animation]),
      [["gesture", "Hearing_1"]],
      type,
    );
  c.wait(30 * SECOND);
  assert.deepEqual(c.said, []);
});

test("rule 9: battery notes once at 20, once at 10 and for the charger; still here once an hour; the first note stays", () => {
  const c = setup();
  c.go("arrive");
  for (let p = 30; p > 3; p--) c.go("battery", { percent: p, charging: false });
  assert.deepEqual(
    c.brain
      .state()
      .notes.filter((n) => n[1] === "device.battery")
      .map((n) => n[2].battery),
    [20, 10],
  );
  c.go("battery", { percent: 4, charging: true });
  c.go("battery", { percent: 5, charging: true });
  assert.equal(c.count("device.chargerPluggedIn"), 1);
  c.go("battery", { percent: 60, charging: false });
  c.go("battery", { percent: 59, charging: false });
  assert.equal(c.count("device.battery"), 2);
  assert.equal(c.count("device.chargerUnplugged"), 1);
  for (let i = 0; i < 30; i++) {
    c.go("clock");
    c.go("moved");
    c.wait(6 * MINUTE, 10 * SECOND);
  }
  assert.ok(c.count("visit.stillHere") <= 3 && c.count("visit.stillHere") >= 2, String(c.count("visit.stillHere")));
  for (let i = 0; i < 2000; i++) c.go("change-file", { name: "note" + i + ".txt" });
  assert.equal(c.keys()[0], "visit.firstTime");
  assert.ok(Buffer.byteLength(c.map.get(KEY)) <= LIMIT);
});

test("rule 10: the whole log changes with the language", () => {
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "projects" });
  c.go("hover", { icon: "resume", seconds: 6 });
  c.jump(3 * HOUR);
  c.again(24 * HOUR);
  const arrivedAt = c.now();
  for (const l of LANGS) {
    const text = inLanguage(l, () => c.brain.notesText());
    assert.ok(text.includes(render("notes", "visit.firstTime", {}, l)), l + ": the new note");
    assert.ok(
      text.includes(render("notes", "noticed.lookedAtIcon", { icon: "resume", duration: 6000 }, l)),
      l + ": the hover note",
    );
    assert.ok(text.includes("\n" + fmtDate(l, arrivedAt) + "\n"), l + ": the date changes the day");
  }
  const facts = { away: 4 * MINUTE };
  for (const l of LANGS)
    assert.equal(
      inLanguage(l, () => words.line("noticed.backFromOtherTab", facts)),
      render("lines", "noticed.backFromOtherTab", facts, l),
    );
});

test("rule 12: two open tabs share the memory", () => {
  const a = setup();
  a.go("arrive");
  a.go("open", { what: "resume" });
  a.go("change-file", { name: "a.txt" });
  const b = setup({ storage: a.storage, seed: 5 });
  b.jump(MINUTE);
  a.jump(MINUTE);
  b.go("arrive");
  assert.equal(b.brain.state().visits, 1, "one visit, not two");
  assert.equal(b.count("visit.gone"), 0);
  b.go("open", { what: "resume" });
  a.go("open", { what: "resume" });
  b.go("click");
  a.go("hover", { icon: "log", seconds: 4 });
  for (const x of [a, b]) {
    x.go("moved");
    x.brain.tick();
  }
  assert.deepEqual(a.brain.state().notes, b.brain.state().notes);
  assert.equal(a.brain.state().opens.resume, 3);
  assert.equal(a.brain.state().clicks, 1);
  assert.equal(b.brain.state().changedFile.name, "a.txt");
  a.go("music", { on: true });
  assert.equal(b.brain.state().session.music, null, "music plays in one tab only");
  b.go("read");
  b.go("lift");
  b.go("dismiss");
  b.go("lift");
  assert.ok(has(b.go("send-away"), "ride-out"));
  assert.ok(has(a.wait(SECOND), "ride-out"), "he can't be in the other tab either");
  b.wait(61 * SECOND);
  assert.ok(has(a.wait(61 * SECOND), "ride-in"));
  b.brain.forget();
  a.wait(2 * SECOND);
  assert.equal(a.brain.state().opens.resume, undefined);
  a.here();
  a.go("click");
  assert.equal(a.brain.state().clicks, 1);
});

test("his notes: found early or later, and again in the same visit; clicking him mentions them only after that", () => {
  const early = setup();
  early.go("arrive");
  early.go("open", { what: "log" });
  assert.equal(early.brain.speaking().key, "clippyLog.foundEarly");
  const c = setup();
  c.go("arrive");
  c.go("click");
  c.go("read");
  c.wait(3 * MINUTE);
  c.go("read");
  c.wait(MINUTE);
  c.go("read");
  c.wait(MINUTE);
  c.go("click");
  c.go("read");
  assert.ok(!c.said.includes("clippyLog.mentioned"));
  c.go("open", { what: "log" });
  assert.equal(c.brain.speaking().key, "clippyLog.found");
  c.go("read");
  c.wait(20 * SECOND);
  c.go("close", { what: "log" });
  assert.equal(c.count("clippyLog.leftAsItWas"), 1);
  c.go("moved");
  c.wait(3 * MINUTE);
  c.go("open", { what: "log" });
  assert.equal(c.said.at(-1), "clippyLog.openedAgain");
  c.go("read");
  c.jump(2 * HOUR);
  for (let i = 0; i < 3; i++) {
    c.go("click");
    c.go("read");
  }
  assert.ok(c.said.includes("clippyLog.mentioned"));
});

test("a known passage of the resume gets its own remark, in every language", () => {
  const parts = LINES.map((l) => l.id.match(/^resume\.copied\.(\w+)$/)?.[1]).filter(Boolean);
  assert.equal(parts.length, 12);
  assert.deepEqual(Object.keys(PARTS).sort(), [...parts].sort());
  for (const l of LANGS) {
    for (const part of parts) {
      inLanguage(l, () => {
        const c = setup();
        c.go("arrive");
        c.go("open", { what: "resume" });
        c.wait(20 * SECOND);
        const x = say(c.go("copy", { text: "Some plain words from the resume", from: "resume", part }));
        assert.equal(x && x.id, "resume.copied." + part, l);
        assert.equal(x.text, render("lines", "resume.copied." + part, x.facts, l), l);
        assert.equal(c.count("copying.fromResume"), 1, l);
      });
    }
  }
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "resume" });
  c.go("copy", { text: "Something else entirely", from: "resume", part: "unknown" });
  assert.equal(c.count("copying.fromResume"), 0);
  assert.equal(c.count("copying.text"), 1);
});

test("first visit: he does not count, compare or mention what was closed quickly", () => {
  const c = setup({ chattiness: () => 1 });
  c.go("arrive");
  for (let i = 0; i < 6; i++)
    for (const what of ["resume", "projects"]) {
      c.go("open", { what });
      c.wait(2 * SECOND);
      c.go("close", { what });
      c.go("top", { what: null });
      c.wait(40 * SECOND);
      c.go("moved");
    }
  assert.deepEqual(c.said, []);
  // The resume line: on the third separate visit, once, however often it was opened before.
  const later = () => {
    c.again(24 * HOUR);
    c.go("read");
    c.wait(MINUTE);
    c.go("read");
    c.said.length = 0;
    for (let i = 0; i < 3; i++) {
      c.go("open", { what: "resume" });
      c.go("read");
      c.wait(MINUTE);
      c.go("close", { what: "resume" });
      c.go("top", { what: null });
    }
    return c.said.filter((id) => id === "resume.thirdVisit").length;
  };
  assert.equal(later(), 0);
  assert.equal(later(), 1);
  assert.ok(!c.said.includes("windows.closedQuickly"));
});

test("clicking him again brings up something about this Windows, each once", () => {
  const c = setup();
  c.go("arrive");
  for (let i = 0; i < 12; i++) {
    c.go("click");
    c.go("read");
  }
  assert.equal(c.said[0], "clicked.answer");
  const os = c.said.filter((id) => id.startsWith("clicked.aboutWindows."));
  assert.equal(os.length, 7);
  assert.equal(new Set(os).size, 7);
});

test("clicked: when click answers are cooling down he still answers and opens the chat", () => {
  const c = setup();
  c.go("arrive");
  const replies = [];
  for (let i = 0; i < 16; i++) {
    const reply = say(c.go("click"));
    assert.ok(reply, "click " + i + " gets a bubble");
    replies.push(reply);
    c.go("dismiss");
  }
  const quips = replies.filter((reply) => !reply.id.startsWith("clicked.interim."));
  const interim = replies.filter((reply) => reply.id.startsWith("clicked.interim."));
  assert.ok(quips.length >= 8);
  assert.ok(interim.length > 0, "interim replies fill the gap");
  for (const reply of interim) {
    assert.equal(reply.fromClick, true);
    assert.equal(reply.animation, "IdleEyeBrowRaise");
    assert.ok(reply.text);
  }
  for (const reply of quips)
    assert.equal(c.brain.state().lines[reply.id].dismissed, undefined, reply.id);
});

test("clicked: a dismissed click answer returns after its cooldown", () => {
  const c = setup();
  c.go("arrive");
  const first = say(c.go("click"));
  assert.ok(first);
  c.go("dismiss");
  assert.equal(c.brain.state().lines[first.id].dismissed, undefined);
  assert.notEqual(c.brain.state().lines[first.id].dismissedAt, undefined);

  for (let i = 0; i < 12; i++) {
    const next = say(c.go("click"));
    assert.ok(next);
    assert.notEqual(next.id, first.id, "dismissed answer stays in cooldown");
    c.go("dismiss");
  }
  c.jump(RULES.clickAnswerCooldown + SECOND);
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const next = say(c.go("click"));
    assert.ok(next);
    seen.add(next.id);
    c.go("read");
  }
  assert.ok(seen.has(first.id), "the cooled-down answer returns");
});

test("habits: same first window, same order, comparing, closing quickly", () => {
  const c = setup({ chattiness: () => 1 });
  const visit = (...ids) => {
    c.again(24 * HOUR);
    c.go("read");
    c.wait(MINUTE);
    c.go("read");
    c.said.length = 0;
    for (const what of ids) {
      c.go("open", { what });
      c.go("read");
      c.wait(MINUTE);
      c.go("close", { what });
      c.go("top", { what: null });
    }
    return c.said;
  };
  visit("projects", "website", "source");
  assert.ok(!c.said.includes("greeting.sameOrderAsLastTime"));
  visit("projects", "website", "source");
  assert.ok(!c.said.includes("windows.sameFirstWindow"));
  c.said.length = 0;
  c.go("leave");
  c.jump(24 * HOUR);
  c.brain.handle({ type: "arrive" });
  c.brain.handle({ type: "here" });
  c.brain.handle({ type: "read" });
  const greeted = c.brain.state().session.greeted;
  assert.equal(greeted, false, "nothing was open, so no greeting yet");
  c.go("open", { what: "projects" });
  assert.equal(c.said.at(-1), "windows.sameFirstWindow");
  c.go("read");
  c.wait(MINUTE);
  c.go("open", { what: "website" });
  c.go("read");
  c.wait(MINUTE);
  c.go("open", { what: "source" });
  c.wait(5 * SECOND);
  assert.equal(c.said.at(-1), "greeting.sameOrderAsLastTime", c.said.join());
  const d = setup();
  d.go("arrive");
  d.again(24 * HOUR);
  d.go("read");
  d.wait(5 * MINUTE);
  d.go("moved");
  d.said.length = 0;
  for (const what of ["resume", "projects", "resume"]) {
    d.go("open", { what });
    d.go("read");
    d.wait(30 * SECOND);
  }
  assert.deepEqual(d.said, ["windows.comparing"]);
  const e = setup();
  e.go("arrive");
  e.again(24 * HOUR);
  e.go("open", { what: "website" });
  e.go("read");
  e.wait(5 * MINUTE);
  e.go("moved");
  e.said.length = 0;
  e.go("open", { what: "projects" });
  e.wait(3 * SECOND);
  e.go("close", { what: "projects" });
  e.go("top", { what: null });
  e.wait(2 * SECOND);
  assert.deepEqual(e.said, ["windows.closedQuickly"]);
  assert.ok(
    e.brain
      .notesText()
      .includes(render("notes", "opened.closedQuickly", { window: "projects", duration: 3000 })),
  );
  const f = setup();
  f.go("arrive");
  f.go("open", { what: "projects" });
  f.wait(5 * SECOND);
  f.go("close", { what: "projects" });
  assert.equal(f.count("opened.closedQuickly"), 0);
});

test("the letter: only when they turn away from the Terminal, or after 45 seconds", () => {
  const make = () => {
    const c = setup();
    c.go("arrive");
    c.go("open", { what: "terminal" });
    c.go("typing", { where: "terminal" });
    return c;
  };
  let c = make();
  c.wait(20 * SECOND);
  c.go("typing", { where: "terminal" });
  c.wait(40 * SECOND);
  assert.deepEqual(c.said, []);
  assert.equal(c.count("noticed.typed"), 1);
  c.wait(7 * SECOND);
  assert.deepEqual(c.said, ["noticed.typedInTerminal"]);
  c = make();
  c.wait(3 * SECOND);
  c.go("top", { what: "projects" });
  c.wait(2 * SECOND);
  assert.deepEqual(c.said, ["noticed.typedInTerminal"]);
  c = make();
  c.wait(5 * SECOND);
  c.go("close", { what: "terminal" });
  c.wait(2 * SECOND);
  assert.deepEqual(c.said, ["noticed.typedInTerminal"]);
});

test("the world: midnight, offline, charger after his warning, dark, language, the end of the music", () => {
  let c = setup({ at: new Date(2026, 5, 10, 23, 58) });
  c.go("arrive");
  c.go("read");
  c.go("moved");
  c.wait(3 * MINUTE);
  assert.equal(c.count("visit.midnight"), 1);
  assert.ok(c.said.includes("device.midnight"));
  c = setup({ at: new Date(2026, 5, 10, 23, 0) });
  c.go("arrive");
  c.wait(2 * SECOND);
  c.jump(2 * HOUR);
  c.go("moved");
  c.wait(MINUTE);
  assert.equal(c.count("visit.midnight"), 0, "the computer slept");
  c = setup();
  c.go("arrive");
  c.go("connection", { online: false });
  c.wait(9 * SECOND);
  assert.deepEqual(c.said, []);
  c.wait(3 * SECOND);
  assert.deepEqual(c.said, ["device.offline"]);
  assert.ok(has(c.go("connection", { online: true }), "hush"), "back again while he says it");
  c = setup();
  c.go("arrive");
  c.go("battery", { percent: 9, charging: false });
  c.go("read");
  c.go("moved");
  c.wait(MINUTE);
  c.go("battery", { percent: 9, charging: true });
  assert.deepEqual(c.said, ["device.batteryLow", "device.chargerPluggedIn"]);
  c = setup();
  c.go("arrive");
  c.go("battery", { percent: 50, charging: false });
  c.go("battery", { percent: 50, charging: true });
  assert.deepEqual(c.said, [], "he never warned them");
  c = setup();
  c.go("arrive");
  c.go("scheme", { dark: false });
  assert.deepEqual(c.said, []);
  c.go("scheme", { dark: true });
  assert.deepEqual(c.said, ["device.darkMode"]);
  c = setup();
  c.go("arrive");
  const switched = inLanguage("tr", () => say(c.go("language", { lang: "tr" })));
  assert.equal(switched.id, "device.languageSwitched");
  assert.equal(switched.text, render("lines", "device.languageSwitched", {}, "tr"));
  c = setup();
  c.go("arrive");
  c.go("open", { what: "winamp" });
  c.go("music", { on: true });
  c.wait(4 * MINUTE);
  c.go("music", { on: false });
  c.wait(MINUTE);
  assert.deepEqual(c.said, []);
  c.go("music", { on: true });
  c.wait(6 * MINUTE);
  c.go("music", { on: false });
  assert.equal(c.said.length, 1);
  assert.equal(c.brain.speaking().key, "noticed.musicStopped");
  assert.equal(
    words.line("noticed.musicStopped", c.brain.speaking().facts),
    render("lines", "noticed.musicStopped", { duration: 6 * MINUTE }),
  );
});

test("music state survives a reload within the visit, and a fresh tab does not get it", () => {
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "winamp" });
  c.go("music", { on: true });
  const startedAt = c.brain.state().session.musicAt;
  assert.equal(startedAt, c.now());
  c.jump(2 * MINUTE);
  c.go("leave");
  c.jump(10 * SECOND);
  const reloaded = setup({ storage: c.storage, at: new Date(c.now()) });
  const todo = reloaded.go("arrive");
  const phones = todo.find((x) => x.do === "headphones");
  assert.ok(phones && phones.on, "headphones again after a reload");
  assert.equal(reloaded.brain.state().session.music, startedAt, "the same music start time");
  reloaded.jump(3 * MINUTE); // 5 minutes 10 seconds in all
  const stop = reloaded.go("music", { on: false });
  assert.ok(stop.some((x) => x.do === "headphones" && !x.on));
  assert.equal(reloaded.brain.speaking().key, "noticed.musicStopped");
  assert.equal(reloaded.brain.speaking().facts.duration, 5 * MINUTE + 10 * SECOND);
  assert.equal(reloaded.brain.state().session.musicAt, null);

  const first = setup();
  first.go("arrive");
  first.go("open", { what: "winamp" });
  first.go("music", { on: true });
  first.jump(MINUTE);
  const other = setup({ storage: first.storage, at: new Date(first.now()) });
  const otherTodo = other.go("arrive");
  assert.ok(!otherTodo.some((x) => x.do === "headphones"), "music plays in one tab only");
  assert.equal(other.brain.state().session.music, null, "a fresh tab without leave gets no music");
  assert.equal(typeof first.brain.state().session.music, "number");
});

test("notes about leaving and about icons", () => {
  const c = setup();
  c.go("arrive");
  c.wait(20 * SECOND);
  c.again(24 * HOUR);
  assert.equal(c.count("visit.leftSoon"), 1);
  assert.equal(c.count("visit.left"), 0);
  c.wait(2 * MINUTE);
  c.go("music", { on: true });
  c.again(30 * 24 * HOUR);
  assert.deepEqual(c.keys().slice(-3), ["music.leftOn", "visit.left", "visit.backAfterWeeks"]);
  c.go("open", { what: "source", looked: 6 });
  assert.ok(
    c.brain
      .notesText()
      .includes(render("notes", "noticed.lookedThenOpened", { icon: "source", duration: 6000 })),
  );
});

test("without words: glances, writes, falls asleep and wakes up", () => {
  const c = setup();
  c.go("arrive");
  assert.deepEqual(c.brain.handle({ type: "top", what: "projects" }), [
    { do: "glance", what: "projects" },
  ]);
  assert.deepEqual(c.brain.handle({ type: "top", what: "projects" }), []);
  assert.ok(has(c.brain.handle({ type: "hidden" }), "write"));
  c.go("visible");
  c.go("read");
  assert.ok(!has(c.wait(3 * MINUTE + 50 * SECOND), "sleep"));
  c.go("read");
  assert.ok(has(c.wait(5 * MINUTE), "sleep"));
  c.said.length = 0;
  c.go("battery", { percent: 9 });
  c.wait(5 * SECOND);
  assert.deepEqual(c.said, [], "nobody is there to hear it");
  assert.deepEqual(c.go("moved"), [{ do: "wake" }]);
  assert.deepEqual(c.go("moved"), []);
  const him = { x: 800, y: 440, w: 124, h: 93 },
    stage = { x: 0, y: 32, w: 1000, h: 508 };
  assert.equal(lookAt(him, { x: 200, y: 440, w: 100, h: 93 }), "LookLeft");
  assert.equal(lookAt(him, { x: 100, y: 40, w: 200, h: 100 }), "LookUpLeft");
  assert.equal(lookAt(him, { x: 812, y: 50, w: 100, h: 90 }), "LookUp");
  assert.deepEqual(freePlace(him, [], stage), him);
  const over = { x: 700, y: 300, w: 300, h: 240 },
    to = freePlace(him, [over], stage);
  assert.ok(to.x + to.w <= over.x || to.y + to.h <= over.y);
  assert.deepEqual(freePlace(him, [{ ...stage }], stage), him, "nowhere to go");
});

test("the list shows {braces} for facts he does not have", () => {
  const c = setup(),
    text = (id) => c.brain.preview(LINES.find((l) => l.id === id), true);
  assert.equal(text("greeting.sameOrderAsLastTime"), render("lines", "greeting.sameOrderAsLastTime"));
  assert.equal(text("logos"), render("lines", "logos.day", DATA));
  assert.match(text("device.batteryLow"), /\{battery\}%/);
  assert.match(text("windows.closedQuickly"), /\{window\}/);
});

test("the same seed gives the same result", () => {
  const run = (seed) => {
    const c = setup({ seed });
    c.go("arrive");
    c.wait(50 * SECOND);
    c.go("read");
    c.go("open", { what: "source" });
    c.wait(3 * MINUTE);
    c.go("close", { what: "source" });
    c.go("click");
    c.go("read");
    c.go("click");
    c.go("dismiss");
    twoLogos(c);
    c.go("stare", { seconds: 5 });
    c.wait(3 * SECOND);
    c.go("lift");
    return JSON.stringify([c.said, c.brain.state(), c.brain.thoughts()]);
  };
  assert.equal(run(7), run(7));
});

test("learning shifts a value by a quarter at most", () => {
  const c = setup();
  c.go("arrive");
  for (let i = 0; i < 200; i++) {
    c.go("click");
    c.go("read");
    c.jump(2 * HOUR);
  }
  c.go("click");
  for (const l of c.brain.thoughts().now.lines)
    assert.ok(l.learned >= 0.75 && l.learned <= 1.25);
});

test("the notes: always the logos, deleting them, and the size limit", () => {
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "logos" });
  c.wait(2 * MINUTE);
  c.go("read");
  c.go("leave");
  c.jump(24 * HOUR);
  c.go("arrive");
  c.go("open", { what: "logos" });
  {
    const text = c.brain.notesText();
    assert.ok(text.includes(render("notes", "visit.firstTime")));
    assert.ok(text.indexOf(render("notes", "visit.left")) > text.indexOf(render("notes", "visit.firstTime")));
    const arrivedClock = fmtClock("en", c.now());
    assert.ok(
      text.endsWith(
        render("notes", "visit.back") + "\n" + arrivedClock + "  " + render("notes", "opened.logosAlways"),
      ),
    );
  }
  c.go("notes-saved", { text: "", shown: c.brain.notesText() });
  assert.equal(
    c.brain.notesText(),
    fmtClock("en", c.now()) + "  " + render("notes", "clippyLog.deleted"),
  );
  assert.equal(c.brain.state().opens.logos, undefined);
  for (let i = 0; i < 2000; i++) c.go("change-file", { name: "note" + i + ".txt" });
  assert.ok(Buffer.byteLength(c.map.get(KEY)) <= LIMIT);
  assert.match(c.brain.notesText(), /note1999\.txt/);
  assert.doesNotMatch(c.brain.notesText(), /note0\.txt/);
});

test("the notes: corrected text adds the correction and marks the session edited", () => {
  const c = setup();
  c.go("arrive");
  c.here();
  c.go("open", { what: "logos" });
  c.wait(2 * SECOND);
  const shown = c.brain.notesText();
  assert.ok(shown.length > 0);
  const todo = c.go("notes-saved", { text: shown + "\nSomething added", shown });
  assert.ok(has(todo, "write"), "he writes the correction down when he is here");
  assert.equal(c.count("clippyLog.corrected"), 1);
  assert.equal(c.brain.state().session.edited, true);
  assert.ok(
    c.brain.notesText().endsWith(
      fmtClock("en", c.now()) + "  " + render("notes", "clippyLog.corrected"),
    ),
  );
  assert.ok(c.brain.notesText().includes(render("notes", "visit.firstTime")));
});

test("the notes: empty or whitespace text forgets everything and he writes it down", () => {
  for (const blank of ["", "   \n\t "]) {
    const c = setup();
    c.go("arrive");
    c.here();
    c.go("open", { what: "resume" });
    c.go("change-file", { name: "notes.txt" });
    c.wait(2 * SECOND);
    const shown = c.brain.notesText();
    assert.ok(c.brain.state().notes.length > 0);
    const todo = c.go("notes-saved", { text: blank, shown });
    assert.ok(has(todo, "write"), JSON.stringify(blank));
    assert.equal(c.brain.state().session.edited, true);
    assert.equal(c.brain.state().opens.resume, undefined);
    assert.equal(c.brain.state().changedFile, null);
    assert.equal(c.brain.state().notes.length, 1);
    assert.equal(c.brain.state().notes[0][1], "clippyLog.deleted");
    assert.equal(
      c.brain.notesText(),
      fmtClock("en", c.now()) + "  " + render("notes", "clippyLog.deleted"),
    );
  }
});

test("the notes: a new brain on the same storage keeps the notes and their facts", () => {
  const a = setup();
  a.go("arrive");
  a.go("open", { what: "resume" });
  a.go("hover", { icon: "resume", seconds: 6 });
  a.go("change-file", { name: "notes.txt" });
  const notes = a.brain.state().notes;
  assert.ok(
    notes.some(
      (n) => n[1] === "noticed.lookedAtIcon" && n[2].icon === "resume" && n[2].duration === 6000,
    ),
  );
  assert.ok(notes.some((n) => n[1] === "floppy.changedFile" && n[2].name === "notes.txt"));
  assert.ok(a.storage.getItem(KEY));
  const text = a.brain.notesText();
  const b = setup({ storage: a.storage });
  assert.deepEqual(b.brain.state().notes, notes);
  assert.equal(b.brain.notesText(), text);
  assert.equal(b.brain.state().notes.find((n) => n[1] === "noticed.lookedAtIcon")[2].duration, 6000);
});

test("forget everything clears only his key", () => {
  const c = setup();
  c.map.set("other", "stays");
  c.go("arrive");
  c.go("click");
  c.brain.forget();
  c.go("leave");
  assert.deepEqual([...c.map.keys()], ["other"]);
});

test("a reload continues the visit, so a promise survives it", () => {
  const c = setup();
  c.go("arrive");
  twoLogos(c);
  c.go("leave");
  const again = setup({ at: new Date(2026, 5, 10, 14, 0, 30), storage: c.storage });
  again.go("arrive");
  assert.equal(again.brain.state().visits, 1);
});

test("blocked storage never throws and he still works for the session", () => {
  const storage = [
    [
      "methods throw",
      {
        getItem() {
          throw new Error("blocked");
        },
        setItem() {
          throw new Error("blocked");
        },
        removeItem() {
          throw new Error("blocked");
        },
      },
    ],
    [
      "method getters throw on access",
      {
        get getItem() {
          throw new Error("blocked");
        },
        get setItem() {
          throw new Error("blocked");
        },
        get removeItem() {
          throw new Error("blocked");
        },
      },
    ],
    [
      "a proxy around the browserStorage shape throws on every access",
      new Proxy(
        {},
        {
          get() {
            throw new Error("blocked");
          },
        },
      ),
    ],
  ];
  for (const [label, blocked] of storage) {
    const c = setup({ storage: blocked });
    let line;
    assert.doesNotThrow(() => {
      c.go("arrive");
      line = say(twoLogos(c));
      c.go("read");
      c.go("click");
      c.go("dismiss");
      c.wait(2 * MINUTE);
      c.go("leave");
      c.go("arrive");
      c.wait(MINUTE);
      c.brain.notesText();
      c.brain.state();
      c.brain.thoughts();
      c.brain.forget();
      c.go("arrive");
      c.go("click");
    }, label);
    assert.equal(line && line.id, "logos", label);
    // He still remembers within the session, even though nothing reaches storage.
    const d = setup({ storage: blocked });
    d.go("arrive");
    d.go("open", { what: "resume" });
    d.go("open", { what: "projects" });
    assert.equal(d.brain.state().opens.resume, 1, label);
    assert.equal(d.brain.state().opens.projects, 1, label);
    assert.ok(d.brain.notesText().length > 0, label);
  }
});
