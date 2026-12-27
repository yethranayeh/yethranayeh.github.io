// The names Clippy learns are checked against the site's own data, so the two cannot drift apart.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Engine, LANGS } from "../tools/clippy-answers/load.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { projects } from "./src/config/projects.ts";
      export { openInNotepad, windows } from "./src/config/windows.ts";
      export { blogUrl } from "./src/features/ExperiencesWindow/pages.ts";
      export { core } from "./src/features/Clippy/answers/data/core.ts";
      export { language as languageEn } from "./src/features/Clippy/answers/data/language.en.ts";
      export { language as languageDe } from "./src/features/Clippy/answers/data/language.de.ts";
      export { language as languageTr } from "./src/features/Clippy/answers/data/language.tr.ts";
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
const { projects, openInNotepad, windows, blogUrl, core, languageEn, languageDe, languageTr } =
  await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
const languages = { en: languageEn, de: languageDe, tr: languageTr };
const pageData = (l) => ({
  ...core,
  words: { [l]: languages[l].words },
  packed: { [l]: languages[l].packed },
  named: { [l]: languages[l].named },
  priors: { [l]: languages[l].priors },
  texts: { [l]: languages[l].texts },
});
const assembled = Object.fromEntries(LANGS.map((l) => [l, Engine.assemble(pageData(l), l)]));
const readFile = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const readJson = (rel) => JSON.parse(readFile(rel));
const i18n = Object.fromEntries(
  LANGS.map((l) => [
    l,
    {
      general: readJson(`src/i18n/${l}/general.json`),
      menu: readJson(`src/i18n/${l}/menu.json`),
      content: readJson(`src/i18n/${l}/content.json`),
    },
  ]),
);
const textOf = (lang, key) => {
  const [ns, ...rest] = key.split(":");
  return rest
    .join(":")
    .split(".")
    .reduce((o, k) => o?.[k], i18n[lang][ns]);
};
const WINDOWS_NAMED = [
  "computer",
  "terminal",
  "experiences",
  "winamp",
  "vigenereCipher",
  "notepad",
];

test("projects: every project on the site stands in the generated data with the same links", () => {
  const things = Object.values(assembled.en.things);
  for (const p of projects) {
    const t = things.find((x) => x.kind === "project" && x.title === p.name);
    assert.ok(t, p.name);
    assert.equal(t.website ?? null, p.website ?? null, p.name);
    assert.equal(t.repo ?? null, p.repo ?? null, p.name);
  }
});

test("windows: every named window exists on the site, and its title is the site's text in each language", () => {
  const named = Object.entries(assembled.en.things)
    .filter(([, t]) => t.kind === "window")
    .map(([id]) => id);
  const notepad = openInNotepad("test").window;
  assert.ok(notepad.id.startsWith("notepad:"));
  assert.equal(notepad.title, "content:notepad.title");
  for (const id of named) assert.ok(Object.hasOwn(windows, id) || id === "notepad", id);
  for (const id of WINDOWS_NAMED) assert.ok(named.includes(id), id);
  for (const l of LANGS)
    for (const id of named) {
      const thing = assembled[l].things[id];
      const title = id === "notepad" ? notepad.title : windows[id].title;
      assert.equal(thing.title[l], textOf(l, title), l + " " + id);
    }
});

test("facts: links, company, university and the latest post match the site's own data", () => {
  const resume = readFile("src/features/ResumeWindow.tsx");
  const github = resume.match(/https:\/\/github\.com\/([A-Za-z0-9-]+)/)?.[1];
  const linkedin = resume.match(/https:\/\/www\.linkedin\.com\/in\/([A-Za-z0-9-]+)/)?.[1];
  const mail = readFile("src/components/MailLink.tsx").match(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+)/);
  assert.ok(github);
  assert.ok(linkedin);
  assert.ok(mail);
  assert.equal(core.address, assembled.en.facts.email);
  for (const l of LANGS) {
    const { facts, things } = assembled[l];
    assert.equal(facts.github, github, l);
    assert.equal(facts.linkedin, linkedin, l);
    assert.equal(facts.email.split("@")[1], mail[1], l);
    const content = i18n[l].content;
    assert.ok(content.introduction["about-current-job"].includes(facts.earlier_company), l);
    const wordsOf = (text) =>
      text
        .toLowerCase()
        .split(/[^\p{L}]+/u)
        .filter((w) => w.length >= 2);
    const about = new Set(wordsOf(content.introduction["about-me"]));
    for (const w of wordsOf(facts.university[l])) assert.ok(about.has(w), l + " " + w);
    const post = Object.values(things).find((t) => t.kind === "post");
    assert.ok(post, l);
    assert.ok(post.website.startsWith(blogUrl), l);
    assert.equal(facts.latest_post, post.title, l);
  }
});
