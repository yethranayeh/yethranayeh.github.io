// npm run clippy:answers -- --pool <file>: turns the data files in tools/clippy-answers into typed modules under
// src/features/Clippy/answers/data/ and prints their real sizes. Run by hand, not as part of the site build.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Engine, LANGS, allExamples, groupsByLanguage, loadData, poolExamples, priorOf } from "./load.mjs";

const NEEDS_POOL = "clippy:answers needs the question pool file: npm run clippy:answers -- --pool <file>. The pool holds messages from strangers and is not kept in the repository.";
const argv = process.argv.slice(2);
let poolPath = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--pool") poolPath = argv[++i] ?? null;
  else if (argv[i].startsWith("--pool=")) poolPath = argv[i].slice("--pool=".length);
}
let poolRows;
try { poolRows = poolExamples(poolPath); } catch { console.error(NEEDS_POOL); process.exit(1); }

const OUT = fileURLToPath(new URL("../../src/features/Clippy/answers/data/", import.meta.url));
const ENGINE = fileURLToPath(new URL("../../src/features/Clippy/answers/engine.ts", import.meta.url));
const { texts, examples: _, ...core } = loadData([]), examples = allExamples(poolRows);
// He reads small letters without accents and no marks anyway. Texts with other signs ("c#", emoji) stay as they are.
// Except in German: "ü" tells him that "ue" is the same.
const short = (text, lang) => (/^[\p{L}\p{N}\s.,?!'’-]+$/u.test(text) && !/\d[.,]\d/.test(text) ? (lang === "de" ? text.toLowerCase() : Engine.normalise(text)).replace(/[.,?!]+(?=\s|$)/g, "").replace(/\s+/g, " ") : text.replaceAll("|", " "));
const pack = (list) => { // { own: { topic: "a|b", "topic#topic.kind": "c" }, pool: { "topic,also": "c|d" } }
  const out = {};
  for (const e of list) { const k = (e.topics.join(",") || "none") + (e.kind ? "#" + e.kind : ""), o = (out[e.from] ??= {}); o[k] = (o[k] ? o[k] + "|" : "") + short(e.text, e.lang); }
  return out;
};
// What each module holds: core.ts for every language, language.<l>.ts the rest of the first part (words, examples,
// the lines of scenes without "part"), more.<l>.ts the second part (the lines of scenes with "part": 2, what is behind his lines).
const groups = groupsByLanguage(core.groups), at = (o, key) => key.split(".").reduce((x, k) => x[k], o), keys = Engine.keysOf(core.scenes, 1), later = Engine.keysOf(core.scenes, 2);
const prior = priorOf(examples), used = Object.fromEntries(LANGS.map((l) => [l, new Set(Engine.create({ ...core, texts: {}, phrases: {}, examples: examples.filter((e) => e.lang === l), groups: groups.all }).index.keys())]));
// Titles in three languages go to the files of the languages.
const named = Object.fromEntries(LANGS.map((l) => [l, { things: [], facts: [] }]));
const strip = (x, to) => (!x || typeof x !== "object" || Array.isArray(x) ? x : LANGS.every((l) => l in x) ? (LANGS.forEach((l) => named[l][to].push(x[l])), { l: 1 }) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, strip(v, to)])));
const { phrases, ...rest } = core, shared = { ...rest, things: strip(core.things, "things"), facts: strip(core.facts, "facts") }, moreForks = Object.fromEntries(Object.entries(core.scenes).filter(([, s]) => s.part === 2).map(([id, s]) => [id, s.forks]));
const coreValue = { ...shared, scenes: Object.fromEntries(Object.entries(shared.scenes).map(([id, { forks, ...s }]) => [id, s.part === 2 ? s : { ...s, forks }])), groups: groups.all, texts: {}, packed: {}, words: {}, phrases: {}, priors: {}, named: {} };
const HEADER = "// Written by tools/clippy-answers/build.mjs, do not edit by hand.\n";
const files = { "core.ts": HEADER + "export const core = " + JSON.stringify(coreValue) + ";\n" };
for (const l of LANGS) {
  const { scenes, notes, follow, plain, ...rest } = texts[l], mine = Object.fromEntries(Object.entries(prior).filter(([k]) => k === "" || k.startsWith("g:") || used[l].has(k)));
  files["language." + l + ".ts"] = HEADER + "export const language = " + JSON.stringify({ words: groups[l], packed: pack(examples.filter((e) => e.lang === l)), named: named[l], priors: mine, texts: [keys[0].map((k) => at(scenes, k)), keys[1].map((k) => at(notes, k)), rest] }) + ";\n";
  files["more." + l + ".ts"] = HEADER + "export const more = " + JSON.stringify([later[0].map((k) => at(scenes, k)), later[1].map((k) => at(notes, k)), follow, moreForks, phrases[l], plain]) + ";\n";
}
// The engine is measured as the page gets it: minified and bundled with the words it imports, then gzipped.
const built = await build({ entryPoints: [ENGINE], bundle: true, minify: true, format: "esm", platform: "browser", target: "es2022", write: false, logLevel: "silent" });
const engineMin = Buffer.from(built.outputFiles[0].text), engineRaw = fs.readFileSync(ENGINE);
const LIMITS = [60000, 55000];
const zip = (x) => zlib.gzipSync(x, { level: 9 }).length, kb = (n) => (n / 1000).toFixed(1) + " KB";
const zipEngine = zip(engineMin), zipCore = zip(files["core.ts"]);
console.log("Engine: " + kb(zip(engineRaw)) + " gzip as written, " + kb(zipEngine) + " minified");
console.log("Examples: " + examples.filter((e) => e.from === "own").length + " own, " + examples.filter((e) => e.from === "pool").length + " from " + path.basename(poolPath));
let tooBig = false;
for (const l of LANGS) {
  const zipLanguage = zip(files["language." + l + ".ts"]), first = zipEngine + zipCore + zipLanguage, second = zip(files["more." + l + ".ts"]);
  const big = first > LIMITS[0] || second > LIMITS[1];
  if (big) tooBig = true;
  console.log(l + ": first part " + kb(first) + " gzip (engine " + kb(zipEngine) + ", core " + kb(zipCore) + ", language." + l + " " + kb(zipLanguage) + "), second part " + kb(second) + (big ? ", TOO BIG" : ""));
}
if (tooBig) process.exit(1);
fs.mkdirSync(OUT, { recursive: true });
for (const [name, text] of Object.entries(files)) fs.writeFileSync(OUT + name, text);
