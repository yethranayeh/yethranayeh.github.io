// What kind of text was copied, and the whole-element flag: a single word that was the whole
// content of its element is not "one word picked out of more text".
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
      export { createBrain, KEY } from "./src/features/Clippy/brain.ts";
      export { createWords } from "./src/features/Clippy/words.ts";
      export { LINES } from "./src/features/Clippy/lines.ts";
      export { describeCopy } from "./src/features/Clippy/copied.ts";
      export { clippyData, clippyNames } from "./src/features/Clippy/data.ts";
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
const { createBrain, KEY, createWords, LINES, describeCopy, clippyData, clippyNames } =
  await import(url);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const TEXTS = { en: readJson("src/i18n/en/clippy.json") };
const words = createWords({ texts: TEXTS, names: clippyNames, lang: () => "en" });

const SECOND = 1000,
  MINUTE = 60 * SECOND;

function setup({ at = new Date(2026, 5, 10, 14, 0), seed = 1, chattiness } = {}) {
  let t = at.getTime(),
    s = seed;
  const map = new Map();
  const storage = {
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
    data: clippyData,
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
    said,
    map,
    go(type, more) {
      if (type === "open") keep(brain.handle({ type: "top", what: more.what }));
      const todo = keep(brain.handle({ type, ...more }));
      return has(todo, "ride-in") ? todo.concat(keep(brain.handle({ type: "here" }))) : todo;
    },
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
    now: () => t,
    count: (key) => brain.state().notes.filter((n) => n[1] === key).length,
  };
}
const has = (todo, what) => todo.some((x) => x.do === what);
const say = (todo) => todo.find((x) => x.do === "say");

test("describeCopy: kinds and thresholds", () => {
  const kind = (t) => describeCopy(t).kind;
  assert.equal(kind("hello@example.com"), "email");
  // An e-mail address is only an e-mail up to 160 characters.
  assert.equal(kind("a".repeat(148) + "@example.com"), "email");
  assert.equal(describeCopy("a".repeat(148) + "@example.com").chars, 160);
  assert.equal(kind("a".repeat(149) + "@example.com"), "plain");
  // A link up to 300 characters.
  assert.equal(kind("https://example.com/" + "a".repeat(280)), "link");
  assert.equal(describeCopy("https://example.com/" + "a".repeat(280)).chars, 300);
  assert.equal(kind("https://example.com/" + "a".repeat(281)), "plain");
  // Code signs.
  assert.equal(kind("const a = 1;\nrun(a);"), "code");
  assert.equal(kind('<div class="x">\n  {name}\n</div>'), "code");
  assert.equal(kind("npm run build"), "code");
  assert.equal(kind("git status"), "code");
  // One word.
  assert.equal(kind("nostalgic"), "single");
  assert.equal(kind("don't"), "single");
  assert.equal(kind("hello!"), "single");
  // Long text over 600 characters.
  assert.equal(kind("word ".repeat(120)), "plain");
  assert.equal(kind("word ".repeat(120) + "x"), "long");
  assert.equal(kind("word ".repeat(200)), "long");
  // Plain text.
  assert.equal(kind("1997, 2004, 2021"), "plain");
  assert.equal(kind("I like it; you do too."), "plain");
  // Trimming and nothing at all.
  assert.equal(describeCopy("  https://example.com  ").kind, "link");
  assert.equal(describeCopy("  https://example.com  ").chars, 19);
  assert.equal(describeCopy("  nostalgic ").kind, "single");
  assert.equal(describeCopy(""), null);
  assert.equal(describeCopy(" \n "), null);
});

test("copy: one word that is the whole element gets the plain remark, not copying.singleWord", () => {
  const c = setup({ chattiness: () => 0.8 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  const todo = c.go("copy", { text: "nostalgic", from: "projects", whole: true });
  assert.equal(say(todo).id, "copying.anythingElse");
  assert.equal(c.brain.state().session.copied.kind, "plain");
  assert.ok(!c.said.includes("copying.singleWord"));
});

test("copy: one word picked out of more text (whole omitted or false) is copying.singleWord", () => {
  for (const more of [{}, { whole: false }]) {
    const c = setup({ chattiness: () => 0.8 });
    c.go("arrive");
    c.go("open", { what: "projects" });
    const todo = c.go("copy", { text: "nostalgic", from: "projects", ...more });
    assert.equal(say(todo).id, "copying.singleWord", JSON.stringify(more));
    assert.equal(c.brain.state().session.copied.kind, "single");
  }
});

test("copy: whole:true with a sentence behaves as before", () => {
  const c = setup({ chattiness: () => 0.8 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  const todo = c.go("copy", { text: "Secret 1997", from: "projects", whole: true });
  assert.equal(say(todo).id, "copying.anythingElse");
  assert.equal(c.brain.state().session.copied.kind, "plain");
});

test("copy: the same word twice is copying.sameTextAgain", () => {
  const c = setup({ chattiness: () => 1 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  assert.equal(say(c.go("copy", { text: "nostalgic", from: "projects" })).id, "copying.singleWord");
  c.go("read");
  c.go("moved");
  c.wait(3 * MINUTE);
  const again = say(c.go("copy", { text: "nostalgic", from: "projects", whole: true }));
  assert.equal(again.id, "copying.sameTextAgain");
  assert.equal(c.brain.state().session.copied.kind, "same");
});

test("copy: a resume passage with empty text says its own remark and notes it", () => {
  const c = setup();
  c.go("arrive");
  c.go("open", { what: "resume" });
  const todo = c.go("copy", { text: "", from: "resume", part: "agents" });
  assert.equal(say(todo).id, "resume.copied.agents");
  assert.equal(c.count("copying.fromResume"), 1);
  assert.equal(c.count("copying.text"), 0);
  const copied = c.brain.state().session.copied;
  assert.deepEqual(copied, { kind: "part", chars: 0, part: "agents", from: "resume" });
  assert.equal(c.brain.state().session.copies, 1);
});

test("copy: empty text without a known resume passage is ignored", () => {
  const cases = [
    { text: "", from: "resume", part: "unknown" },
    { text: "", from: "resume" },
    { text: "   ", from: "resume" },
    { text: "", part: "agents" },
    { text: "   " },
  ];
  for (const more of cases) {
    const c = setup();
    c.go("arrive");
    c.go("open", { what: "resume" });
    c.said.length = 0;
    const before = c.brain.state().notes.length;
    c.go("copy", more);
    const state = c.brain.state();
    assert.equal(state.session.copies, 0, JSON.stringify(more));
    assert.equal(state.session.copied, null, JSON.stringify(more));
    assert.equal(state.copied.times, 0, JSON.stringify(more));
    assert.equal(state.notes.length, before, JSON.stringify(more));
    assert.deepEqual(c.said, [], JSON.stringify(more));
  }
});

test("copy: text from the terminal, the floppy or his log is ignored", () => {
  for (const from of ["terminal", "floppy", "log"]) {
    const c = setup();
    c.go("arrive");
    c.go("open", { what: "projects" });
    c.said.length = 0;
    const before = c.brain.state().notes.length;
    c.go("copy", { text: "a curious workshop", from });
    assert.equal(c.brain.state().session.copies, 0, from);
    assert.equal(c.brain.state().session.copied, null, from);
    assert.equal(c.brain.state().notes.length, before, from);
    assert.deepEqual(c.said, [], from);
  }
});

test("copy: two resume messages with empty text are never the same text again", () => {
  const c = setup({ chattiness: () => 1 });
  c.go("arrive");
  c.go("open", { what: "resume" });
  assert.equal(say(c.go("copy", { text: "", from: "resume", part: "agents" })).id, "resume.copied.agents");
  c.go("read");
  c.go("moved");
  c.wait(3 * MINUTE);
  // The same passage again: its line is already said this visit, but it is still a part, not "same".
  c.go("copy", { text: "", from: "resume", part: "agents" });
  assert.equal(c.brain.state().session.copied.kind, "part");
  assert.equal(c.count("copying.fromResume"), 2);
  c.go("read");
  c.go("moved");
  c.wait(3 * MINUTE);
  assert.equal(say(c.go("copy", { text: "", from: "resume", part: "search" })).id, "resume.copied.search");
  assert.equal(c.count("copying.fromResume"), 3);
  assert.equal(c.count("copying.text"), 0);
  for (const n of c.brain.state().notes)
    if (n[1] === "copying.text") assert.notEqual(n[2].what, "copying.what.same");
});

test("copy: the text itself is never stored, also with the whole flag", () => {
  const c = setup({ chattiness: () => 0.8 });
  c.go("arrive");
  c.go("open", { what: "projects" });
  assert.equal(say(c.go("copy", { text: "secretly", from: "projects", whole: true })).id, "copying.anythingElse");
  assert.doesNotMatch(
    (c.map.get(KEY) ?? "") + JSON.stringify(c.brain.thoughts()),
    /secret/i,
  );
});
