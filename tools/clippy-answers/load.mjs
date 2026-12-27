// Puts the data files together for Node. build.mjs uses it to write the data modules.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
export const HERE = fileURLToPath(new URL(".", import.meta.url));
export const LANGS = ["en", "de", "tr"];
const json = (f) => JSON.parse(fs.readFileSync(HERE + f, "utf8"));
export const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
export const same = (text) => Engine.normalise(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// The engine is TypeScript: bundle it for Node and import the bundle from a data: URL.
const ENGINE = fileURLToPath(new URL("../../src/features/Clippy/answers/engine.ts", import.meta.url));
const bundled = await build({ entryPoints: [ENGINE], bundle: true, format: "esm", platform: "node", write: false, logLevel: "silent" });
export const Engine = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].text).toString("base64"));

// The right topics of one line, most fitting first. [] when it has none.
export function rightTopics(x) {
  if ("topic" in x) return [...new Set([x.topic, ...(x.also || [])].filter(Boolean))];
  const [a, b] = x.top;
  if (a[1] < 0.5) return [];
  return b && b[1] >= 0.5 && a[1] - b[1] <= 0.1 + 1e-9 ? [a[0], b[0]] : [a[0]];
}
export function ownExamples() {
  const out = [];
  // own.*.txt: "topic: a | b". kinds.*.txt: "topic.kind: a | b", which also says what kind of question it is.
  for (const lang of LANGS) for (const row of ["own", "kinds"].flatMap((f) => fs.readFileSync(HERE + "examples/" + f + "." + lang + ".txt", "utf8").split("\n"))) {
    const cut = row.indexOf(":");
    if (cut < 0) continue;
    const key = row.slice(0, cut), topic = key.split(".")[0];
    for (const text of row.slice(cut + 1).split(" | ")) if (text.trim()) out.push({ text: text.trim(), lang, topics: [topic], from: "own", ...(key !== topic ? { kind: key } : {}) });
  }
  return out;
}
// A message that needs the one before it teaches nothing on its own.
// The question pool is a .jsonl file of messages from strangers. It is not kept in the repository, so its path is passed in.
export function poolExamples(file) {
  if (!file) throw new Error("poolExamples needs the question pool file. The pool holds messages from strangers and is not kept in the repository.");
  let rows;
  try { rows = lines(file); } catch (error) { throw new Error("Cannot read the question pool file " + file + ": " + error.message); }
  return rows.filter((x) => !x.before).map((x) => ({ text: Engine.redact(x.text), lang: x.lang, topics: rightTopics(x), from: "pool" }));
}
export function allExamples(pool = poolExamples()) {
  const inPool = new Set(pool.map((x) => same(x.text)));
  // An own example that also stands in the pool counts as the pool's, so that no part of the pool leaks.
  // A phrase that stands in both files counts once, with its kind.
  const written = ownExamples(), kinded = new Set(written.filter((x) => x.kind).map((x) => x.lang + same(x.text)));
  const all = written.filter((x) => x.kind || !kinded.has(x.lang + same(x.text))), own = all.filter((x) => !inPool.has(same(x.text)));
  // The pool's own message then takes over the kind, if it is about the same topic.
  const kinds = new Map(all.filter((x) => x.kind).map((x) => [same(x.text), x.kind]));
  return [...own, ...pool.map((x) => { const kind = kinds.get(same(x.text)); return kind && x.topics.includes(kind.split(".")[0]) ? { ...x, kind } : x; })];
}
// The files in more/: "=== scene", "== version | topic | gesture | option=value", then lines "en? phrases",
// "en: what he says", "owner en: ..." and "en+ what is behind it".
function readMore() {
  const scenes = {}, cues = Object.fromEntries(LANGS.map((l) => [l, {}])), plain = Object.fromEntries(LANGS.map((l) => [l, {}])), texts = Object.fromEntries(LANGS.map((l) => [l, {}])), follow = Object.fromEntries(LANGS.map((l) => [l, {}])), say = Object.fromEntries(LANGS.map((l) => [l, {}]));
  let scene = "small", fork = null, id = null;
  for (const row of ["small", "talk"].flatMap((f) => fs.readFileSync(HERE + "more/" + f + ".txt", "utf8").split("\n").slice(3)).concat("")) {
    if (row.startsWith("=== ")) { scene = row.slice(4).trim(); id = null; continue; }
    if (row.startsWith("== ")) {
      const [name, topic, gesture, ...options] = row.slice(3).split(" | ").map((x) => x.trim());
      id = name; fork = { say: [], gesture, ...(topic === "-" ? {} : { topic }) };
      for (const o of options) {
        const [k, v] = o.split("=");
        if (k === "suggest") fork.suggest = v.split(","); else if (k === "list") fork.list = true; else if (["effect", "after", "comes", "state"].includes(k)) fork[k] = v; else if (k === "email") fork.action = { do: "email", how: "button" };
        else if (k === "buttons") { fork.buttons = v.split(",").map((b) => { const [i, to] = b.split(":"); return { id: i, to }; }); fork.next = Object.fromEntries(fork.buttons.map((b) => ["~letter_" + b.id.at(-1), b.to])); }
        else throw new Error("more/small.txt: " + o);
      }
      (scenes[scene] ??= { when: {}, part: 2, forks: {} }).forks[id] = fork;
      continue;
    }
    const m = id && row.match(/^(owner )?(en|de|tr)([?:+~]) (.+)$/);
    if (!m) { if (id && row.trim()) throw new Error("more/small.txt: " + row); continue; }
    const [, owner, l, sign, text] = m, key = scene + "." + id;
    if (sign === "?") say[l][key] = text;
    else if (sign === "~") cues[l][key] = text;
    else if (sign === "+") follow[l][key] = text;
    else { const all = ((texts[l][scene] ??= {})[id] ??= {}), n = String(Object.keys(all).length + 1); all[n] = text; if (l === "en") fork.say.push(owner ? { id: n, by: "owner" } : n); }
  }
  let key = null;
  for (const row of fs.readFileSync(HERE + "more/follow.txt", "utf8").split("\n")) {
    if (row.startsWith("== ")) key = row.slice(3).trim();
    else if (key && row.trim()) { const m = row.match(/^(en|de|tr): (.+)$/); if (!m) throw new Error("more/follow.txt: " + row); follow[m[1]][key] = m[2]; }
  }
  // more/plain.txt: what he says when all lines of a version are used, without a joke. "*" is for all others.
  for (const row of fs.readFileSync(HERE + "more/plain.txt", "utf8").split("\n").slice(1)) {
    if (row.startsWith("== ")) key = row.slice(3).trim();
    else if (row.trim()) { const m = row.match(/^(en|de|tr): (.+)$/); if (!m) throw new Error("more/plain.txt: " + row); (plain[m[1]][key] ??= []).push(m[2]); }
  }
  return { scenes, texts, follow, say, cues, plain };
}
// more/cues.txt: "$name en: a/b" is a list of words, "== >scene.version" an existing version, "en~" its cues.
function readCues() {
  const sets = Object.fromEntries(LANGS.map((l) => [l, {}])), cues = Object.fromEntries(LANGS.map((l) => [l, {}]));
  let key = null;
  for (const row of fs.readFileSync(HERE + "more/cues.txt", "utf8").split("\n").slice(1)) {
    const set = row.match(/^\$(\w+) (en|de|tr): (.+)$/), cue = row.match(/^(en|de|tr)~ (.+)$/);
    if (row.startsWith("== ")) key = row.slice(3).trim();
    else if (set) sets[set[2]][set[1]] = set[3];
    else if (cue && key) cues[cue[1]][key] = cue[2];
    else if (row.trim() && key) throw new Error("more/cues.txt: " + row);
  }
  return { sets, cues };
}
export function loadData(examples = allExamples()) {
  const site = json("site.json"), names = json("names.json"), scenes = {}, texts = {}, phrases = {}, more = readMore(), hear = readCues(), words = json("more/words.json"), targets = {};
  for (const f of fs.readdirSync(HERE + "scenes").sort()) if (f.endsWith(".json")) scenes[f.slice(0, -5)] = json("scenes/" + f);
  Object.assign(scenes, more.scenes);
  for (const [id, t] of Object.entries(words.order.targets)) targets[id] = Object.fromEntries(Object.entries(t).filter(([k]) => !["en", "de", "tr"].includes(k)));
  for (const l of LANGS) {
    texts[l] = json("texts/" + l + ".json");
    Object.assign(texts[l].scenes, more.texts[l]);
    texts[l].follow = more.follow[l]; texts[l].plain = more.plain[l];
    const routes = Object.entries(words.routes).map(([to, by]) => [">" + to, by[l]]), refs = Object.entries(words.ref).map(([to, by]) => ["ref." + to, by[l]]);
    phrases[l] = { speech: words.speech[l], sets: hear.sets[l], cues: { ...hear.cues[l], ...more.cues[l] }, fill: words.fill[l], say: { why: words.why[l], more: words.more[l], really: words.really[l], ...Object.fromEntries([...refs, ...routes]), ...more.say[l] }, nth: words.nth[l], nthFill: words.nthFill[l],
      verbs: words.order.verbs[l], around: words.order.around[l], never: words.order.never[l], targets: Object.fromEntries(Object.entries(words.order.targets).map(([id, t]) => [id, t[l]])), either: words.either[l] };
  }
  const { "//": _, ...facts } = site.facts, { tongues, hello, scripts, switchTo } = words;
  return { ...site, facts: { ...facts, ...names.facts }, latest: names.latest, things: { ...names.things, ...json("things.json") }, groups: json("groups.json"), scenes, texts, examples, phrases, targets, hello, tongues: { main: LANGS, tongues, hello, scripts, switchTo } };
}
const EVERYWHERE = ["hello", "thanks", "bye", "yes", "no"];
// A word of a group that only one language uses arrives with that language. "all" holds the others.
export function groupsByLanguage(all) {
  const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").replace(/ß/g, "ss");
  const read = (f) => plain(fs.readFileSync(HERE + f, "utf8")).split(/[^\p{L}\p{N}]+/u);
  const used = Object.fromEntries(LANGS.map((l) => [l, [...new Set(["examples/own." + l + ".txt", "examples/kinds." + l + ".txt", "texts/" + l + ".json"].flatMap(read))]]));
  const speaks = (word, l) => word.split("_").every((part) => used[l].some((w) => (part.endsWith("*") ? w.startsWith(part.slice(0, -1)) : w === part)));
  const groups = Object.fromEntries(["all", ...LANGS].map((l) => [l, {}]));
  for (const [name, words] of Object.entries(all)) {
    groups.all[name] = "";
    // "hey" and "ciao" are understood everywhere.
    for (const word of words.split(" ")) { const only = EVERYWHERE.includes(name) ? [] : LANGS.filter((l) => speaks(word, l)), to = groups[only.length === 1 ? only[0] : "all"]; to[name] = (to[name] ? to[name] + " " : "") + word; }
  }
  return groups;
}
// What the word groups mean, learned from the examples of all three languages.
export function priorOf(examples, settings) {
  const data = loadData(examples), count = new Map();
  // Words two languages share ("website", "projekt") count as well.
  const of = (e) => new Set(Engine.split(e.text).map((w) => "s:" + Engine.stem(w.word)));
  for (const l of LANGS) { const here = new Set(); for (const e of examples) if (e.lang === l) for (const k of of(e)) here.add(k); for (const k of here) count.set(k, (count.get(k) || 0) + 1); }
  return Engine.create({ ...data, phrases: {} }, settings).learned(new Set([...count].filter(([, n]) => n > 1).map(([k]) => k)));
}
// One engine per language, each with what the page loads for it and no more.
export function teamOf(examples = allExamples(), settings) {
  const data = loadData([]), groups = groupsByLanguage(data.groups), prior = priorOf(examples, settings), engines = {};
  const get = (l) => (engines[l] ??= Engine.create({ ...data, texts: { [l]: data.texts[l] }, phrases: { [l]: data.phrases[l] }, prior, examples: examples.filter((e) => e.lang === l),
    groups: Object.fromEntries(Object.keys(groups.all).map((g) => [g, [groups.all[g], groups[l][g]].filter(Boolean).join(" ")])) }, settings));
  return Object.assign(Engine.team(get, data.tongues), { get });
}
