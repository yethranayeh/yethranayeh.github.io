// The wording files and the data Clippy is given: src/i18n/{en,de,tr}/clippy.json, lines.ts and data.ts.
// Nothing here repeats a sentence from clippy.json; everything is read from the files.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import i18next from "i18next";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { LINES, PARTS } from "./src/features/Clippy/lines.ts";
      export { splitEmphasis } from "./src/features/Clippy/words.ts";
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
const { LINES, PARTS, splitEmphasis, clippyData, clippyNames, cDriveRoot } =
  await import(url);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const LANGS = ["en", "de", "tr"];
const GROUPS = ["lines", "notes", "actions"];
// The texts are nested by subject. Here every text stands under its path, such as "resume.copied.agents".
const flat = (tree, prefix = "") =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? flat(value, prefix + key + ".")
      : [[prefix + key, value]],
  );
const NESTED = Object.fromEntries(LANGS.map((l) => [l, readJson(`src/i18n/${l}/clippy.json`)]));
const TEXTS = Object.fromEntries(
  LANGS.map((l) => [
    l,
    Object.fromEntries(GROUPS.map((group) => [group, Object.fromEntries(flat(NESTED[l][group]))])),
  ]),
);
const MENU = Object.fromEntries(LANGS.map((l) => [l, readJson(`src/i18n/${l}/menu.json`)]));
const CONTENT = Object.fromEntries(LANGS.map((l) => [l, readJson(`src/i18n/${l}/content.json`)]));

// Text smileys, longest first so a longer smiley is not read as a shorter one.
// Text smileys: happy and sad faces, unsure and flat, tongues, winks, tears, wide eyes, hugs.
const SMILEYS = [
  ":-)",
  ":-(",
  ":-/",
  ":-D",
  ":-P",
  ":-O",
  ":-o",
  ":-|",
  ":-]",
  ";-)",
  ";P",
  ";-P",
  ";D",
  ";-D",
  ":')",
  ":'-(",
  ":'(",
  "^^",
  "<3",
  ":)",
  ":(",
  ":/",
  ":D",
  ":P",
  ":O",
  ":o",
  ":|",
  ":]",
  ";)",
  ":3",
  ":*",
  ":-*",
  ":S",
  ":s",
  ":@",
  ":\\",
  ":-\\",
  ":$",
  ":-$",
  ":c",
  ":-c",
];
const escaped = SMILEYS.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const SMILEY_DOT = new RegExp(`(?:${escaped.join("|")})\\.`);
/** Reports a text smiley that is immediately followed by a full stop, such as a sad face and then a dot. */
const smileyBeforeFullStop = (text) => SMILEY_DOT.test(text);

const placeholders = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

test("the three clippy.json files exist with the same keys in lines, notes and actions", () => {
  for (const l of LANGS) assert.ok(LANGS.includes(l));
  for (const l of LANGS) {
    const j = TEXTS[l];
    assert.equal(typeof j, "object");
    for (const group of GROUPS) {
      assert.equal(typeof j[group], "object", `${l}.${group}`);
      assert.ok(!Array.isArray(j[group]), `${l}.${group}`);
      for (const [key, value] of Object.entries(j[group])) {
        assert.equal(typeof value, "string", `${l}.${group}.${key} is a text`);
        assert.ok(value.trim().length > 0, `${l}.${group}.${key} is not empty`);
      }
    }
    for (const group of GROUPS) {
      const keys = Object.keys(j[group]).sort();
      const enKeys = Object.keys(TEXTS.en[group]).sort();
      assert.deepEqual(keys, enKeys, `${l}.${group} has the same keys as en.${group}`);
    }
    assert.deepEqual(Object.keys(NESTED[l]).sort(), [...GROUPS].sort(), l + " has no other group");
  }
});

test("every key has the same set of {{placeholders}} in all three languages", () => {
  for (const group of GROUPS) {
    for (const key of Object.keys(TEXTS.en[group])) {
      const en = placeholders(TEXTS.en[group][key]);
      for (const l of ["de", "tr"]) {
        assert.deepEqual(
          placeholders(TEXTS[l][group][key]),
          en,
          `${l}.${group}.${key} placeholders`,
        );
      }
    }
  }
});

test("no sentence ends a text smiley with a full stop", () => {
  // The detector itself is tried on synthetic strings, not on a text from clippy.json.
  assert.equal(smileyBeforeFullStop("x :/."), true);
  assert.equal(smileyBeforeFullStop("x :/"), false);
  assert.equal(smileyBeforeFullStop("x :-)."), true);
  assert.equal(smileyBeforeFullStop("x :-)"), false);
  assert.equal(smileyBeforeFullStop("x ^^."), true);
  assert.equal(smileyBeforeFullStop("x ^^"), false);
  assert.equal(smileyBeforeFullStop("https://example.com"), false);
  for (const l of LANGS)
    for (const group of GROUPS)
      for (const [key, text] of Object.entries(TEXTS[l][group]))
        assert.equal(smileyBeforeFullStop(text), false, `${l}.${group}.${key}`);
});

test("stress markers are paired and splitEmphasis returns plain segments, never HTML", () => {
  for (const l of LANGS)
    for (const group of GROUPS)
      for (const [key, text] of Object.entries(TEXTS[l][group])) {
        assert.equal((text.match(/\*/g) ?? []).length % 2, 0, `${l}.${group}.${key} has paired *`);
        const segments = splitEmphasis(text);
        assert.equal(
          segments.map((s) => s.text).join(""),
          text.replaceAll("*", ""),
          `${l}.${group}.${key} without asterisks`,
        );
        for (const segment of segments) {
          assert.deepEqual(Object.keys(segment).sort(), ["stress", "text"]);
          assert.equal(typeof segment.text, "string");
          assert.ok(["none", "em", "strong"].includes(segment.stress));
          assert.ok(!segment.text.includes("*"), `${l}.${group}.${key} has no unmatched *`);
        }
        assert.doesNotMatch(JSON.stringify(segments), /<\/?(?:em|i|b|strong)>/i);
      }
  assert.deepEqual(splitEmphasis("plain *stress* tail"), [
    { text: "plain ", stress: "none" },
    { text: "stress", stress: "em" },
    { text: " tail", stress: "none" },
  ]);
  assert.deepEqual(splitEmphasis("*a* and *b*"), [
    { text: "a", stress: "em" },
    { text: " and ", stress: "none" },
    { text: "b", stress: "em" },
  ]);
  assert.deepEqual(splitEmphasis("*calm* **LOUD**, x"), [
    { text: "calm", stress: "em" },
    { text: " ", stress: "none" },
    { text: "LOUD", stress: "strong" },
    { text: ", x", stress: "none" },
  ]);
  assert.equal(splitEmphasis("plain *stress* tail").map((s) => s.text).join(""), "plain stress tail");
  assert.doesNotMatch(JSON.stringify(splitEmphasis("plain *stress* tail")), /<|>/);
  // An unmatched asterisk stays as it is in a plain segment.
  assert.deepEqual(splitEmphasis("odd *star"), [{ text: "odd *star", stress: "none" }]);
  assert.deepEqual(splitEmphasis(""), []);
});

test("i18next finds every nested text by its path, and keeps menu keys", async () => {
  const resources = {};
  for (const l of LANGS)
    resources[l] = {
      clippy: NESTED[l],
      menu: MENU[l],
      content: CONTENT[l],
    };
  const i18n = i18next.createInstance();
  await i18n.init({
    lng: "en",
    fallbackLng: ["en"],
    resources,
    ns: ["clippy", "menu", "content"],
    defaultNS: "menu",
    interpolation: { escapeValue: false },
  });
  assert.equal(i18n.options.keySeparator, ".");
  assert.equal(i18n.options.nsSeparator, ":");
  for (const l of LANGS) {
    await i18n.changeLanguage(l);
    for (const group of GROUPS) {
      for (const [key, value] of Object.entries(TEXTS[l][group])) {
        assert.equal(i18n.t(`clippy:${group}.${key}`), value, `${l}.${group}.${key}`);
      }
    }
    // The default key separator still reads nested menu keys.
    assert.equal(i18n.t("window.resume"), MENU[l].window.resume, `${l} menu window.resume`);
  }
});

test("lines.ts: every line has a text key and every follow label exists in actions", () => {
  const promises = LINES.filter((l) => l.id === "bikeRide.promise");
  assert.equal(promises.length, 1, "the promise line exists");
  // A line with several texts picks its key from what is known now.
  const keysOf = (line) =>
    line.key ? [true, false].map((yes) => line.key({ night: yes, early: yes })) : [line.id];
  const used = LINES.flatMap(keysOf);
  assert.equal(new Set(used).size, used.length, "no text belongs to two lines");
  for (const l of LANGS) {
    // Every line has its text, and every text belongs to a line.
    assert.deepEqual(Object.keys(TEXTS[l].lines).sort(), [...used].sort(), l);
    for (const line of LINES)
      if (line.follow)
        assert.ok(
          Object.hasOwn(TEXTS[l].actions, line.follow.label),
          `${l}.actions has ${line.follow.label} for ${line.id}`,
        );
    for (const label of ["dismiss", "sendAway"])
      assert.ok(Object.hasOwn(TEXTS[l].actions, label), `${l}.actions.${label}`);
  }
  const partIds = LINES.map((l) => l.id.match(/^resume\.copied\.(\w+)$/)?.[1]).filter(Boolean);
  assert.equal(partIds.length, 12, "twelve resume passages");
  assert.deepEqual(Object.keys(PARTS).sort(), [...partIds].sort());
  for (const l of LANGS)
    for (const part of partIds)
      assert.equal(typeof TEXTS[l].lines["resume.copied." + part], "string", `${l} ${part}`);
});

test("brain.ts: every note it writes has a text, and every note text is used", () => {
  const source = fs.readFileSync(path.join(root, "src/features/Clippy/brain.ts"), "utf8");
  const quoted = new Set([...source.matchAll(/"([a-z]\w*(?:\.\w+)+)"/gi)].map((m) => m[1]));
  // Written as "opened." + what.
  for (const what of ["resume", "projects", "website", "source", "log"]) quoted.add("opened." + what);
  for (const key of Object.keys(TEXTS.en.notes))
    if (!key.startsWith("copying.what.")) assert.ok(quoted.has(key), key + " is used");
  for (const [, key] of source.matchAll(/\bnote\("([\w.]+)"[,)]/g))
    assert.ok(Object.hasOwn(TEXTS.en.notes, key), key + " has a text");
});

test("data: the logo folder on drive C: and the names from the i18n files", () => {
  const folder = (entry, name) =>
    entry.children.find((e) => e.kind === "folder" && e.name === name);
  const logo = folder(folder(folder(cDriveRoot, "My Documents"), "Pictures"), "Logo");
  assert.ok(logo && logo.kind === "folder", "the Logo folder is on drive C:");
  const files = logo.children.filter((e) => e.kind === "file").map((e) => e.name);
  assert.ok(files.includes("08-depth.png"), "the glowing logo is one of the files");
  assert.equal(clippyData.count, files.length);
  assert.equal(clippyData.glowing, files.indexOf("08-depth.png") + 1);
  for (const l of LANGS) {
    for (const id of ["resume", "projects", "winamp", "terminal"]) {
      assert.equal(clippyNames[l][id], MENU[l].window[id], `${l} name of ${id}`);
    }
  }
});

test("the new test files hardcode no complete wording from clippy.json", () => {
  const files = ["tests/clippy-brain.test.mjs", "tests/clippy-texts.test.mjs"];
  for (const file of files) {
    const src = fs.readFileSync(path.join(root, file), "utf8");
    for (const l of LANGS)
      for (const group of GROUPS)
        for (const [key, text] of Object.entries(TEXTS[l][group])) {
          if (text.length > 20)
            assert.ok(
              !src.includes(text),
              `${file} contains the complete wording of ${l}.${group}.${key}`,
            );
        }
  }
});
