// Answer notes: engine facts, loader texts, session callback, memory, privacy and the log.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { core } from "./src/features/Clippy/answers/data/core.ts";
      export { language as languageEn } from "./src/features/Clippy/answers/data/language.en.ts";
      export { language as languageDe } from "./src/features/Clippy/answers/data/language.de.ts";
      export { language as languageTr } from "./src/features/Clippy/answers/data/language.tr.ts";
      export { more as moreEn } from "./src/features/Clippy/answers/data/more.en.ts";
      export { more as moreDe } from "./src/features/Clippy/answers/data/more.de.ts";
      export { more as moreTr } from "./src/features/Clippy/answers/data/more.tr.ts";
      export { create, assemble, team, redact } from "./src/features/Clippy/answers/engine.ts";
      export { createLoader, answerNoteText as defaultAnswerNoteText, loadNotes as defaultLoadNotes, subscribeNotes as defaultSubscribeNotes } from "./src/features/Clippy/answers/loader.ts";
      export { createSession } from "./src/features/Clippy/answers/session.ts";
      export {
        ANSWER_NOTE_PREFIX,
        storedAnswerNoteKey,
        isAnswerNoteKey,
        answerNoteOf,
      } from "./src/features/Clippy/answers/notes.ts";
      export { createBrain, KEY } from "./src/features/Clippy/brain.ts";
      export { createWords } from "./src/features/Clippy/words.ts";
      export {
        CLIPPY_TEXTS,
        renderClippyNotes,
        renderClippyLogFromRaw,
        renderClippyLog,
      } from "./src/features/Clippy/logText.ts";
      export { CLIPPY_KEY } from "./src/features/Clippy/clippyMemory.ts";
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
const mod = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
const {
  core,
  languageEn,
  languageDe,
  languageTr,
  moreEn,
  moreDe,
  moreTr,
  create,
  assemble,
  team,
  redact,
  createLoader,
  defaultAnswerNoteText,
  defaultLoadNotes,
  defaultSubscribeNotes,
  createSession,
  ANSWER_NOTE_PREFIX,
  storedAnswerNoteKey,
  isAnswerNoteKey,
  answerNoteOf,
  createBrain,
  KEY,
  createWords,
  CLIPPY_TEXTS,
  renderClippyNotes,
  renderClippyLogFromRaw,
  renderClippyLog,
  CLIPPY_KEY,
  LINES,
  describeCopy,
  clippyData,
  clippyNames,
} = mod;

const LANGS = ["en", "de", "tr"];
const languages = { en: languageEn, de: languageDe, tr: languageTr };
const mores = { en: moreEn, de: moreDe, tr: moreTr };
const IBAN = "DE89 3704 0044 0532 0130 00";
const PHONE = "0170 1234567";

function engineFor(lang) {
  const language = languages[lang];
  const data = assemble(
    {
      ...core,
      words: { [lang]: language.words },
      packed: { [lang]: language.packed },
      named: { [lang]: language.named },
      priors: { [lang]: language.priors },
      texts: { [lang]: language.texts },
    },
    lang,
  );
  const engine = create(data);
  engine.more(lang, mores[lang]);
  return engine;
}

function realSources() {
  const calls = { language: { en: 0, de: 0, tr: 0 }, more: { en: 0, de: 0, tr: 0 } };
  const sources = {
    engine: async () => ({ create, assemble, team, redact }),
    core: async () => ({ core }),
    language: Object.fromEntries(
      LANGS.map((lang) => [
        lang,
        async () => {
          calls.language[lang]++;
          return { language: languages[lang] };
        },
      ]),
    ),
    more: Object.fromEntries(
      LANGS.map((lang) => [
        lang,
        async () => {
          calls.more[lang]++;
          return { more: mores[lang] };
        },
      ]),
    ),
  };
  return { sources, calls };
}

function reply(over = {}) {
  return {
    text: "A line",
    key: "scene.fork",
    scene: "scene",
    fork: "fork",
    first: null,
    tail: null,
    then: null,
    action: null,
    gesture: null,
    effect: null,
    buttons: [],
    suggestions: [],
    change: null,
    note: null,
    ...over,
  };
}

function answerOf(replyOver = {}) {
  return { lang: "en", talk: { step: 1 }, reply: reply(replyOver) };
}

function memoryStorage() {
  const map = new Map();
  return {
    map,
    storage: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, value),
      removeItem: (key) => map.delete(key),
    },
  };
}

function brainOn(storage, now = () => 5000) {
  return createBrain({
    now,
    random: () => 0.5,
    storage,
    data: clippyData,
    lines: LINES,
    words: createWords({ texts: CLIPPY_TEXTS, names: clippyNames, lang: () => "en" }),
    describeCopy,
  });
}

function sessionOn(overrides = {}) {
  const notes = [];
  const session = createSession({
    adapter: {
      answer: async (text, options) =>
        overrides.answer ? overrides.answer(text, options) : answerOf(),
      choose: async () => answerOf(),
      press: async () => answerOf(),
      tick: async (talk) => ({ reply: null, talk }),
      redact: async (text) => redact(text),
      address: async () => "mail@example.test",
    },
    pageLang: () => "en",
    window: () => null,
    now: () => 1000,
    random: () => 0.25,
    setTimer: () => 0,
    clearTimer: () => {},
    onNote: overrides.onNote || ((note) => notes.push(note)),
  });
  return { session, notes };
}

const LOCALES = { en: "en-GB", de: "de-DE", tr: "tr-TR" };
const intl = (l, Ctor, options) => new Ctor(LOCALES[l], options);
const fmtClock = (l, t) =>
  intl(l, Intl.DateTimeFormat, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t);
const fmtDate = (l, t) => intl(l, Intl.DateTimeFormat, { dateStyle: "long" }).format(t);
const day1 = new Date(2026, 5, 10, 14, 0).getTime();
const day2 = new Date(2026, 5, 11, 9, 30).getTime();
const SECOND = 1000;

test("answer note keys carry the answers prefix and notes are validated", () => {
  assert.equal(ANSWER_NOTE_PREFIX, "answers.");
  assert.equal(storedAnswerNoteKey("iban.alone"), "answers.iban.alone");
  assert.equal(isAnswerNoteKey("answers.iban.alone"), true);
  assert.equal(isAnswerNoteKey("visit.back"), false);
  assert.equal(answerNoteOf(null), null);
  assert.equal(answerNoteOf("text"), null);
  assert.equal(answerNoteOf([]), null);
  assert.equal(answerNoteOf({}), null);
  assert.equal(answerNoteOf({ key: "" }), null);
  assert.equal(answerNoteOf({ key: 3 }), null);
  assert.deepEqual(answerNoteOf({ key: "iban.alone" }), { key: "iban.alone", facts: {} });
  assert.deepEqual(answerNoteOf({ key: "iban.alone", facts: ["x"] }), {
    key: "iban.alone",
    facts: {},
  });
  assert.deepEqual(
    answerNoteOf({
      key: "owes.amount",
      text: "not kept",
      facts: { money: { value: 20, currency: "EUR" } },
    }),
    { key: "owes.amount", facts: { money: { value: 20, currency: "EUR" } } },
  );
});

test("engine notes carry key, text and money facts", () => {
  const engine = engineFor("en");
  const options = { lang: "en", window: null, now: 0, random: () => 0, talk: null };
  const iban = engine.answer(IBAN, options);
  assert.equal(iban.reply.note.key, "iban.alone");
  assert.equal(typeof iban.reply.note.text, "string");
  assert.ok(iban.reply.note.text.includes("IBAN"));
  assert.deepEqual(iban.reply.note.facts, {});
  const owes = engine.answer("tell Alper he owes me 20 euros", options);
  assert.equal(owes.reply.note.key, "owes.amount");
  assert.equal(typeof owes.reply.note.text, "string");
  assert.deepEqual(owes.reply.note.facts, { money: { value: 20, currency: "EUR" } });
});

test("loader answerNoteText gives one text per language, null before loading and for unknown keys", async () => {
  assert.equal(typeof defaultAnswerNoteText, "function");
  assert.equal(typeof defaultLoadNotes, "function");
  assert.equal(typeof defaultSubscribeNotes, "function");
  const { sources, calls } = realSources();
  const loader = createLoader(sources);
  assert.equal(loader.answerNoteText("iban.alone", {}, "en"), null);
  await loader.loadNotes("en");
  assert.equal(calls.language.en, 1);
  assert.equal(calls.more.en, 1);
  assert.equal(
    loader.answerNoteText("iban.alone", {}, "en"),
    engineFor("en").data.texts.en.notes.iban.alone,
  );
  assert.equal(loader.answerNoteText("does.not.exist", {}, "en"), null);
  const texts = [loader.answerNoteText("iban.alone", {}, "en")];
  for (const lang of ["de", "tr"]) {
    await loader.loadNotes(lang);
    assert.equal(calls.language[lang], 1);
    assert.equal(calls.more[lang], 1);
    const text = loader.answerNoteText("iban.alone", {}, lang);
    assert.equal(text, engineFor(lang).data.texts[lang].notes.iban.alone, lang);
    texts.push(text);
  }
  assert.equal(new Set(texts).size, 3, "every language has its own note text");
  assert.equal(
    loader.answerNoteText("iban.alone", {}, "fr"),
    loader.answerNoteText("iban.alone", {}, "en"),
    "an unknown language falls back to English",
  );
});

test("loader answerNoteText formats money facts like the engine and leaves missing facts", async () => {
  const { sources } = realSources();
  const loader = createLoader(sources);
  const money = { value: 20, currency: "EUR" };
  for (const lang of LANGS) {
    await loader.loadNotes(lang);
    const engine = engineFor(lang);
    const template = engine.data.texts[lang].notes.owes.amount;
    const formatted = engine.value("money", {
      lang,
      m: { amount: money },
      talk: { amounts: [] },
    });
    assert.equal(
      loader.answerNoteText("owes.amount", { money }, lang),
      template.replace("{money}", () => formatted),
      lang,
    );
    assert.equal(loader.answerNoteText("owes.amount", {}, lang), template, lang + ": missing fact");
  }
});

test("loadNotes loads both parts and subscribeNotes notifies after each one", async () => {
  const { sources, calls } = realSources();
  const loader = createLoader(sources);
  const seen = [];
  const off = loader.subscribeNotes(() =>
    seen.push(loader.answerNoteText("iban.alone", {}, "en")),
  );
  await loader.loadNotes("en");
  assert.equal(calls.language.en, 1);
  assert.equal(calls.more.en, 1);
  assert.equal(seen.length, 2, "the first and the second part notify");
  assert.equal(seen[0], null, "the second part has not arrived at the first notification");
  assert.equal(seen[1], engineFor("en").data.texts.en.notes.iban.alone);
  off();
  await loader.loadNotes("de");
  assert.equal(seen.length, 2, "an unsubscribed listener is not called");
});

test("a throwing notes listener does not break loading", async () => {
  const { sources } = realSources();
  const loader = createLoader(sources);
  let called = 0;
  loader.subscribeNotes(() => {
    throw new Error("listener failed");
  });
  const off = loader.subscribeNotes(() => {
    called++;
  });
  await loader.loadNotes("en");
  assert.equal(called, 2);
  assert.equal(
    loader.answerNoteText("iban.alone", {}, "en"),
    engineFor("en").data.texts.en.notes.iban.alone,
  );
  off();
});

test("session reports a valid reply note once with key and facts, never the typed text", async () => {
  const note = {
    key: "owes.amount",
    text: "A note line.",
    facts: { money: { value: 20, currency: "EUR" } },
  };
  const { session, notes } = sessionOn({ answer: () => answerOf({ note }) });
  await session.send("my iban " + IBAN + " and phone " + PHONE);
  assert.equal(notes.length, 1);
  assert.deepEqual(notes[0], { key: "owes.amount", facts: { money: { value: 20, currency: "EUR" } } });
  assert.equal("text" in notes[0], false);
  const data = JSON.stringify(notes);
  for (const secret of [IBAN, PHONE, "DE89", "3704", "0170", "1234567"]) {
    assert.equal(data.includes(secret), false, secret);
  }
});

test("session does not call onNote without a valid reply note", async () => {
  const replies = [
    answerOf({ note: null }),
    answerOf({ note: {} }),
    answerOf({ note: { key: "" } }),
    answerOf({ note: { facts: { money: { value: 20, currency: "EUR" } } } }),
    answerOf(),
  ];
  const { session, notes } = sessionOn({ answer: () => replies.shift() || answerOf() });
  for (let i = 0; i < 5; i++) await session.send("message " + i);
  assert.deepEqual(notes, []);
});

test("answer-note writes [time, key, facts] into memory like a brain note and says nothing", () => {
  const { storage, map } = memoryStorage();
  const brain = brainOn(storage, () => 123456);
  const todo = brain.handle({
    type: "answer-note",
    key: "answers.owes.amount",
    facts: { money: { value: 20, currency: "EUR" } },
  });
  assert.equal(todo.some((action) => action.do === "say"), false);
  assert.deepEqual(brain.state().notes, [
    [123456, "answers.owes.amount", { money: { value: 20, currency: "EUR" } }],
  ]);
  assert.deepEqual(JSON.parse(map.get(KEY)).notes, brain.state().notes);
  brain.handle({ type: "answer-note", key: "answers.iban.alone" });
  assert.deepEqual(brain.state().notes[1], [123456, "answers.iban.alone", {}]);
});

test("typed private data stays out of the note data and Clippy's memory", async () => {
  const { storage, map } = memoryStorage();
  const brain = brainOn(storage);
  const received = [];
  const { session } = sessionOn({
    answer: () =>
      answerOf({
        note: {
          key: "iban.alone",
          text: "A note line.",
          facts: {},
        },
      }),
    onNote: (note) => {
      received.push(note);
      brain.handle({ type: "answer-note", key: storedAnswerNoteKey(note.key), facts: note.facts });
    },
  });
  const typed = "my iban " + IBAN + " and phone " + PHONE;
  const result = await session.send(typed);
  assert.equal(result.ok, true);
  assert.equal(received.length, 1);
  const noteJson = JSON.stringify(received);
  const memory = map.get(KEY) ?? "";
  for (const secret of [typed, IBAN, PHONE, "DE89", "3704", "0532", "0130", "0170", "1234567"]) {
    assert.equal(noteJson.includes(secret), false, "note data hides " + secret);
    assert.equal(memory.includes(secret), false, "memory hides " + secret);
  }
  assert.deepEqual(
    JSON.parse(memory).notes.map((entry) => [entry[1], entry[2]]),
    [["answers.iban.alone", {}]],
  );
});

test("log renders prefixed answer notes through the resolver, in the language, mixing ordinary notes", () => {
  const notes = [
    [day1, "visit.firstTime", {}],
    [day1 + SECOND, "answers.iban.alone", {}],
    [day1 + 2 * SECOND, "answers.unknown.note", {}],
    [day1 + 3 * SECOND, "answers.owes.amount", { money: { value: 20, currency: "EUR" } }],
    [day2, "visit.back", {}],
  ];
  const keys = [];
  const resolver = (key, facts, l) => {
    keys.push(key);
    if (key === "iban.alone") return "IBAN note " + l;
    if (key === "owes.amount") return "Owes " + facts.money.value + " " + facts.money.currency + " " + l;
    return null;
  };
  for (const l of LANGS) {
    const rendered = renderClippyNotes(notes, l, resolver);
    const first = renderClippyNotes([notes[0]], l);
    const back = renderClippyNotes([notes[4]], l);
    assert.ok(rendered.startsWith(first + "\n"), l + ": ordinary note first");
    assert.ok(
      rendered.includes(fmtClock(l, day1 + SECOND) + "  IBAN note " + l),
      l + ": answer note line",
    );
    assert.ok(
      rendered.includes(fmtClock(l, day1 + 3 * SECOND) + "  Owes 20 EUR " + l),
      l + ": money note line",
    );
    assert.equal(rendered.includes("unknown"), false, l + ": unresolved entry skipped");
    assert.ok(
      rendered.includes("\n" + fmtDate(l, day2) + "\n" + back),
      l + ": day header and ordinary note after the answers",
    );
    assert.equal(
      rendered,
      renderClippyNotes(
        notes.filter(([, key]) => key !== "answers.unknown.note"),
        l,
        resolver,
      ),
      l + ": skipping the unresolved entry leaves no gap",
    );
    const ordinaryOnly = renderClippyNotes([notes[0], notes[4]], l);
    assert.equal(renderClippyNotes(notes, l), ordinaryOnly, l + ": no resolver skips answer notes");
    const strict = () => {
      throw new Error("the resolver was asked for an ordinary note");
    };
    assert.equal(
      renderClippyNotes([notes[0], notes[4]], l, strict),
      ordinaryOnly,
      l + ": ordinary notes never reach the resolver",
    );
  }
  assert.ok(keys.includes("iban.alone"));
  assert.equal(keys.some((key) => key.startsWith(ANSWER_NOTE_PREFIX)), false);
  assert.notEqual(
    renderClippyNotes(notes, "en", resolver),
    renderClippyNotes(notes, "de", resolver),
  );
});

test("renderClippyLogFromRaw and renderClippyLog resolve answer notes from storage", () => {
  const notes = [
    [day1, "visit.firstTime", {}],
    [day1 + SECOND, "answers.iban.alone", {}],
  ];
  const raw = JSON.stringify({ version: 4, notes });
  const storage = { getItem: (key) => (key === CLIPPY_KEY ? raw : null) };
  const resolver = (key, _facts, l) => (key === "iban.alone" ? "IBAN note " + l : null);
  for (const l of LANGS) {
    const expected = renderClippyNotes(notes, l, resolver);
    assert.equal(renderClippyLogFromRaw(raw, l, resolver), expected, l);
    assert.equal(renderClippyLog(l, storage, resolver), expected, l);
    assert.equal(renderClippyLogFromRaw(raw, l), renderClippyNotes([notes[0]], l), l);
    assert.equal(renderClippyLog(l, storage), renderClippyNotes([notes[0]], l), l);
  }
});

test("words noteText supplies a finished note sentence and leaves ordinary notes unchanged", () => {
  const seen = [];
  const words = createWords({
    texts: CLIPPY_TEXTS,
    names: clippyNames,
    lang: () => "en",
    noteText: (key, facts) => {
      seen.push(key);
      return key === "answers.example" ? "Finished " + facts.n : null;
    },
  });
  const notes = [
    [day1, "answers.example", { n: 7 }],
    [day1 + SECOND, "visit.firstTime", {}],
  ];
  const rendered = words.log(notes);
  assert.ok(rendered.startsWith(fmtClock("en", day1) + "  Finished 7\n"));
  assert.ok(
    rendered.includes(renderClippyNotes([notes[1]], "en")),
    "the ordinary note still comes from clippy.json",
  );
  assert.deepEqual(seen, ["answers.example", "visit.firstTime"]);
});
