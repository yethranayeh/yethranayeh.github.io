// Clippy's log text: rendering notes in every language, the memory snapshot and the update helper.
// Expected sentences are read from src/i18n/<lang>/clippy.json, never repeated here.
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
        renderClippyNotes,
        renderClippyLogFromRaw,
        renderClippyLog,
        nextClippyLogUpdate,
        clippyLanguage,
        currentClippyLanguage,
        CLIPPY_TEXTS,
      } from "./src/features/Clippy/logText.ts";
      export {
        CLIPPY_KEY,
        CLIPPY_MEMORY_EVENT,
        CLIPPY_SAVE_EVENT,
        readClippyMemoryText,
        clippyNotesFromMemory,
        readClippyNotes,
        hasClippyNotes,
        notifyClippyMemoryChanged,
        requestClippyNotesSaved,
        subscribeClippyMemory,
      } from "./src/features/Clippy/clippyMemory.ts";
      export { clippyNames } from "./src/features/Clippy/data.ts";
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
  renderClippyNotes,
  renderClippyLogFromRaw,
  renderClippyLog,
  nextClippyLogUpdate,
  clippyLanguage,
  currentClippyLanguage,
  CLIPPY_KEY,
  CLIPPY_MEMORY_EVENT,
  CLIPPY_SAVE_EVENT,
  readClippyMemoryText,
  clippyNotesFromMemory,
  readClippyNotes,
  hasClippyNotes,
  clippyNames,
} = await import(url);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const LANGS = ["en", "de", "tr"];
const TEXTS = Object.fromEntries(LANGS.map((l) => [l, readJson(`src/i18n/${l}/clippy.json`)]));
const LOCALES = { en: "en-GB", de: "de-DE", tr: "tr-TR" };
const SECOND = 1000,
  MINUTE = 60 * SECOND;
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

function expectedLog(notes, l) {
  let day = null;
  return notes
    .map(([t, key, facts]) => {
      const midnight = new Date(t).setHours(0, 0, 0, 0);
      const head = day !== null && midnight !== day ? "\n" + fmtDate(l, t) + "\n" : "";
      day = midnight;
      return head + fmtClock(l, t) + "  " + fill(l, "notes", key, facts);
    })
    .join("\n");
}

const day1 = new Date(2026, 5, 10, 14, 0).getTime();
const day2 = new Date(2026, 5, 11, 9, 30).getTime();
const NOTES = [
  [day1, "visit.firstTime", {}],
  [day1 + 5 * SECOND, "touched.carried", { duration: 5000 }],
  [day1 + 5 * SECOND, "opened.window", { window: "resume" }],
  [day1 + 8 * SECOND, "visit.gone", { duration: 3 * MINUTE }],
  [day2, "visit.back", {}],
];

test("renderClippyNotes renders the notes like the brain, in every language", () => {
  for (const l of LANGS) {
    const rendered = renderClippyNotes(NOTES, l);
    assert.equal(rendered, expectedLog(NOTES, l), l);
    assert.ok(rendered.includes("\n" + fmtDate(l, day2) + "\n"), l + ": date header between days");
    assert.ok(rendered.includes(fmtClock(l, day2) + "  "), l + ": clock format");
    assert.ok(rendered.includes(fmtDuration(l, 5000)), l + ": duration formatted by language");
    assert.ok(
      rendered.indexOf(fill(l, "notes", "touched.carried", { duration: 5000 })) <
        rendered.indexOf(fill(l, "notes", "opened.window", { window: "resume" })),
      l + ": same-time order preserved",
    );
    assert.equal(renderClippyNotes([], l), "", l + ": no notes, no text");
  }
  assert.notEqual(renderClippyNotes(NOTES, "en"), renderClippyNotes(NOTES, "de"));
  assert.notEqual(renderClippyNotes(NOTES, "en"), renderClippyNotes(NOTES, "tr"));
});

test("renderClippyLogFromRaw and renderClippyLog render stored notes", () => {
  const raw = JSON.stringify({ version: 4, notes: NOTES });
  const storage = { getItem: (key) => (key === CLIPPY_KEY ? raw : null) };
  for (const l of LANGS) {
    assert.equal(renderClippyLogFromRaw(raw, l), expectedLog(NOTES, l), l);
    assert.equal(renderClippyLog(l, storage), expectedLog(NOTES, l), l);
    for (const bad of [null, "", "not json", "{}", "[]"]) {
      assert.equal(renderClippyLogFromRaw(bad, l), "", `${l}: ${bad}`);
      assert.equal(renderClippyLog(l, { getItem: () => bad }), "", `${l}: ${bad}`);
    }
  }
});

test("clippyNotesFromMemory keeps only well-formed entries and storage reads are safe", () => {
  assert.deepEqual(clippyNotesFromMemory(null), []);
  assert.deepEqual(clippyNotesFromMemory(""), []);
  assert.deepEqual(clippyNotesFromMemory("{"), []);
  assert.deepEqual(clippyNotesFromMemory("null"), []);
  assert.deepEqual(clippyNotesFromMemory("[]"), []);
  assert.deepEqual(clippyNotesFromMemory(JSON.stringify({ version: 4 })), []);
  assert.deepEqual(clippyNotesFromMemory(JSON.stringify({ version: 4, notes: "nope" })), []);

  const good = [123, "visit.firstTime", { away: 2000 }];
  const mixed = [
    good,
    ["not a number", "visit.back", {}],
    "not a valid entry",
    [123, 42, {}],
    [123, "visit.back", null],
    [123, "visit.back", []],
    [123, "visit.back", "facts"],
    [123, "visit.back"],
    [123, "visit.back", {}, "extra"],
    null,
  ];
  const rawMixed =
    '{"version":4,"notes":[' +
    [
      JSON.stringify(good),
      JSON.stringify(["not a number", "visit.back", {}]),
      '[1e999,"visit.back",{}]',
      ...mixed.slice(2).map((entry) => JSON.stringify(entry)),
    ].join(",") +
    "]}";
  assert.deepEqual(clippyNotesFromMemory(rawMixed), [good]);
  assert.deepEqual(
    clippyNotesFromMemory(JSON.stringify({ version: 4, notes: mixed })),
    [good],
  );

  const store = (raw) => ({ getItem: (key) => (key === CLIPPY_KEY ? raw : null) });
  assert.deepEqual(readClippyNotes(store(null)), []);
  assert.equal(hasClippyNotes(store(null)), false);
  assert.equal(hasClippyNotes(store("not json")), false);
  assert.equal(hasClippyNotes(store(JSON.stringify({ version: 4, notes: [] }))), false);
  assert.equal(hasClippyNotes(store(JSON.stringify({ version: 4, notes: mixed }))), true);
  assert.deepEqual(readClippyNotes(store(JSON.stringify({ version: 4, notes: mixed }))), [good]);
  assert.equal(readClippyMemoryText(store("raw")), "raw");
  assert.equal(readClippyMemoryText({ getItem() { throw new Error("blocked"); } }), null);
  assert.equal(hasClippyNotes({ getItem() { throw new Error("blocked"); } }), false);
  assert.equal(
    clippyLanguage(undefined),
    "en",
  );
  assert.equal(clippyLanguage("de"), "de");
  assert.equal(clippyLanguage("tr"), "tr");
  assert.equal(clippyLanguage("fr"), "en");
  assert.equal(typeof currentClippyLanguage(), "string");
  assert.ok(LANGS.includes(currentClippyLanguage()));
  assert.equal(CLIPPY_MEMORY_EVENT, "clippy-memory-changed");
  assert.equal(CLIPPY_SAVE_EVENT, "clippy-notes-save");
  assert.equal(CLIPPY_KEY, "portfolio-clippy");
});

test("memory snapshot uses globalThis.localStorage safely when present and absent", () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: (key) => (key === CLIPPY_KEY ? "stored" : null) },
      configurable: true,
      writable: true,
    });
    assert.equal(readClippyMemoryText(), "stored");
    assert.equal(hasClippyNotes(), false);

    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem() { throw new Error("blocked"); } },
      configurable: true,
      writable: true,
    });
    assert.equal(readClippyMemoryText(), null);

    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key) =>
          key === CLIPPY_KEY ? JSON.stringify({ version: 4, notes: NOTES }) : null,
      },
      configurable: true,
      writable: true,
    });
    assert.equal(hasClippyNotes(), true);
    for (const l of LANGS) assert.equal(renderClippyLog(l), expectedLog(NOTES, l));
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete globalThis.localStorage;
  }
});

test("nextClippyLogUpdate keeps unsaved typing unless replaced or clean", () => {
  assert.deepEqual(nextClippyLogUpdate({ shown: "a", draft: "a", next: "a" }), {
    shown: "a",
    draft: "a",
    changed: false,
  });
  assert.deepEqual(nextClippyLogUpdate({ shown: "a", draft: "a typed", next: "a" }), {
    shown: "a",
    draft: "a typed",
    changed: false,
  });
  assert.deepEqual(nextClippyLogUpdate({ shown: "one", draft: "one", next: "one\ntwo" }), {
    shown: "one\ntwo",
    draft: "one\ntwo",
    changed: true,
  });
  assert.deepEqual(
    nextClippyLogUpdate({ shown: "one", draft: "one edited", next: "one\ntwo" }),
    {
      shown: "one\ntwo",
      draft: "one edited\ntwo",
      changed: true,
    },
  );
  assert.deepEqual(
    nextClippyLogUpdate({ shown: "one", draft: "one edited", next: "language changed" }),
    {
      shown: "language changed",
      draft: "one edited",
      changed: true,
    },
  );
  assert.deepEqual(
    nextClippyLogUpdate({ shown: "one", draft: "one", next: "language changed" }),
    {
      shown: "language changed",
      draft: "language changed",
      changed: true,
    },
  );
  assert.deepEqual(
    nextClippyLogUpdate({
      shown: "one",
      draft: "one edited",
      next: "one edited\nsaved",
      replace: true,
    }),
    {
      shown: "one edited\nsaved",
      draft: "one edited\nsaved",
      changed: true,
    },
  );
  assert.deepEqual(
    nextClippyLogUpdate({ shown: "", draft: "typed", next: "new notes", replace: false }),
    {
      shown: "new notes",
      draft: "typednew notes",
      changed: true,
    },
  );
});
