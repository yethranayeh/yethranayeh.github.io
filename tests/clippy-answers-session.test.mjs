import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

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
      export { createLoader, asClippyLang, loadParts, load as loaderLoad, answer as loaderAnswer, choose as loaderChoose, press as loaderPress, tick as loaderTick, redact as loaderRedact, address as loaderAddress } from "./src/features/Clippy/answers/loader.ts";
      export { createSession, lastMessages, VISIBLE_MESSAGES } from "./src/features/Clippy/answers/session.ts";
      export { mapAction, mapEffect, mapIntents, CLIPPY_SITE_URL, CLIPPY_LOG_PATH } from "./src/features/Clippy/answers/actions.ts";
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
  asClippyLang,
  loaderRedact,
  loaderAddress,
  createSession,
  lastMessages,
  VISIBLE_MESSAGES,
  mapAction,
  mapEffect,
  mapIntents,
  CLIPPY_SITE_URL,
  CLIPPY_LOG_PATH,
} = mod;
const languages = { en: languageEn, de: languageDe, tr: languageTr };
const mores = { en: moreEn, de: moreDe, tr: moreTr };

const IBAN = "DE89 3704 0044 0532 0130 00";

function realSources({ failLanguage = {}, failMore = {} } = {}) {
  const calls = { language: { en: 0, de: 0, tr: 0 }, more: { en: 0, de: 0, tr: 0 } };
  const events = [];
  const sources = {
    engine: async () => ({ create, assemble, team, redact }),
    core: async () => ({ core }),
    language: Object.fromEntries(
      ["en", "de", "tr"].map((lang) => [
        lang,
        async () => {
          calls.language[lang]++;
          events.push("language:" + lang);
          if (calls.language[lang] <= (failLanguage[lang] || 0)) throw new Error("language failed");
          return { language: languages[lang] };
        },
      ]),
    ),
    more: Object.fromEntries(
      ["en", "de", "tr"].map((lang) => [
        lang,
        async () => {
          calls.more[lang]++;
          events.push("more:" + lang);
          if (calls.more[lang] <= (failMore[lang] || 0)) throw new Error("more failed");
          return { more: mores[lang] };
        },
      ]),
    ),
  };
  return { sources, calls, events };
}

const adapterOf = (loader) => ({
  answer: loader.answer,
  choose: loader.choose,
  press: loader.press,
  tick: loader.tick,
  redact: loader.redact,
  address: loader.address,
});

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
    ...over,
  };
}

function answerOf(replyOver = {}, over = {}) {
  return { lang: "en", talk: { step: 1 }, reply: reply(replyOver), ...over };
}

function harness(overrides = {}) {
  const calls = { answer: [], choose: [], press: [], tick: [], redact: [], address: 0 };
  const timers = new Map();
  const cleared = [];
  let timerId = 0;
  let now = overrides.now ?? 1000;
  const adapter = {
    async answer(text, options) {
      calls.answer.push({ text, options });
      return overrides.answer
        ? overrides.answer(text, options, calls)
        : answerOf({}, { lang: options.lang });
    },
    async choose(id, options) {
      calls.choose.push({ id, options });
      return overrides.choose
        ? overrides.choose(id, options)
        : answerOf({}, { lang: options.lang });
    },
    async press(to, options) {
      calls.press.push({ to, options });
      return overrides.press ? overrides.press(to, options) : answerOf({}, { lang: options.lang });
    },
    async tick(talk, options) {
      calls.tick.push({ talk, options });
      return overrides.tick
        ? overrides.tick(talk, options)
        : { reply: null, talk: { ...talk, ticked: true } };
    },
    async redact(text, lang) {
      calls.redact.push({ text, lang });
      return overrides.redact ? overrides.redact(text, lang) : redact(text);
    },
    async address() {
      calls.address++;
      return overrides.address ? overrides.address() : "mail@example.test";
    },
  };
  const session = createSession({
    adapter,
    pageLang: overrides.pageLang || (() => "en"),
    window: overrides.window || (() => "terminal"),
    now: () => now,
    random: overrides.random || (() => 0.25),
    setTimer(fn, ms) {
      const id = ++timerId;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimer(id) {
      cleared.push(id);
      timers.delete(id);
    },
  });
  return {
    session,
    calls,
    timers,
    cleared,
    setNow: (value) => {
      now = value;
    },
    runTimer(id) {
      const entry = timers.get(id);
      if (entry) {
        timers.delete(id);
        entry.fn();
      }
    },
  };
}

const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

test("start seeds the clicked remark once", () => {
  const { session } = harness();
  const first = session.start("Remark");
  assert.deepEqual(
    first.messages.map((m) => [m.from, m.text]),
    [["clippy", "Remark"]],
  );
  const again = session.start("Other");
  assert.equal(again.messages.length, 1);
  assert.equal(again.messages[0].text, "Remark");
});

test("send redacts the visitor line, passes raw to the engine, and splits first, text and tail", async () => {
  const { session, calls } = harness({
    answer: () =>
      answerOf({
        first: { text: "Before" },
        text: "Main",
        tail: { key: "tail", text: "After" },
      }),
  });
  session.start("Remark");
  const res = await session.send("  my text  ");
  assert.equal(res.ok, true);
  assert.equal(calls.redact.at(-1).text, "my text");
  assert.equal(calls.redact.at(-1).lang, "en");
  assert.equal(calls.answer.at(-1).text, "my text");
  const options = calls.answer.at(-1).options;
  assert.equal(options.lang, "en");
  assert.equal(options.talk, null);
  assert.equal(options.window, "terminal");
  assert.equal(options.now, 1000);
  assert.equal(options.random, 0.25);
  const state = session.getState();
  assert.deepEqual(
    state.messages.map((m) => [m.from, m.text]),
    [
      ["clippy", "Remark"],
      ["visitor", "my text"],
      ["clippy", "Before"],
      ["clippy", "Main"],
      ["clippy", "After"],
    ],
  );
  assert.deepEqual(state.talk, { step: 1 });
  assert.equal(state.busy, false);
  assert.equal(state.error, null);
  assert.equal(state.reply.key, "scene.fork");
});

test("blank input is ignored", async () => {
  const { session, calls } = harness();
  const res = await session.send("   ");
  assert.equal(res.ok, true);
  assert.equal(calls.answer.length, 0);
  assert.equal(session.getState().messages.length, 0);
});

test("visitor private values are never stored unredacted in visible messages", async () => {
  const raw =
    "IBAN " +
    IBAN +
    " card 4111 1111 1111 1111 call +49 30 12345678 mail me@example.com at Hauptstraße 12, 10115 Berlin";
  const { session, calls } = harness({ answer: () => answerOf({ text: "Noted" }) });
  await session.send(raw);
  assert.equal(calls.answer.at(-1).text, raw);
  const state = session.getState();
  const visitor = state.messages.find((m) => m.from === "visitor");
  assert.ok(visitor);
  assert.match(visitor.text, /\[private\]/);
  const stored = JSON.stringify(state);
  for (const secret of [
    IBAN,
    "4111 1111 1111 1111",
    "+49 30 12345678",
    "me@example.com",
    "Hauptstraße 12",
  ]) {
    assert.equal(stored.includes(secret), false, secret);
  }
});

test("the last-six helper returns the newest messages as copies", () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, from: "clippy", text: "m" + i }));
  const last = lastMessages(many);
  assert.equal(last.length, VISIBLE_MESSAGES);
  assert.deepEqual(
    last.map((m) => m.id),
    [4, 5, 6, 7, 8, 9],
  );
  last[0].text = "changed";
  assert.equal(many[3].text, "m3");
  assert.equal(lastMessages(many, 0).length, 0);
});

test("offers: buttons ask vs press, suggestions choose, change language", async () => {
  const { session, calls } = harness({
    answer: () =>
      answerOf(
        {
          buttons: [
            { id: "offer", to: "do:open:resume", label: "Open resume" },
            { id: "which", ask: true, label: "Which one?" },
          ],
          suggestions: [{ id: "resume:zinn", label: "Zinn" }],
          change: { lang: "de", label: "Deutsch" },
        },
        { lang: "de" },
      ),
  });
  await session.send("hello");
  const offers = session.getState().offers;
  assert.deepEqual(
    offers.buttons.map((b) => [b.id, b.to, b.ask]),
    [
      ["offer", "do:open:resume", false],
      ["which", undefined, true],
    ],
  );
  assert.deepEqual(offers.suggestions, [{ id: "resume:zinn", label: "Zinn" }]);
  assert.deepEqual(offers.change, { lang: "de", label: "Deutsch" });

  await session.press(offers.buttons[0]);
  assert.equal(calls.press.at(-1).to, "do:open:resume");
  assert.equal(calls.press.at(-1).options.lang, "de");
  assert.equal(session.getState().messages.at(-2).text, "Open resume");

  await session.press(offers.buttons[1]);
  assert.equal(calls.answer.at(-1).text, "Which one?");
  assert.equal(calls.answer.at(-1).options.lang, "en");

  await session.choose("resume:zinn", "Zinn");
  assert.equal(calls.choose.at(-1).id, "resume:zinn");
  assert.equal(calls.choose.at(-1).options.lang, "de");
  assert.equal(session.getState().messages.at(-2).text, "Zinn");

  await session.send("again");
  assert.equal(calls.answer.at(-1).options.lang, "en");

  session.changeLanguage("de");
  assert.equal(session.getState().language, "de");
  assert.equal(session.getState().offers.change, null);
  assert.deepEqual(session.drainIntents(), [{ type: "language", lang: "de" }]);
  assert.deepEqual(session.drainIntents(), []);
});

test("tick timer fires, updates talk and appends the second message", async () => {
  const { session, calls, timers, setNow, runTimer } = harness({
    answer: () =>
      answerOf({
        then: { key: "later", text: "Later", due: 1500, interrupted: "drop" },
      }),
    tick: (talk) => ({ reply: { text: "Later" }, talk: { ...talk, waited: true } }),
  });
  await session.send("hello");
  assert.equal(timers.size, 1);
  const [[id, entry]] = [...timers.entries()];
  assert.equal(entry.ms, 1500 - 1000 + 20);
  setNow(1500);
  runTimer(id);
  await flush();
  assert.equal(calls.tick.length, 1);
  assert.deepEqual(calls.tick[0].talk, { step: 1 });
  assert.equal(calls.tick[0].options.now, 1500);
  const state = session.getState();
  assert.equal(state.messages.at(-1).text, "Later");
  assert.equal(state.talk.waited, true);
});

test("a new send, choose, press or close cancels the tick timer", async () => {
  const scripted = [
    answerOf({ then: { due: 2000, text: "Later" } }),
    answerOf(),
    answerOf({ then: { due: 2000, text: "Later" } }),
    answerOf({ then: { due: 2000, text: "Later" } }),
  ];
  const { session, calls, timers, cleared } = harness({
    answer: () => scripted.shift() || answerOf(),
    choose: () => answerOf(),
    press: () => answerOf(),
    tick: () => {
      throw new Error("tick must not run");
    },
  });
  await session.send("one");
  const firstId = [...timers.keys()][0];
  assert.ok(firstId);
  await session.send("two");
  assert.ok(cleared.includes(firstId));
  assert.equal(timers.size, 0);
  await session.send("three");
  const nextId = [...timers.keys()][0];
  await session.choose("resume", "Resume");
  assert.ok(cleared.includes(nextId));
  await session.send("four");
  const lastId = [...timers.keys()][0];
  session.close();
  assert.ok(cleared.includes(lastId));
  assert.equal(timers.size, 0);
  assert.equal(calls.tick.length, 0);
});

test("failures keep the typed text, set the error state, keep messages and talk, and retry", async () => {
  let fail = false;
  const { session, calls } = harness({
    answer: (text, _options) => {
      if (fail) throw new Error("boom " + text);
      return answerOf({ text: "Answer " + text }, { talk: { step: text } });
    },
  });
  await session.send("first");
  const before = session.getState();
  assert.equal(before.talk.step, "first");
  fail = true;
  const res = await session.send("  second  ");
  assert.equal(res.ok, false);
  assert.equal(res.keepText, "  second  ");
  const failed = session.getState();
  assert.equal(failed.error, "failed");
  assert.equal(failed.busy, false);
  assert.deepEqual(failed.talk, { step: "first" });
  assert.deepEqual(failed.messages, before.messages);
  assert.equal(JSON.stringify(failed).includes("second"), false);
  fail = false;
  const retry = await session.send("second");
  assert.equal(retry.ok, true);
  const after = session.getState();
  assert.equal(after.error, null);
  assert.equal(after.talk.step, "second");
  assert.equal(after.messages.filter((m) => m.from === "visitor").length, 2);
  assert.equal(calls.answer.length, 3);
});

test("actions and effects become ordered intents; email needs the address", async () => {
  const replies = [
    answerOf({ action: { do: "open", what: "zinn", how: "now" }, effect: "rain" }),
    answerOf({ action: { do: "email", how: "now" } }),
    answerOf({ action: { do: "leave", what: "clippy", how: "now" } }),
    answerOf({ action: { do: "open", what: "resume", how: "button" } }),
    answerOf({ action: { do: "language", what: "de" } }),
  ];
  const { session, calls } = harness({ answer: () => replies.shift() || answerOf() });
  await session.send("one");
  assert.deepEqual(session.drainIntents(), [
    { type: "open-project", id: "zinn" },
    { type: "rain" },
  ]);
  assert.equal(calls.address, 0);
  await session.send("two");
  assert.deepEqual(session.drainIntents(), [{ type: "email", address: "mail@example.test" }]);
  assert.equal(calls.address, 1);
  await session.send("three");
  assert.deepEqual(session.drainIntents(), [{ type: "leave" }]);
  await session.send("four");
  assert.deepEqual(session.drainIntents(), []);
  await session.send("five");
  assert.deepEqual(session.drainIntents(), [{ type: "language", lang: "de" }]);
});

test("close clears messages, offers, talk, error, intents and reply", async () => {
  const { session } = harness({
    answer: () =>
      answerOf({
        buttons: [{ id: "a", label: "A", ask: true }],
        suggestions: [{ id: "s", label: "S" }],
        change: { lang: "de", label: "DE" },
        action: { do: "open", what: "resume", how: "now" },
        gesture: "Wave",
      }),
  });
  await session.send("hello");
  session.changeLanguage("de");
  assert.ok(session.getState().messages.length > 0);
  session.close();
  const state = session.getState();
  assert.deepEqual(state.messages, []);
  assert.deepEqual(state.offers, { buttons: [], suggestions: [], change: null });
  assert.equal(state.talk, null);
  assert.equal(state.error, null);
  assert.equal(state.busy, false);
  assert.equal(state.reply, null);
  assert.equal(state.language, null);
  assert.deepEqual(session.drainIntents(), []);
});

test("the loader loads first before second and retries after a failed part", async () => {
  const { sources, calls, events } = realSources();
  const loader = createLoader(sources);
  const res = await loader.answer("show me zinn", { lang: "en", now: 0, random: 0 });
  assert.ok(res.reply && typeof res.reply.text === "string");
  assert.equal(calls.language.en, 1);
  assert.equal(calls.more.en, 1);
  assert.equal(events[0], "language:en");
  assert.equal(events[1], "more:en");
  await loader.loadParts("en").first;
  await loader.loadParts("en").second;
  assert.equal(calls.language.en, 1);
  assert.equal(calls.more.en, 1);
});

test("a failed second part rejects and the next call loads again", async () => {
  const { sources, calls } = realSources({ failMore: { en: 1 } });
  const loader = createLoader(sources);
  await assert.rejects(loader.answer("show me zinn", { lang: "en", now: 0, random: 0 }));
  assert.equal(calls.more.en, 1);
  const res = await loader.answer("show me zinn", { lang: "en", now: 0, random: 0 });
  assert.ok(res.reply);
  assert.equal(calls.more.en, 2);
  assert.equal(calls.language.en, 2);
});

test("a failed first part rejects and a later loadParts loads again", async () => {
  const { sources, calls } = realSources({ failLanguage: { de: 1 } });
  const loader = createLoader(sources);
  const failed = loader.loadParts("de");
  const settled = await Promise.allSettled([failed.first, failed.second]);
  assert.equal(settled[0].status, "rejected");
  assert.equal(settled[1].status, "rejected");
  assert.equal(calls.language.de, 1);
  const retried = loader.loadParts("de");
  await retried.first;
  await retried.second;
  assert.equal(calls.language.de, 2);
  assert.equal(calls.more.de, 1);
});

test("session with the real loader waits for the needed part in a send", async () => {
  const { sources, calls, events } = realSources();
  const loader = createLoader(sources);
  const session = createSession({
    adapter: adapterOf(loader),
    pageLang: () => "en",
    now: () => 0,
    random: () => 0,
  });
  const res = await session.send("show me zinn");
  assert.equal(res.ok, true);
  const state = session.getState();
  assert.equal(state.error, null);
  assert.ok(state.messages.some((m) => m.from === "visitor" && m.text === "show me zinn"));
  assert.ok(state.messages.some((m) => m.from === "clippy"));
  assert.equal(calls.more.en, 1);
  assert.ok(events.indexOf("language:en") < events.indexOf("more:en"));
});

test("loader redacts, gives the address and maps unknown languages to English", async () => {
  const { sources } = realSources();
  const loader = createLoader(sources);
  const masked = await loader.redact("my iban is " + IBAN);
  assert.match(masked, /\[private\]/);
  assert.equal(await loader.address(), core.address);
  assert.equal(asClippyLang("fr"), "en");
  assert.equal(asClippyLang("de"), "de");
  assert.equal(asClippyLang("tr"), "tr");
  const defaultMask = await loaderRedact("call 0170 1234567");
  assert.equal(typeof defaultMask, "string");
  assert.ok(loaderAddress);
});

test("loader does not loop forever when the team asks for missing data", async () => {
  let langSeen = null;
  const sources = {
    engine: async () => ({
      create: () => ({}),
      assemble: () => ({}),
      team: (_get, _words) => ({
        answer: (_text, options) => {
          langSeen = options.lang;
          return { needs: 1, lang: "xx" };
        },
        choose: () => ({ needs: 1, lang: "xx" }),
        press: () => ({ needs: 1, lang: "xx" }),
        tick: () => ({ reply: null, talk: {} }),
        tongueOf: () => null,
      }),
      redact: (text) => text,
    }),
    core: async () => ({ core }),
    language: Object.fromEntries(
      ["en", "de", "tr"].map((lang) => [lang, async () => ({ language: languages[lang] })]),
    ),
    more: Object.fromEntries(
      ["en", "de", "tr"].map((lang) => [lang, async () => ({ more: mores[lang] })]),
    ),
  };
  const loader = createLoader(sources);
  await assert.rejects(loader.answer("hello", { lang: "fr" }));
  assert.equal(langSeen, "en");
});

test("action mapper covers every open target, link, email, language, leave and effect", () => {
  for (const windowKey of [
    "resume",
    "projects",
    "computer",
    "terminal",
    "experiences",
    "winamp",
    "vigenereCipher",
  ]) {
    assert.deepEqual(mapAction({ do: "open", what: windowKey }), {
      type: "open-window",
      window: windowKey,
    });
  }
  assert.deepEqual(mapAction({ do: "open", what: "notepad" }), {
    type: "open-log",
    path: CLIPPY_LOG_PATH,
  });
  assert.deepEqual(mapAction({ do: "open", what: "blog" }), { type: "open-blog" });
  assert.deepEqual(mapAction({ do: "open", what: "latest" }), { type: "open-blog" });
  assert.deepEqual(mapAction({ do: "open", what: "blogger-to-sanity" }), { type: "open-blog" });
  for (const id of ["zinn", "playertype", "sarmal", "shades-of-space"]) {
    assert.deepEqual(mapAction({ do: "open", what: id }), { type: "open-project", id });
  }
  assert.deepEqual(mapAction({ do: "open", what: "benchdown" }), {
    type: "open-link",
    url: "https://yethranayeh.github.io/benchdown/",
  });
  assert.deepEqual(mapAction({ do: "open", what: "steerdown" }), {
    type: "open-link",
    url: "https://steerdown.pages.dev",
  });
  assert.deepEqual(mapAction({ do: "open", what: "react95-tailwind" }), {
    type: "open-link",
    url: "https://github.com/yethranayeh/react95-tailwind",
  });
  for (const [name, letter] of [
    ["drive_a", "A"],
    ["drive_c", "C"],
    ["drive_d", "D"],
  ]) {
    assert.deepEqual(mapAction({ do: "open", what: name }), {
      type: "open-window",
      window: "computer",
      props: { initialPath: letter + ":\\" },
    });
  }
  assert.deepEqual(mapAction({ do: "open", what: "unheard-of" }), {
    type: "open-link",
    url: CLIPPY_SITE_URL,
  });
  assert.deepEqual(mapAction({ do: "link", what: "zinn", link: "https://example.test/x" }), {
    type: "open-link",
    url: "https://example.test/x",
  });
  assert.deepEqual(mapAction({ do: "link", what: "zinn", link: null }), {
    type: "open-link",
    url: "https://github.com/yethranayeh/zinn",
  });
  assert.equal(mapAction({ do: "link", what: "unknown", link: null }), null);
  assert.deepEqual(mapAction({ do: "email" }, { address: "a@b.test" }), {
    type: "email",
    address: "a@b.test",
  });
  assert.equal(mapAction({ do: "email" }, { address: "" }), null);
  assert.equal(mapAction({ do: "email" }), null);
  assert.deepEqual(mapAction({ do: "language", what: "de" }), { type: "language", lang: "de" });
  assert.deepEqual(mapAction({ do: "leave", what: "clippy" }), { type: "leave" });
  assert.equal(mapAction({ do: "unknown", what: "x" }), null);
  assert.equal(mapAction(null), null);
  assert.deepEqual(mapEffect("rain"), { type: "rain" });
  assert.equal(mapEffect("snow"), null);
  assert.deepEqual(mapIntents({ do: "leave", what: "clippy" }, "rain"), [
    { type: "leave" },
    { type: "rain" },
  ]);
  assert.deepEqual(mapIntents({ do: "language", what: "tr" }, null), [
    { type: "language", lang: "tr" },
  ]);
});
