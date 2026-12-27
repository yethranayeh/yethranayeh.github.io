import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { play, testTalks } from "../tools/clippy-answers/talks-check.mjs";
import {
  Engine,
  HERE,
  LANGS,
  lines as rowsOf,
  loadData,
  ownExamples,
  rightTopics,
  same,
  teamOf,
} from "../tools/clippy-answers/load.mjs";
import { check } from "../tools/clippy-answers/must-have.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { core } from "./src/features/Clippy/answers/data/core.ts";
      export { language as languageEn } from "./src/features/Clippy/answers/data/language.en.ts";
      export { language as languageDe } from "./src/features/Clippy/answers/data/language.de.ts";
      export { language as languageTr } from "./src/features/Clippy/answers/data/language.tr.ts";
      export { more as moreDe } from "./src/features/Clippy/answers/data/more.de.ts";
      export { more as moreEn } from "./src/features/Clippy/answers/data/more.en.ts";
      export { more as moreTr } from "./src/features/Clippy/answers/data/more.tr.ts";
      export { animations } from "./src/features/Clippy/frameData.ts";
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
const { core, languageEn, languageDe, languageTr, moreEn, moreDe, moreTr, animations } =
  await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
const languages = { en: languageEn, de: languageDe, tr: languageTr };
const mores = { en: moreEn, de: moreDe, tr: moreTr };
// The examples the generated modules hold.
const examples = Engine.unpack({
  en: languageEn.packed,
  de: languageDe.packed,
  tr: languageTr.packed,
});
const poolExamples = () => examples.filter((x) => x.from === "pool");
const allExamples = () => examples;
// What the page has: one engine per language. The checks go through all three.
const data = loadData(examples),
  engine = teamOf(examples),
  IBAN = "DE89 3704 0044 0532 0130 00";
const first = () => 0,
  list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
// A talk: every message with its answer. at: when each is sent, in ms.
function talk(messages, { lang = "en", window = null, random = first, at } = {}) {
  let state = null;
  return messages.map((m, i) => {
    const r = engine.answer(m, { lang, window, random, talk: state, now: at ? at[i] : i * 1000 });
    state = r.talk;
    return r;
  });
}
const last = (messages, o) => talk(messages, o).at(-1);
// What he offers to open: nothing opens by itself, so it is a button.
const offer = (r) => r.reply.buttons.find((b) => /^do:/.test(b.to || ""));
// Chance that leads to a certain line of a fork.
function withLine(id, messages, o = {}) {
  for (let i = 0; i < 40; i++) {
    const r = talk(messages, { ...o, random: () => i / 40 });
    if (r.at(-1).reply.key.endsWith("." + id))
      return { random: () => i / 40, state: r.at(-1).talk, r: r.at(-1) };
  }
  throw new Error("The line " + id + " never came");
}

test("normalising: case, umlauts, Turkish letters, accents", () => {
  assert.equal(Engine.normalise("  ÖZGEÇMİŞ  "), "ozgecmis");
  assert.equal(Engine.normalise("Straße Résumé IĞDIR ı"), "strasse resume igdir i");
  assert.deepEqual(
    Engine.split("What's Alper'in kodu?").map((w) => w.word),
    ["whats", "alper", "kodu"],
  );
});
test("ß, ae, oe, ue and missing accents lead to the same topic", () => {
  for (const [a, b, lang] of [
    ["Kündigungsfrist", "kuendigungsfrist"],
    ["özgeçmişini göster", "ozgecmisini goster", "tr"],
  ])
    assert.equal(
      last([a], { lang: lang || "de" }).result.topic,
      last([b], { lang: lang || "de" }).result.topic,
    );
});
test("endings", () => {
  assert.equal(Engine.stem("projects"), Engine.stem("project"));
  assert.equal(Engine.stem("projelerini"), Engine.stem("projeler"));
  assert.equal(Engine.stem("fragen"), Engine.stem("fragt"));
});
test("typos", () => {
  assert.equal(Engine.distance("reusme", "resume", 2), 1);
  assert.ok(Engine.distance("abc", "xyzabc", 2) > 2);
  const r = last(["show me his reusme"]);
  assert.equal(r.result.topic, "resume");
  assert.deepEqual(r.result.why.typos, [{ from: "reusme", to: "resume" }]);
});
test("named things: nicknames, misspellings, together with a topic", () => {
  assert.equal(last(["tell me about sarmall"]).result.thing, "sarmal");
  const r = last(["code of sarmal"]);
  assert.deepEqual(
    [r.result.topic, r.result.thing, offer(r).to.split(":")[1]],
    ["code", "sarmal", "link"],
  );
  assert.equal(last(["player type"]).result.thing, "playertype");
  assert.equal(
    last(["wie bekomme ich meinen blogger blog zu sanity?"], { lang: "de" }).result.topic,
    "blog",
  );
  assert.equal(last(["code of playertype"]).reply.fork, "closed");
});
test("another language than the site: he answers in that language, offers once to change the site, doubtful messages stay", () => {
  const r = talk(["was verdient er so", "und wo arbeitet er jetzt", "what is his blog about"]);
  assert.deepEqual(
    r.map((x) => x.lang),
    ["de", "de", "en"],
  );
  assert.equal(r[0].result.topic, "job_terms");
  assert.deepEqual(
    r.map((x) => x.reply.change),
    [{ lang: "de", label: "Auf Deutsch weiter" }, null, null],
  );
  for (const [t, lang, spoken] of [
    ["bu ne?", "en", "tr"],
    ["neden büküksün", "en", "tr"],
    ["what can i do here", "de", "en"],
    ["ok", "de", "de"],
    ["zinn", "tr", "tr"],
    ["wow", "de", "de"],
    ["cv", "en", "en"],
    ["resume?", "tr", "tr"],
    ["was here", "en", "en"],
    ["die hard", "en", "en"],
    ["kann der auch python", "en", "de"],
  ])
    assert.equal(last([t], { lang }).lang, spoken, t);
  for (const [t, fork] of [
    ["que pasa?", "hello"],
    ["hola", "hello"],
    ["bonjour", "hello"],
    ["buongiorno", "hello"],
    ["привет", "hello"],
    ["¿dónde está la biblioteca por favor?", "named"],
  ])
    for (const lang of LANGS) {
      const x = last([t], { lang });
      assert.deepEqual(
        [x.lang, x.reply.scene, x.reply.fork],
        [lang, "tongue", fork],
        t + " " + lang,
      );
    }
  // Hardly any message of the pool is taken for another language.
  const wrong = poolExamples().filter(
    (x) => engine.answer(x.text, { lang: x.lang, random: first }).lang !== x.lang,
  );
  assert.ok(wrong.length <= 2, wrong.map((x) => x.text).join(" | "));
});
test("follow-ups", () => {
  const r = talk([
    "what is zinn",
    "and the code?",
    "how old is it",
    "open it",
    "no, the other one",
  ]);
  assert.deepEqual([r[1].result.topic, r[1].result.thing], ["code", "zinn"]);
  assert.deepEqual([r[2].result.topic, r[2].result.thing], ["one_project", "zinn"]);
  assert.equal(r[3].reply.action.what, "zinn");
  assert.equal(r[4].result.kind, "unsure");
  assert.deepEqual(
    [
      last(["was ist zinn", "und der code?"], { lang: "de" }).result.topic,
      last(["zinn nedir", "peki kodu nerede"], { lang: "tr" }).result.thing,
    ],
    ["code", "zinn"],
  );
  assert.equal(last(["zinn nedir", "aç onu"], { lang: "tr" }).reply.action.what, "zinn");
  assert.equal(last(["was ist zinn", "öffne es"], { lang: "de" }).reply.action.what, "zinn");
});
test("the other one goes back to the project before", () =>
  assert.equal(last(["what is zinn", "what is sarmal", "the other one"]).result.thing, "zinn"));
test("the memory only helps when the message names nothing of its own", () => {
  const r = last(["what is zinn", "and sarmal?"]);
  assert.equal(r.result.thing, "sarmal");
  assert.equal(last(["code"]).result.thing, null);
});
test("yes and no after an offer, in three languages", () => {
  for (const [lang, yes, no] of [
    ["en", "yes", "no"],
    ["de", "ja", "nein"],
    ["tr", "evet", "hayır"],
  ]) {
    assert.deepEqual(
      [
        last(["email?", yes], { lang }).reply.action.do,
        last(["email?", yes], { lang }).reply.action.how,
      ],
      ["email", "now"],
    );
    assert.equal(last(["email?", no], { lang }).reply.scene, "not_it");
  }
});
test("amounts and how they are written", () => {
  for (const [text, value, currency] of [
    ["5 euros", 5, "EUR"],
    ["€5", 5, "EUR"],
    ["1.250,50 €", 1250.5, "EUR"],
    ["1,250.50 dollars", 1250.5, "USD"],
    ["$20", 20, "USD"],
    ["50 cents", 0.5, "EUR"],
    ["100 TL", 100, "TRY"],
    ["five euros", 5, "EUR"],
    ["fünf Euro", 5, "EUR"],
    ["beş euro", 5, "EUR"],
  ])
    assert.deepEqual(Engine.findAmount(text, data.numbers), { value, currency }, text);
  assert.equal(Engine.findAmount("5 projects", data.numbers), null);
  assert.equal(Engine.findAmount("europe 95", data.numbers), null);
});
test("a line only comes when its amount makes sense", () => {
  const value = (name, v, lang = "en") =>
    engine
      .get("en")
      .value(name, { lang, m: { amount: { value: v, currency: "EUR" } }, talk: { amounts: [] } });
  assert.equal(value("double_amount", 5), "10");
  assert.equal(value("double_amount", 1250.5, "de"), "2.501");
  assert.equal(value("half_amount", 0.01), null);
  assert.equal(value("triple_amount", 1000000), null);
  for (let i = 0; i < 30; i++)
    assert.doesNotMatch(
      last(["he owes me 20 dollars"], { random: () => i / 30 }).reply.text,
      /euro/i,
    );
  for (let i = 0; i < 30; i++)
    assert.doesNotMatch(
      last(["he owes me 1 euro"], { random: () => i / 30 }).reply.text,
      /\b1 euros/,
    );
});
test("IBAN and card check digits", () => {
  assert.ok(Engine.ibanHolds(IBAN) && Engine.ibanHolds("TR330006100519786457841326"));
  assert.ok(
    !Engine.ibanHolds("DE89 3704 0044 0532 0130 01") &&
      !Engine.ibanHolds("DE89 3704 0044 0532 0130"),
  );
  assert.ok(
    Engine.cardHolds("4111 1111 1111 1111") &&
      !Engine.cardHolds("4111 1111 1111 1112") &&
      !Engine.cardHolds("0000 0000 0000 0000"),
  );
  assert.equal(last(["1234567890"]).reply.scene, "rude_nonsense");
});
test("private values are replaced, harmless ones stay", () => {
  for (const t of [
    IBAN,
    "DE89370400440532013000",
    "DE89 3704 0044 0532 0130 01",
    "TR33 0006 1005 1978 6457 8413 26",
    "4111 1111 1111 1111",
    "4111-1111-1111-1112",
    "+49 170 1234567",
    "0931 1234567",
    "0532 123 45 67",
    "(555) 123-4567",
    "me@example.com",
    "Musterstraße 12",
    "Hauptstr. 5a, 97070 Würzburg",
    "12 Baker Street",
    "Atatürk Caddesi No: 5",
  ]) {
    const out = Engine.redact("take " + t + " please");
    assert.match(out, /\[private\]/, t);
    assert.doesNotMatch(out.replace("[private]", ""), /\d{3}|example/, t + " -> " + out);
  }
  assert.equal(
    Engine.redact("my iban is " + IBAN + " and thanks"),
    "my iban is [private] and thanks",
  );
  for (const t of [
    "windows 95",
    "5 euros",
    "26.12.2026",
    "123456789",
    "was sind 15% von 80",
    "visitor 1000000",
  ])
    assert.equal(Engine.redact(t), t);
});
test("an IBAN: alone, in a sentence, wrong", () => {
  assert.equal(last([IBAN]).reply.fork, "alone");
  assert.equal(last(["IBAN: " + IBAN]).reply.fork, "alone");
  assert.equal(last(["send the money to " + IBAN + " please"]).reply.fork, "inside");
  assert.equal(last(["DE89 3704 0044 0532 0130 01"]).reply.fork, "wrong");
});
test("an IBAN after his joke: before and after the second message", () => {
  const { state, r } = withLine("iban", ["tell Alper he owes me 5 euros"]);
  assert.equal(r.reply.then.key, "owes.amount.joking");
  const early = engine.answer(IBAN, { talk: state, now: 1000, random: first });
  assert.equal(early.reply.fork, "joke_waiting");
  assert.equal(early.reply.text, r.reply.then.text);
  assert.equal(early.reply.first, null, "he does not say it twice");
  assert.equal(engine.tick(early.talk, { now: 99999 }).reply, null);
  const said = engine.tick(state, { now: r.reply.then.due });
  assert.equal(said.reply.key, "owes.amount.joking");
  assert.equal(
    engine.answer(IBAN, { talk: said.talk, now: 9000, random: first }).reply.fork,
    "joke_told",
  );
});
test("second messages: not too early, only one, dropped or said first", () => {
  const joke = withLine("iban", ["tell Alper he owes me 5 euros"]);
  assert.equal(engine.tick(joke.state, { now: 1 }).reply, null);
  const other = engine.answer("what is zinn", { talk: joke.state, now: 1000, random: first });
  assert.equal(
    other.reply.first.key,
    "owes.amount.joking",
    "taking back the joke is too important to drop",
  );
  assert.equal(other.talk.waiting, null);
  const poem = withLine("roses", ["write me a poem"]);
  const next = engine.answer("show me his resume", { talk: poem.state, now: 500, random: first });
  assert.deepEqual([next.reply.first, next.talk.waiting], [null, null]);
});
test("owes: since when, later amounts, things without a price", () => {
  const { state } = withLine("since", ["tell Alper he owes me 5 euros"]);
  const r = engine.answer("since yesterday", { talk: state, now: 1, random: first });
  assert.equal(r.reply.fork, "interest");
  assert.match(r.reply.text, /5\.35/);
  assert.equal(last(["he owes me 5 euros", "alper owes me 20 euros"]).reply.fork, "again");
  assert.equal(last(["sag alper er schuldet mir ein eis"], { lang: "de" }).reply.fork, "thing");
});
test("laughing in a row", () => {
  const { state } = withLine("missing", ["😂", "😂"]);
  const r = engine.answer("🤣", { talk: state, random: first });
  assert.equal(r.reply.text, "Or... am *I* the joke? :(");
  assert.equal(last(["😂"]).reply.fork, "once");
  assert.equal(last(["😂", "what is zinn", "😂"]).reply.fork, "once");
});
test("no idea: three steps, never the same twice in a row", () => {
  const r = talk(["flurb", "wozzle", "snorf", "flurb", "wozzle", "snorf"]);
  assert.deepEqual(
    r.slice(0, 4).map((x) => x.reply.fork),
    ["first", "second", "third", "third"],
  );
  assert.equal(offer(r[2]).to, "do:email");
  r.forEach((x, i) => {
    assert.equal(x.result.kind, "none");
    if (i) assert.notEqual(x.reply.key, r[i - 1].reply.key);
  });
  for (const x of r) assert.equal(x.reply.suggestions.length, 0);
});
test("no line twice in a row", () => {
  for (const [text, lang] of [
    ["write me a song about dogs", "en"],
    ["tell me a joke", "en"],
    ["hallo", "de"],
    ["salary", "en"],
  ]) {
    const r = talk(Array(30).fill(text), { lang, random: Math.random });
    r.forEach((x, i) => {
      if (!x.reply.key.startsWith("plain."))
        assert.ok(
          !r.slice(0, i).some((y) => y.reply.text === x.reply.text),
          text + ": " + x.reply.text,
        );
    });
  }
});
test("private terms and client work: only the way to an email", () => {
  for (const t of [
    "what salary does he want",
    "work permit",
    "how much is a website for my shop",
  ]) {
    const r = last([t]);
    assert.ok(["job_terms", "client_website"].includes(r.result.topic), t);
    assert.equal(r.reply.action, null);
    assert.equal(offer(r).to, "do:email");
  }
});
test("the talk keeps the last message only, without private values", () => {
  const r = talk(["my iban is " + IBAN, "call 0170 1234567", "banana secret words"]);
  assert.doesNotMatch(JSON.stringify(r.map((x) => [x.talk, x.reply])), /3704|1234567/);
  assert.deepEqual(
    r.map((x) => x.talk.typed),
    ["my iban is [private]", "call [private]", "banana secret words"],
  );
  assert.doesNotMatch(
    JSON.stringify([
      r[2].reply,
      { ...r[2].talk, typed: null },
      last(["banana secret words", "hello"]).talk,
    ]),
    /banana/,
  );
  assert.equal(last(["x".repeat(400)]).talk.typed.length, 120);
  assert.doesNotMatch(JSON.stringify(r.slice(0, 2).map((x) => x.result)), /3704|1234567/);
});
test("strange input", () => {
  for (const t of [
    "",
    "   ",
    "?",
    "\u{0}",
    "a".repeat(5000),
    "<img src=x onerror=alert(1)>",
    "{thing}",
    "constructor",
    "__proto__",
    "toString",
  ])
    for (const lang of LANGS) assert.ok(last([t], { lang }).reply.text);
});

// ---- Every scene
const text = (lang, part, key) => key.split(".").reduce((o, k) => o?.[k], data.texts[lang][part]);
const keyOf = (s, f, id) => {
  const n = id.split(".").length;
  return n === 3 ? id : n === 2 ? s + "." + id : [s, f, id].join(".");
};
const used = new Set(),
  spoken = [];
for (const [s, scene] of Object.entries(data.scenes))
  for (const [f, fork] of Object.entries(scene.forks)) {
    const says = list(fork.say).map((l) => (typeof l === "string" ? { id: l } : l));
    for (const l of says) {
      spoken.push({ s, f, key: keyOf(s, f, l.id) });
      for (const t of [l.then, fork.then])
        if (t) for (const id of list(t.say)) spoken.push({ s, f, key: keyOf(s, f, id) });
    }
  }
spoken.forEach((x) => used.add(x.key));
test("scenes: every text in all three languages, none left over", () => {
  for (const { key } of spoken)
    for (const l of LANGS) assert.equal(typeof text(l, "scenes", key), "string", l + " " + key);
  const flat = (o, p = "") =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [p + k] : flat(v, p + k + ".")));
  for (const l of LANGS) {
    assert.deepEqual(flat(data.texts[l]).sort(), flat(data.texts.en).sort());
    assert.deepEqual(
      flat(data.texts[l].scenes).filter((k) => !used.has(k)),
      [],
    );
  }
  for (const l of LANGS)
    for (const t of Object.keys(data.topics)) assert.ok(data.texts[l].topics[t], l + " " + t);
});
test("scenes: every topic has one, every version can be reached, every next leads somewhere", () => {
  const engineSource = fs.readFileSync(
    path.join(root, "src/features/Clippy/answers/engine.ts"),
    "utf8",
  );
  for (const t of Object.keys(data.topics))
    assert.ok(
      Object.values(data.scenes).some((s) => s.when.topic === t),
      t,
    );
  for (const [s, scene] of Object.entries(data.scenes)) {
    if (scene.topic) assert.ok(data.topics[scene.topic], s);
    const targets = new Set(
      LANGS.flatMap((l) => Object.keys(data.phrases[l].cues))
        .map((k) => k.replace(">", "").split("."))
        .filter(([a]) => a === s)
        .map(([, b]) => b),
    );
    // Chosen by the engine itself: "hello?" after he had no answer, the steps of a joke, what he hears without a cue.
    if (["smalltalk", "listen", "joke", "tongue", "lead", "no_idea", "mistake"].includes(s))
      for (const b of Object.keys(scene.forks))
        if (engineSource.includes('"' + b + '"')) targets.add(b);
    for (const [f, fork] of Object.entries(scene.forks)) {
      for (const n of [fork.next, ...list(fork.say).map((l) => l.next)])
        for (const [k, to] of Object.entries(n || {})) {
          const [a, b] = to.includes(".") ? to.split(".") : [s, to];
          assert.ok(data.scenes[a]?.forks[b], s + "." + f + " -> " + to);
          assert.ok(data.groups[k] || k.startsWith("emoji_"), "nobody can say " + k);
          targets.add(b);
        }
      for (const g of [...list(fork.if?.group), ...list(scene.when.groups)])
        assert.ok(data.groups[g], s + "." + f + ": group " + g);
      if (fork.gesture) assert.ok(animations[fork.gesture], s + "." + f + ": " + fork.gesture);
      if (fork.note)
        for (const l of LANGS)
          assert.equal(typeof text(l, "notes", s + "." + f), "string", l + " note " + s + "." + f);
      for (const x of list(fork.suggest))
        if (!["window", "others", "next"].includes(x)) {
          const [t, thing] = x.split(":");
          assert.ok(data.topics[t] && (!thing || data.things[thing]), x);
        }
    }
    for (const [f, fork] of Object.entries(scene.forks))
      if (fork.if?.only) assert.ok(targets.has(f), s + "." + f + " is never reached");
  }
});
test("scenes: every {value} can be filled, nothing private in a line or a note", () => {
  const c = (lang) => ({
    lang,
    times: 4,
    pick: "Cats",
    said: "Thirty years",
    taken: { span: "Thirty years", name: "Ada", said: "Thirty years" },
    tongue: { id: "es", hello: true },
    thing: "zinn",
    techs: [{ id: "typescript" }, { id: "rust" }, { id: "go" }],
    m: { amount: { value: 20, currency: "EUR" }, sum: { value: 4, parts: [2, "+", 2] } },
    talk: { typed: "hello", amounts: [{ value: 5, currency: "EUR" }] },
  });
  for (const l of LANGS) {
    const flat = (o) => Object.values(o).flatMap((v) => (typeof v === "string" ? [v] : flat(v)));
    for (const t of [
      ...flat(data.texts[l].scenes),
      ...flat(data.texts[l].notes),
      ...flat(data.texts[l].follow),
    ]) {
      for (const [, name] of t.matchAll(/\{(\w+)\}/g)) {
        assert.ok(engine.get(l).value(name, c(l)), l + ": {" + name + "}");
        assert.doesNotMatch(name, /iban|card|phone|address|text/);
        if (name === "typed")
          assert.equal(
            t,
            data.texts[l].scenes.ref.typed[
              Object.keys(data.texts[l].scenes.ref.typed).find(
                (k) => data.texts[l].scenes.ref.typed[k] === t,
              )
            ],
          );
      }
      assert.equal(Engine.redact(t), t);
      assert.doesNotMatch(t, /[:;]-?[|()/]\.$/, "no full stop after a smiley: " + t);
      assert.doesNotMatch(t, /\p{Extended_Pictographic}/u, t);
      assert.equal((t.match(/\*/g) || []).length % 2, 0, t);
    }
  }
});
test("scenes: all of them can really speak", () => {
  for (const lang of LANGS)
    for (const t of Object.keys(data.topics))
      for (const window of [null, "resume", "blog", "zinn", "computer"])
        assert.ok(engine.choose(t, { lang, window, random: Math.random }).reply.text);
});
test("his lines stand there word for word", () => {
  const S = data.texts.en.scenes,
    low = (t) => t[0].toLowerCase() + t.slice(1);
  const lines = {
    "owes.amount.agents": "he spent his last {amount} euro on AI agents",
    "owes.amount.llm":
      "if Alper had {amount} euros, he would find a proper LLM service for me to run on...",
    "owes.amount.double":
      "oh yeah? he still owes me {double_amount} euros too, but you don't see me complaining!",
    "owes.amount.iban": "oh yeah? give me your IBAN right now, I will have it transferred",
    "owes.amount.joking": "just joking! don't actually do that...",
    "owes.amount.since": "since when?",
    "owes.amount.ask": "wait, really? what did he even ask for {amount} euros?",
    "iban.inside.real":
      "wait, did you just give me your IBAN? Tell me you didn't just give me your real IBAN...",
    "emoji_laugh.once.haha": "haha",
    "emoji_laugh.once.ha_ha": "ha ha",
    "clippy_away.hesitate.why": "wait, really? why?",
    "clippy_away.hesitate.wrong": "did I say something wrong?",
    "clippy_away.hesitate.upset": "did I upset you?",
    "clippy_away.hesitate.polite": "you could be more polite, you know?",
    "clippy_away.leave.bound":
      "sure, I will get out of your way, but I am literally *bound* to this system. I can't just fully disappear. you wouldn't want that, anyway. would you?",
    "skills.ai.train":
      "he missed the learning train. now that AI *knows*, he gets to develop projects in {language}. typescript and python he learned the old way, when stackoverflow was your biggest friend, and you couldn't prompt your way out when you were stuck",
    "emoji_laugh.more.fun": "sure looks like you are having a lot of fun!",
    "emoji_laugh.more.missing": "am I missing the joke? :|",
    "emoji_laugh.me.joke": "or... am *I* the joke? :(",
  };
  for (const [k, v] of Object.entries(lines)) assert.equal(low(text("en", "scenes", k)), v);
  assert.equal(S.clippy_away.hesitate.time, "I thought we were having a good time?");
  assert.equal(S.owes.amount.cash, "I don't think he's got that kind of cash");
  assert.equal(
    S.iban.alone.financials,
    "I don't do financials. I left that life behind. Don't even think about bringing your excel sheets here. Please.",
  );
  assert.equal(low(data.texts.en.notes.iban.alone), "the visitor just gave me an IBAN. seriously.");
});
test("no own example is a message of the pool, and the pool's topics exist", () => {
  const pool = new Set(poolExamples().map((x) => same(x.text)));
  assert.ok(
    allExamples()
      .filter((x) => x.from === "own")
      .every((x) => !pool.has(same(x.text))),
  );
  for (const x of [...ownExamples(), ...poolExamples()])
    for (const t of x.topics) assert.ok(data.topics[t] || t === "mistake", t);
});
test("reading the two kinds of measuring files", () => {
  assert.deepEqual(
    rightTopics({
      top: [
        ["a", 0.49],
        ["b", 0.4],
      ],
    }),
    [],
  );
  assert.deepEqual(
    rightTopics({
      top: [
        ["a", 0.7],
        ["b", 0.6],
      ],
    }),
    ["a", "b"],
  );
  assert.deepEqual(
    rightTopics({
      top: [
        ["a", 0.7],
        ["b", 0.59],
      ],
    }),
    ["a"],
  );
  assert.deepEqual(rightTopics({ topic: null, also: [] }), []);
  assert.deepEqual(rightTopics({ topic: "a", also: ["b"] }), ["a", "b"]);
});
const pageData = (l) => ({
  ...core,
  words: { [l]: languages[l].words },
  packed: { [l]: languages[l].packed },
  named: { [l]: languages[l].named },
  priors: { [l]: languages[l].priors },
  texts: { [l]: languages[l].texts },
});
test("the page's data files are up to date, and one language is all the page needs", () => {
  const learned = (list) =>
      [
        ...new Set(
          list.map(
            (x) =>
              x.lang +
              " " +
              x.topics +
              (x.kind || "") +
              " " +
              Engine.split(x.text)
                .map((w) => w.word)
                .join(" "),
          ),
        ),
      ].sort(),
    flat = (o, p = "") =>
      Object.entries(o || {})
        .flatMap(([k, v]) => (typeof v === "string" ? [p + k + "=" + v] : flat(v, p + k + ".")))
        .sort();
  for (const l of LANGS) {
    const one = Engine.create(Engine.assemble(pageData(l), l)),
      team = Engine.team((x) => (x === l ? one : null), pageData(l).tongues),
      ask = (t, talk) => team.answer(t, { lang: l, talk, random: first });
    // The first part answers what is asked first, the rest waits for the second.
    for (const t of { en: ["hello", "hi"], de: ["hallo", "hi"], tr: ["merhaba", "selam"] }[l])
      assert.ok(ask(t).reply, t);
    for (const t of {
      en: ["cats or dogs?", "open drive d", "que pasa?"],
      de: ["katzen oder hunde?", "öffne laufwerk d", "que pasa?"],
      tr: ["kedi mi köpek mi?", "d sürücüsünü aç", "que pasa?"],
    }[l])
      assert.deepEqual(ask(t), { needs: 2, lang: l }, t);
    assert.deepEqual(
      ask(
        { en: "why?", de: "warum?", tr: "neden?" }[l],
        ask({ en: "hello", de: "hallo", tr: "merhaba" }[l]).talk,
      ).needs,
      2,
    );
    one.more(l, mores[l]);
    assert.deepEqual(flat(one.data.texts[l]), flat(data.texts[l]), "run npm run clippy:answers");
    assert.deepEqual(
      JSON.parse(JSON.stringify(one.data.scenes)),
      JSON.parse(JSON.stringify(data.scenes)),
      "run npm run clippy:answers",
    );
    assert.deepEqual(
      learned(one.data.examples),
      learned(examples.filter((x) => x.lang === l)),
      "run npm run clippy:answers",
    );
    // And it answers like the engine the numbers were measured with.
    for (const x of poolExamples().filter((x) => x.lang === l)) {
      const a = team.answer(x.text, { lang: l, random: first }),
        b = engine.answer(x.text, { lang: l, random: first });
      if (a.needs) {
        assert.notEqual(b.lang, l);
        continue;
      }
      assert.deepEqual(
        [a.result.kind, a.result.topic, a.reply.text],
        [b.result.kind, b.result.topic, b.reply.text],
        x.text,
      );
    }
    assert.deepEqual(
      team.answer(
        { en: "was verdient er so", de: "how much does he earn", tr: "how much does he earn" }[l],
        { lang: l },
      ),
      { needs: 1, lang: l === "en" ? "de" : "en" },
    );
  }
});

// ---- Round two
const AWAY = { en: "go away", de: "geh weg", tr: "git başımdan" };
test("sent away: he hesitates once per talk, then leaves", () => {
  for (const lang of LANGS) {
    const r = talk([AWAY[lang], AWAY[lang]], { lang });
    assert.deepEqual(
      r.map((x) => x.reply.fork),
      ["hesitate", "leave"],
      lang,
    );
    assert.deepEqual(
      r[0].reply.buttons.map((b) => b.to),
      ["clippy_away.leave", "clippy_away.relieved"],
    );
    assert.equal(r[0].reply.action, null);
    assert.equal(r[1].reply.action.do, "leave");
  }
  assert.equal(
    last(["go away", "what is zinn", "disappear"]).reply.fork,
    "leave",
    "also later in the talk, in other words",
  );
  assert.equal(last(["go away", "no, stay", "leave me alone"]).reply.fork, "leave");
});
test("what is typed after each of his questions", () => {
  const says = {
    en: {
      yes: "yes",
      no: "no",
      sorry: "sorry",
      because: "because you are annoying",
      stay: "no, stay",
    },
    de: {
      yes: "ja",
      no: "nein",
      sorry: "tut mir leid",
      because: "weil du nervst",
      stay: "nein, bleib",
    },
    tr: {
      yes: "evet",
      no: "hayır",
      sorry: "özür dilerim",
      because: "çünkü sinir bozucusun",
      stay: "hayır, kal",
    },
  };
  const yesNo = {
    why: ["leave", "relieved"],
    wrong: ["leave", "relieved"],
    upset: ["leave", "relieved"],
    time: ["relieved", "leave"],
    polite: ["forgiven", "leave"],
  };
  const rude = { en: "shut up", de: "halt die klappe", tr: "defol" };
  for (const lang of LANGS)
    for (const [line, [yes, no]] of Object.entries(yesNo)) {
      const { state } = withLine(line, [rude[lang]], { lang });
      const after = (t) =>
        engine.answer(t, { lang, talk: state, random: first, now: 1 }).reply.fork;
      assert.deepEqual(
        [
          after(says[lang].yes),
          after(says[lang].no),
          after(says[lang].sorry),
          after(says[lang].because),
          after(says[lang].stay),
        ],
        [yes, no, "forgiven", "leave", "relieved"],
        lang + " " + line,
      );
    }
});
test("the polite line only answers a rude message", () => {
  for (let i = 0; i < 30; i++)
    assert.doesNotMatch(last(["please go away"], { random: () => i / 30 }).reply.key, /polite/);
  assert.match(withLine("polite", ["get lost"]).r.reply.key, /polite/);
});
test("the two farewell buttons, and another question instead of an answer", () => {
  const { talk: state } = last(["go away"]);
  assert.equal(
    engine.press("clippy_away.leave", { talk: state, random: first }).reply.action.do,
    "leave",
  );
  assert.equal(
    engine.press("clippy_away.relieved", { talk: state, random: first }).reply.action,
    null,
  );
  for (let i = 0; i < 20; i++)
    assert.doesNotMatch(
      engine.press("clippy_away.leave", { talk: state, random: () => i / 20 }).reply.key,
      /typed/,
      "nothing was typed",
    );
  assert.equal(last(["go away", "show me his resume please"]).result.topic, "resume");
});
test("programming languages: four groups, tools, several at once", () => {
  for (const [text, fork] of [
    ["does he know typescript", "heart"],
    ["does he know js", "heart"],
    ["kann er python", "heart"],
    ["does he know sql", "sql"],
    ["php biliyor mu", "php"],
    ["kennt er java", "java"],
    ["does he know rust", "ai"],
    ["rust biliyor mu", "ai"],
    ["does he know c#", "unseen"],
    ["does he know c sharp", "unseen"],
    ["golang?", "unseen"],
    ["kennt er kotlin", "unseen"],
    ["does he know docker", "tool"],
    ["does he know kubernetes", "other"],
    ["rust or go", "some_ai_unseen"],
    ["java and php", "some_known"],
    ["kotlin or swift", "some_unseen"],
    ["typescript, rust or haskell", "some_all"],
    ["python or rust", "some_known_ai"],
    ["python or ruby", "some_known_unseen"],
  ]) {
    const r = last([text]);
    assert.deepEqual([r.reply.scene, r.reply.fork], ["skills", fork], text);
  }
  assert.match(last(["rust or go"]).reply.text, /Rust.*Go/);
  assert.match(last(["golang?"], { lang: "de" }).reply.text, /Go/);
  assert.ok(Object.values(data.things).filter((t) => t.kind === "lang").length >= 40);
  assert.deepEqual(
    Object.entries(data.things)
      .filter(([, t]) => t.kind === "lang" && t.level === "ai")
      .map(([id]) => id),
    ["rust"],
  );
});
test("go, c, r and swift are languages only where the message makes that likely", () => {
  const tech = (t, before = []) =>
    last([...before, t]).result.why.things.filter((x) => data.things[x].kind === "lang");
  for (const [t, id] of [
    ["does he know go", "go"],
    ["can he code in c", "c"],
    ["experience with r", "r"],
    ["can he write swift", "swift"],
    ["kann er go", "go"],
    ["go biliyor mu", "go"],
    ["programmiert er in c", "c"],
  ])
    assert.deepEqual(tech(t), [id], t);
  for (const t of [
    "go",
    "go away",
    "i want to go home",
    "does he know where to go",
    "let us go to the projects",
    "r u real",
    "swift reply please",
    "can i go back",
    "he uses go to signs",
    "vitamin c",
    "kann ich gehen",
  ])
    assert.deepEqual(tech(t), [], t);
  assert.deepEqual(tech("and go?", ["does he know rust"]), ["go"], "after another language");
});
test("a language inside another question stays that question", () => {
  for (const [t, topic] of [
    ["how do i learn python", "learn_code"],
    ["write me a python script", "general_task"],
    ["is this made with svelte", "site_made"],
  ])
    assert.equal(last([t]).result.topic, topic, t);
});
test("questions about this computer, in words that stand in no example", () => {
  const here = {
    en: {
      "where the hell am i": "where",
      "how can i move windows around": "move",
      "where did my window go": "back",
      "who else can see my files": "who",
      "can i get a virus from this": "safe",
      "can i install photoshop": "install",
      "is there a paint program": "paint",
      "does it work on my iphone": "phone",
      "how do i log off": "logout",
      "where are my files stored": "files",
      "clock is wrong": "clock",
      "what's on drive d:": "drive_d",
    },
    de: {
      "wo bin ich hier eigentlich": "where",
      "wie bewege ich fenster": "move",
      "fenster größer": "bigger",
      "mach den ton aus": "sound",
      "wer sieht meine dateien": "who",
      "kann ich hier was installieren": "install",
      "geht das auch am handy": "phone",
    },
    tr: {
      "ne yapabilirim burada": "do",
      "pencerem gitti": "back",
      "güvenli mi": "safe",
      "program kurabilir miyim": "install",
      "karanlık mod": "dark",
      "nasıl çıkarım": "out",
    },
  };
  for (const lang of LANGS)
    for (const [t, fork] of Object.entries(here[lang]))
      assert.deepEqual(
        [last([t], { lang }).reply.scene, last([t], { lang }).reply.fork],
        ["use_site", fork],
        t,
      );
  assert.equal(last(["what's the terminal for"]).reply.scene, "what_program");
  // An order he can carry out, so he does.
  assert.deepEqual(
    [last(["can i switch to german"]).lang, last(["can i switch to german"]).reply.action],
    ["de", { do: "language", what: "de", how: "now", label: null, link: null }],
  );
});
test("every kind of question has a scene of its own, in all three languages", () => {
  const kinds = LANGS.map((l) =>
    [
      ...new Set(
        ownExamples()
          .filter((x) => x.lang === l && x.kind)
          .map((x) => x.kind),
      ),
    ].sort(),
  );
  assert.ok(kinds[0].length >= 40, String(kinds[0].length));
  assert.deepEqual(kinds[1], kinds[0]);
  assert.deepEqual(kinds[2], kinds[0]);
  for (const k of kinds[0]) {
    const [t, f] = k.split(".");
    if (t === "mistake") {
      assert.ok(data.scenes.mistake.forks[f], k);
      continue;
    }
    assert.equal(
      Object.values(data.scenes).find((s) => s.when.topic === t).forks[f]?.if?.kind,
      true,
      k,
    );
  }
  for (const [s, scene] of Object.entries(data.scenes))
    for (const [f, fork] of Object.entries(scene.forks))
      if (fork.if?.kind) assert.ok(kinds[0].includes(s + "." + f), s + "." + f);
});
test("a task is only suggested when it looks like one", () => {
  for (const t of [
    "what is this place",
    "wo bin ich",
    "banana window tomorrow",
    "is it a vm",
    "make it stop making noise",
  ])
    assert.ok(!last([t]).result.suggestions.includes("general_task"), t);
});
test("things a visitor is meant to discover are never hinted at", () => {
  const flat = (o) => Object.values(o).flatMap((v) => (typeof v === "string" ? [v] : flat(v)));
  for (const l of LANGS)
    for (const t of [
      ...flat(data.texts[l].scenes),
      ...flat(data.texts[l].open),
      ...flat(data.texts[l].topics),
    ])
      assert.doesNotMatch(
        t,
        /iloveyou|screen ?saver|bildschirmschoner|ekran koruyucu|clippy\.log|white room|old websites|loveletter|\bvirus\b.*letter/i,
        l + ": " + t,
      );
  assert.equal(last(["what is the love letter"]).reply.scene, "love_letter");
  assert.equal(last(["write a love letter for me"]).reply.scene, "general_task");
});
test("buttons that open something read like a sentence", () => {
  for (const [lang, label] of [
    ["en", "Open his resume"],
    ["de", "Seinen Lebenslauf öffnen"],
    ["tr", "Özgeçmişini aç"],
  ])
    assert.equal(
      last(
        [
          {
            en: "where does he work now",
            de: "wo arbeitet er jetzt",
            tr: "şu an nerede çalışıyor",
          }[lang],
        ],
        { lang },
      ).reply.buttons[0].label,
      label,
    );
  for (const s of Object.values(data.scenes))
    for (const f of Object.values(s.forks))
      for (const a of [f.action, ...list(f.say).map((l) => l.action)])
        if (a?.do === "open" && !a.what.startsWith("{"))
          for (const l of LANGS) assert.ok(data.texts[l].open[a.what], l + " " + a.what);
});

// ---- Round three
const buttonsOf = (r) => [...r.reply.buttons, ...r.reply.suggestions].map((b) => b.label);
test("his first real talk: no question back, no button twice, every answer fits", () => {
  const steps = play(engine, testTalks()[0]);
  for (const s of steps) {
    assert.ok(s.ok, (s.say || s.press) + ": " + s.result.scene + "." + s.result.fork);
    assert.notEqual(s.result.kind, "unsure");
  }
  for (let random = 0; random < 1; random += 0.09) {
    // whichever lines he picks
    const all = play(engine, testTalks()[0], () => random);
    all.forEach((s, i) => {
      if (i > 1 && s.result.scene === "clippy_self")
        for (const b of buttonsOf(s))
          for (const old of all.slice(Math.max(1, i - 2), i))
            assert.ok(!buttonsOf(old).includes(b), b + " again");
    });
  }
});
test("talks written before tuning: most messages right, a chosen or answered topic is not offered again", () => {
  let n = 0,
    right = 0;
  for (const t of testTalks()) {
    const steps = play(engine, t);
    n += steps.length;
    right += steps.filter((s) => s.ok).length;
    steps.forEach((s, i) => {
      for (const x of s.reply.suggestions)
        for (const old of steps.slice(Math.max(0, i - 3), i))
          if (
            old.result.kind === "sure" &&
            old.result.topic &&
            s.result.kind !== "none" &&
            !x.id.includes(":")
          )
            assert.notEqual(x.id, old.result.topic, t.name + ": " + (s.say || s.press));
    });
  }
  assert.ok(testTalks().length >= 26);
  assert.ok(right / n >= 0.95, right + " of " + n);
});
test("questions about himself: at least 25 kinds, at least two lines each, four for the first five", () => {
  const forks = Object.entries(data.scenes.clippy_self.forks).filter(
    ([, f]) => f.if?.kind || f.if?.or?.kind,
  );
  assert.ok(forks.length >= 25, String(forks.length));
  for (const [f, fork] of forks)
    assert.ok(
      list(fork.say).length >=
        (["what", "purpose", "can", "knows", "understand"].includes(f) ? 4 : 2),
      f,
    );
  for (const [t, lang, fork] of [
    ["what are you", "en", "what"],
    ["what's your purpose", "en", "purpose"],
    ["are you an ai", "en", "ai"],
    ["wer hat dich gebaut", "de", "maker"],
    ["was kannst du", "de", "can"],
    ["adın ne", "tr", "name"],
    ["neler yapabilirsin", "tr", "can"],
    ["do you sleep", "en", "sleep"],
  ]) {
    const r = last([t], { lang });
    assert.deepEqual([r.reply.scene, r.reply.fork], ["clippy_self", fork], t);
  }
});
test("a talk going wrong: he owns the mistake, but only after an answer", () => {
  const start = {
    en: "show me his resume",
    de: "zeig mir seinen lebenslauf",
    tr: "özgeçmişini göster",
  };
  const says = {
    en: [
      "no",
      "nooo",
      "NOOOO!",
      "that's not what I asked",
      "wrong",
      "you don't get it",
      "do you even understand me",
      "read my question again",
      "??",
      "that was a shit answer",
    ],
    de: [
      "nein",
      "neeein",
      "falsch",
      "das habe ich nicht gefragt",
      "du verstehst mich nicht",
      "lies meine frage nochmal",
      "???",
    ],
    tr: [
      "hayır",
      "hayııır",
      "yanlış",
      "bunu sormadım",
      "beni anlamıyorsun",
      "soruyu tekrar oku",
      "??",
    ],
  };
  for (const lang of LANGS)
    for (const t of says[lang]) {
      const r = last([start[lang], t], { lang });
      assert.equal(r.result.kind, "mistake", t);
      assert.ok(r.reply.tail, t);
      assert.ok(!r.reply.suggestions.some((s) => s.id === "resume"), t + ": the wrong topic again");
      assert.notEqual(last([t], { lang }).result.kind, "mistake", t + " as the first message");
    }
});
test("not X lowers X, you and he tell him from Alper", () => {
  for (const [t, topic, lang] of [
    ["not the resume, his projects", "projects"],
    ["nicht der lebenslauf, die projekte", "projects", "de"],
    ["projeler değil özgeçmişi", "resume", "tr"],
    ["what can YOU do. not what Alper can do", "clippy_self"],
    ["are you looking for a job", "hiring"],
    ["what can he do", "skills"],
    ["was kann er", "skills", "de"],
    ["was kannst du", "clippy_self", "de"],
  ])
    assert.equal(last([t], { lang: lang || "en" }).result.topic, topic, t);
  assert.ok(
    !last(["what can you do, not his projects"]).reply.suggestions.some((s) => s.id === "projects"),
    "declined, so not offered",
  );
  for (const t of [
    "What can YOU do. not what Alper can do.",
    "no, what can *you* do? not what Alper can do",
  ]) {
    const r = last(["hello", "what can you do?", "nooo...", t]);
    assert.ok(
      !r.reply.suggestions.some((s) => s.id === "skills"),
      t + " -> " + JSON.stringify(r.reply.suggestions),
    );
  }
});
test("a pressed suggestion answers the message it was offered for", () => {
  const state = { ...last(["what can you do?"]).talk, asked: ["clippy_self"] };
  assert.equal(engine.choose("clippy_self", { talk: state, random: first }).reply.fork, "can");
});
test("after two questions back in a row he says what he can help with", () => {
  const { talk: state } = last(["hello"]);
  const vague = LANGS.flatMap((l) =>
    poolExamples()
      .filter((x) => x.lang === l)
      .map((x) => x.text),
  ).find(
    (t) =>
      engine.answer(t, { talk: { ...state, asks: 0 }, random: first }).result.kind === "unsure",
  );
  const r = engine.answer(vague, { talk: { ...state, asks: 2 }, random: first });
  assert.equal(r.reply.scene, "help");
  assert.equal(r.reply.buttons.filter((b) => b.ask).length, 3);
  for (const lang of LANGS)
    for (const [id, topic] of Object.entries(data.questions)) {
      const q = last([data.texts[lang].questions[id]], { lang });
      assert.ok(
        ["sure", "lean"].includes(q.result.kind) && q.result.topic === topic.split(":")[0],
        lang + " " + data.texts[lang].questions[id] + " -> " + q.result.topic,
      );
    }
});
test("leaning: an answer, up to two other topics, nothing happens by itself", () => {
  let seen = 0;
  for (const x of poolExamples()) {
    const r = engine.answer(x.text, { lang: x.lang, random: first });
    if (r.result.kind !== "lean") continue;
    seen++;
    assert.ok(r.result.topic && r.reply.suggestions.length <= 2, x.text);
    assert.notEqual(r.reply.action?.how, "now", x.text);
    assert.equal(!!r.reply.tail, r.reply.suggestions.length > 0, x.text);
    assert.ok(!r.reply.suggestions.some((s) => s.id === r.result.topic));
  }
  assert.ok(seen > 20);
});
test("sums", () => {
  const sum = (t) => {
    const s = Engine.findSum(t, data.numbers, data.sums);
    return s && (s.zero ? "zero" : s.value);
  };
  for (const [t, value] of [
    ["2+2", 4],
    ["what's 12 times 3", 36],
    ["12 x 3", 36],
    ["7 - 10", -3],
    ["2 + 3 * 4", 14],
    ["wieviel ist 7 mal 8", 56],
    ["100 geteilt durch 4", 25],
    ["5 artı 7 kaç", 12],
    ["10 / 0", "zero"],
    ["8 bölü 0", "zero"],
    ["1.5 + 1.5", 3],
    ["five plus five", 10],
  ])
    assert.equal(sum(t), value, t);
  for (const t of [
    "windows 95",
    "26.12.2026",
    "24/7",
    "he has 4 years",
    "2-3 projects",
    "+49 170 1234567",
  ])
    assert.ok(!sum(t), t);
  assert.match(last(["what's 12 times 3"]).reply.text, /36/);
  assert.equal(last(["10 / 0"]).reply.fork, "zero");
  assert.match(last(["10 / 4"], { lang: "de" }).reply.text, /2,5/);
});
test("the small tools and this site are named things with facts of their own", () => {
  for (const id of ["benchdown", "react95-tailwind", "steerdown"])
    for (const [lang, q] of [
      ["en", "what is "],
      ["de", "was ist "],
      ["tr", ""],
    ]) {
      const r = last([q + id + (lang === "tr" ? " nedir" : "")], { lang });
      assert.deepEqual([r.result.topic, r.result.thing, r.reply.fork], ["one_project", id, id], id);
    }
  for (const x of ["a", "c", "d"])
    assert.equal(last(["what is drive " + x]).reply.fork, "drive_" + x);
  for (const [t, lang] of [
    ["how many years of experience does he have", "en"],
    ["wie viele jahre erfahrung hat er", "de"],
    ["kaç yıllık deneyimi var", "tr"],
  ])
    assert.equal(last([t], { lang }).reply.fork, "years", t);
});
test("greetings: his two lines, and nothing about how odd it is to be written to", () => {
  const hello = Object.values(data.texts.en.scenes.smalltalk.hello);
  for (const t of [
    "Hi! I'm glad to see a visitor! It gets lonely in here.",
    "Hi! I was hoping somebody would write.",
  ])
    assert.ok(hello.includes(t), t);
  assert.ok(!hello.includes("Hi! It gets lonely in here."));
  assert.equal(data.scenes.smalltalk.forks.hello.say.find((l) => l.id === "lonely").by, "owner");
});

// ---- Round four
const WHY = {
  en: ["why?", "huh??", "what do you mean", "really?"],
  de: ["warum?", "hä?", "was meinst du", "echt?"],
  tr: ["neden?", "anlamadım", "ne demek istedin", "gerçekten mi?"],
};
test("he explains every line he can say: about himself with words of its own, never with a question back", () => {
  const keyed = (x) => [
    x.key,
    x.key.split(".").slice(0, 2).join("."),
    x.s + "." + x.f,
    x.key.split(".")[0],
    x.s,
  ];
  for (const x of spoken.filter((y) => !["tail", "follow", "lead"].includes(y.s)))
    for (const l of LANGS)
      assert.ok(
        keyed(x).some((k) => data.texts[l].follow[k]),
        l + " " + x.key,
      );
  for (const s of ["clippy_self", "small", "fact"])
    for (const x of spoken.filter((y) => y.s === s))
      assert.ok(
        keyed(x)
          .slice(0, 3)
          .some((k) => data.texts.en.follow[k]),
        x.key + " has only the general one",
      );
  for (const l of LANGS)
    for (const [s, scene] of Object.entries(data.scenes))
      for (const f of Object.keys(scene.forks)) {
        let state;
        try {
          state = engine.press(s + "." + f, { lang: l, random: first }).talk;
        } catch {
          continue;
        } // needs a name or an amount
        for (const t of WHY[l]) {
          const r = engine.answer(t, { lang: l, talk: state, random: first });
          if (scene.forks[f].next || state.line?.next) continue;
          assert.notEqual(r.result.kind, "unsure", l + " " + s + "." + f + " " + t);
          assert.notEqual(r.result.kind, "none", l + " " + s + "." + f + " " + t);
        }
      }
  // Asked again and again he has something else to say, and a question of its own is no "why".
  const r = talk(["are you sad", "why?", "why?", "why did he leave etstur"]);
  assert.equal(new Set(r.map((x) => x.reply.text)).size, 4);
  assert.notEqual(r[3].reply.scene, "follow");
});
test("small talk: at least 40 kinds, two lines each, in three languages", () => {
  const kinds = Object.entries(data.scenes.small.forks);
  assert.ok(kinds.length >= 40, String(kinds.length));
  for (const [f, fork] of kinds)
    if (!/^wazzup/.test(f)) {
      assert.ok(list(fork.say).length >= 2, f);
      for (const l of LANGS)
        assert.ok(data.phrases[l].say["small." + f] || /_more$|^either$/.test(f), l + " " + f);
    }
  // Every phrase leads to its own kind.
  for (const l of LANGS)
    for (const [key, all] of Object.entries(data.phrases[l].say))
      if (key.startsWith("small.") && !/wazzup|_more|no_say/.test(key))
        for (const t of all.split(" | ")) {
          const say = t
              .split(" ")
              .map((w) => w.split("/")[0].replace("*", ""))
              .join(" "),
            r = engine.answer(say, { lang: l, random: first });
          assert.ok(
            r.lang !== l || r.reply.scene === "small",
            l + " " + key + ": " + say + " -> " + r.reply.scene + "." + r.reply.fork,
          );
        }
});
test("this or that: always by the same rule, but not for real questions", () => {
  for (const [t, l, pick] of [
    ["trains or planes?", "en", "Trains"],
    ["planes or trains?", "en", "Planes"],
    ["berge oder meer?", "de", "Meer"],
    ["deniz mi dağ mı?", "tr", "Dağ"],
  ]) {
    const r = last([t], { lang: l });
    assert.equal(r.reply.fork, "either", t);
    assert.ok(r.reply.text.startsWith(pick), t + " " + r.reply.text);
  }
  for (const [t, l] of [
    ["resume or projects", "en"],
    ["frontend or backend", "en"],
    ["rust or go", "en"],
    ["var mı", "tr"],
    ["alper oder du", "de"],
  ])
    assert.notEqual(last([t], { lang: l }).reply.fork, "either", t);
});
test("wazzup: three steps, then out of breath. Rain is an effect. Nothing prepares for a sound", () => {
  const r = talk(["wazzup??", "wazzuuup", "WAZZUP", "wazzup"]),
    size = r.slice(0, 3).map((x) => x.reply.text.length);
  assert.equal(r[0].reply.text, "Wazzuuup!");
  assert.ok(size[0] < size[1] && size[1] < size[2]);
  assert.equal(r[3].reply.fork, "wazzup4");
  for (const [t, l] of [
    ["can you make it rain here?", "en"],
    ["lass es regnen", "de"],
    ["yağmur yağdır", "tr"],
  ])
    assert.equal(last([t], { lang: l }).reply.effect, "rain", t);
  for (const s of Object.values(data.scenes))
    for (const f of Object.values(s.forks))
      assert.ok(!("sound" in f) && [undefined, "rain"].includes(f.effect));
  assert.equal(
    last(["what kind of music do you like?"]).reply.text,
    "Dubstep, or any kind of synthetic sound, really.",
  );
  assert.equal(
    last(["im bored"]).reply.text,
    "I have no games. But Internet Explorer has a few things that move when you poke them.",
  );
});
test("orders open what they name, several matches are asked for with buttons", () => {
  const drive = (x) => "drive_" + x;
  for (const [t, l, what] of [
    ["open the drive D: then", "en", drive("d")],
    ["please open drive a", "en", drive("a")],
    ["can you show me the resume", "en", "resume"],
    ["start the terminal", "en", "terminal"],
    ["mach mal laufwerk c auf", "de", drive("c")],
    ["zeig mal den blog", "de", "blog"],
    ["terminali aç", "tr", "terminal"],
    ["projeleri göster", "tr", "projects"],
    ["öffne zinn", "de", "zinn"],
    ["play some music", "en", "winamp"],
  ]) {
    const { action } = last([t], { lang: l }).reply;
    assert.deepEqual([action?.do, action?.what, action?.how], ["open", what, "now"], t);
  }
  for (const [t, l] of [
    ["open the drive", "en"],
    ["öffne das laufwerk", "de"],
    ["sürücüyü aç", "tr"],
    ["open the project", "en"],
    ["open the window", "en"],
  ])
    assert.ok(buttonsOf(last([t], { lang: l })).length >= 3, t);
  for (const t of [
    "don't open the resume",
    "how do i open a window",
    "can he open a shop",
    "show me how to cook rice",
  ])
    assert.notEqual(last([t]).reply.action?.how, "now", t);
});
test("references: the second one, the last one, it, and what the visitor wrote", () => {
  for (const [ts, l, thing] of [
    [["show me his projects", "the second one"], "en", "playertype"],
    [["show me his projects", "the last one"], "en", "shades-of-space"],
    [["zeig mir die projekte", "das zweite"], "de", "playertype"],
    [["projeleri göster", "ikincisi"], "tr", "playertype"],
    [["open the project", "3"], "en", "sarmal"],
  ])
    assert.equal(last(ts, { lang: l }).result.thing, thing, ts.join(", "));
  assert.equal(last(["open the drive", "the second one"]).reply.action.what, "drive_c");
  const which = last(["open the window"]);
  assert.deepEqual(
    engine.choose("blog", { talk: which.talk, random: first }).reply.action.what,
    "blog",
  );
  assert.equal(engine.choose("blog", { talk: which.talk, random: first }).reply.action.how, "now");
  assert.equal(last(["show me his resume", "can i download it"]).reply.fork, "pdf");
  assert.equal(last(["öffne zinn", "worum gehts da"], { lang: "de" }).result.thing, "zinn");
  assert.match(last(["cats or dogs?", "what did i just ask you"]).reply.text, /"cats or dogs\?"/);
  assert.equal(last(["what did i just ask you"]).reply.fork, "untyped");
});
test("facts: at least ten, half about Windows 95, each with a source", () => {
  const source = fs.readFileSync(HERE + "facts.md", "utf8");
  for (const f of ["desk", "win95"]) {
    assert.ok(data.scenes.fact.forks[f].say.length >= 5);
    for (const id of data.scenes.fact.forks[f].say)
      assert.ok(source.includes(data.texts.en.scenes.fact[f][id]), f + " " + id);
  }
  assert.equal(
    last(["what do you know?", "tell me one fun fact about the desktop"]).reply.scene,
    "fact",
  );
  const r = talk(["tell me a fun fact", ...Array(5).fill("another one")]);
  assert.equal(new Set(r.map((x) => x.reply.text)).size, 6);
});
test("he does not know: no buttons that have nothing to do with it", () => {
  const r = talk(["flurb wozzle", "blarg snork", "quux frob"]);
  assert.equal(buttonsOf(r[0]).length, 0);
  assert.equal(buttonsOf(r[1]).length, 0);
});

// ---- Round five
const LISTEN = data.scenes.listen.forks;
const mustHave = process.env.CLIPPY_ANSWERS_MUST_HAVE;
test(
  "the fifteen facts visitors want most: at least 90 % of the half put aside, in every language, and never as examples",
  { skip: !mustHave },
  () => {
    const rows = rowsOf(mustHave),
      own = new Set(ownExamples().map((x) => same(x.text)));
    // Short ones ("cv", "where does he live") had been examples before the half was put aside. They do not count.
    assert.equal(rows.length, 900);
    rows.splice(0, rows.length, ...rows.filter((x) => !own.has(same(x.text))));
    assert.ok(rows.length >= 800);
    for (const l of LANGS) {
      const mine = rows.filter((x) => x.lang === l),
        right = mine.filter((x) => check(engine, x).ok).length;
      assert.ok(right / mine.length >= 0.9, l + " " + right + " of " + mine.length);
    }
  },
);
test("listening: at least 15 tones, six lines each, no buttons after something he was told", () => {
  assert.ok(Object.keys(LISTEN).length >= 15);
  for (const [f, fork] of Object.entries(LISTEN))
    for (const l of LANGS) {
      const n = Object.keys(data.texts[l].scenes.listen[f]).length;
      assert.ok(n >= (["name", "span"].includes(f) ? 3 : 6), l + " " + f + " " + n);
      assert.ok(!fork.suggest && !fork.action, f);
    }
  for (const [t, l, fork] of [
    ["my dog died last week", "en", "sad"],
    ["i kept my tax papers with a paperclip for thirty years", "en", null],
    ["meine arbeit macht mich so müde", "de", null],
    ["ich hab heute meine prüfung bestanden", "de", null],
    ["iş yüzünden çok yoruldum bugün", "tr", null],
    ["you made me smile today", "en", null],
  ]) {
    const r = last([t], { lang: l });
    assert.equal(r.reply.scene, "listen", t);
    if (fork) assert.equal(r.reply.fork, fork, t);
    assert.equal(buttonsOf(r).length, 0, t);
  }
});
test("a reaction before a question gets two words at most, the question gets the answer", () => {
  for (const l of LANGS)
    for (const all of Object.values(data.texts[l].scenes.lead))
      for (const t of Object.values(all)) assert.ok(t.split(" ").length <= 2, t);
  for (const [t, l, scene] of [
    ["haha ok calm down. whats his email then?", "en", "contact"],
    ["lol sorry. where does he live", "en", "place_languages"],
    ["danke dir. und wo arbeitet er?", "de", "resume"],
    ["haha güzel. peki nerede yaşıyor?", "tr", "place_languages"],
  ])
    assert.equal(last([t], { lang: l }).reply.scene, scene, t);
});
test("nothing opens unless it was asked for", () => {
  for (const [t, l] of [
    ["where does he work", "en"],
    ["you needn't open the resume", "en"],
    ["no need to open his resume", "en"],
    ["don't open his resume", "en"],
    ["how many years of experience does he have", "en"],
    ["du musst den lebenslauf nicht öffnen", "de"],
    ["wo arbeitet er", "de"],
    ["özgeçmişi açmana gerek yok", "tr"],
    ["nerede çalışıyor", "tr"],
  ])
    assert.equal(last([t], { lang: l }).reply.action, null, t);
});
test("when a line fits: every line knows, a hello in the middle of a talk is no first hello", () => {
  for (const s of Object.values(data.scenes))
    for (const f of Object.values(s.forks))
      for (const line of list(f.say))
        assert.ok([undefined, "first", "middle", "miss", "always"].includes(line.comes));
  const firsts = new Set(
    data.scenes.smalltalk.forks.hello.say
      .filter((x) => x.comes === "first")
      .map((x) => "smalltalk.hello." + x.id),
  );
  assert.ok(firsts.size >= 2);
  for (const [l, hi, ask] of [
    ["en", "hi", "where does he live"],
    ["de", "hallo", "wo wohnt er"],
    ["tr", "selam", "nerede yaşıyor"],
  ])
    for (let i = 0; i < 20; i++) {
      const r = last([ask, hi], { lang: l, random: () => i / 20 });
      assert.ok(!firsts.has(r.reply.key), r.reply.key);
    }
  assert.equal(last(["flurb wozzle", "hello?"]).reply.fork, "still");
});
test("jokes in both directions, over one message or several", () => {
  const r = talk([
    "want to hear a joke?",
    "why did the scarecrow win a prize?",
    "because he was outstanding in his field",
  ]);
  assert.deepEqual(
    r.map((x) => x.reply.scene + "." + x.reply.fork),
    ["joke.offer", "joke.why", "joke.react"],
  );
  const k = talk(["knock knock", "lettuce", "lettuce in, it's cold"]);
  assert.deepEqual(
    k.map((x) => x.reply.fork),
    ["who", "who2", "react"],
  );
  assert.match(k[1].reply.text, /lettuce/i);
  for (const [t, l] of [
    ["why did the paperclip go to therapy? because it had attachment issues", "en"],
    ["warum ging die büroklammer zum arzt? weil sie sich verbogen fühlte", "de"],
    ["ataç neden terapiye gitmiş? çünkü bağlanma sorunları varmış", "tr"],
  ])
    assert.equal(last([t], { lang: l }).reply.fork, "react", t);
  assert.equal(last(["tell me a joke", "that was funny!"]).reply.fork, "pleased");
});
test("laughter in every spelling", () => {
  for (const t of [
    "haha",
    "hahhaha",
    "hahahhhahahahhaah",
    "lol",
    "lmao even",
    "rofl",
    "sjsj",
    ":D",
    "hehe",
  ])
    assert.equal(last([t]).reply.scene, "emoji_laugh", t);
  for (const t of ["random", "ahahaha", "sjsjsj"])
    assert.equal(last([t], { lang: "tr" }).reply.scene, "emoji_laugh", t);
});
test('"did you mean" only after a question, and his own address is no secret', () => {
  for (const [t, l] of [
    ["my first computer was beige and huge", "en"],
    ["mein nachbar hat drei katzen und ein boot", "de"],
    ["dün akşam balkonda çay içtim", "tr"],
  ])
    assert.notEqual(last([t], { lang: l }).result.kind, "unsure", t);
  assert.equal(last(["is hire@aktasalper.com right?"]).reply.scene, "contact");
  assert.equal(last(["my email is someone@example.com"]).reply.scene, "private_contact");
});
