import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(root, "tools/check-conventions.mjs");

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
  return result;
}

function makeFixture({ files = {}, baseline, gitignore, tracked = [] } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "conventions-"));
  git(dir, ["init", "-q"]);
  for (const [relative, content] of Object.entries(files)) {
    const full = path.join(dir, relative);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  if (gitignore !== undefined) writeFileSync(path.join(dir, ".gitignore"), gitignore);
  if (baseline !== undefined) {
    mkdirSync(path.join(dir, "tools"), { recursive: true });
    writeFileSync(
      path.join(dir, "tools/conventions-baseline.json"),
      `${JSON.stringify(baseline, null, 2)}\n`,
    );
  }
  if (tracked.length) git(dir, ["add", ...tracked]);
  return dir;
}

function run(dir, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: dir,
    encoding: "utf8",
  });
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

function readBaseline(dir) {
  return JSON.parse(readFileSync(path.join(dir, "tools/conventions-baseline.json"), "utf8"));
}

test("a new break fails with file:line, rule and the replacement text", () => {
  const dir = makeFixture({
    files: { "src/new.ts": 'export const color = "#fff";\n' },
    baseline: {},
  });
  const result = run(dir);
  assert.equal(result.status, 1);
  assert.match(result.output, /src\/new\.ts:1/);
  assert.match(result.output, /\[colour\]/);
  assert.match(result.output, /tokens\.scss/);
});

test("a break already in the baseline passes", () => {
  const dir = makeFixture({
    files: { "src/old.ts": 'export const color = "#000";\n' },
    baseline: { "src/old.ts": { colour: 1 } },
    tracked: ["src/old.ts"],
  });
  const result = run(dir);
  assert.equal(result.status, 0);
  assert.match(result.output, /Per-rule totals: colour 1/);
});

test("fewer breaks than baseline pass with a hint, and --update lowers the baseline", () => {
  const dir = makeFixture({
    files: { "src/one.ts": 'export const color = "#000";\n' },
    baseline: { "src/one.ts": { colour: 2 } },
  });
  const normal = run(dir);
  assert.equal(normal.status, 0);
  assert.match(normal.output, /--update/);

  const updated = run(dir, ["--update"]);
  assert.equal(updated.status, 0);
  assert.equal(readBaseline(dir)["src/one.ts"].colour, 1);
});

test("--update lowers a zero count by dropping the entry", () => {
  const dir = makeFixture({
    files: { "src/clean.ts": "export const value = 1;\n" },
    baseline: { "src/clean.ts": { colour: 1 } },
  });
  const updated = run(dir, ["--update"]);
  assert.equal(updated.status, 0);
  assert.equal(readBaseline(dir)["src/clean.ts"], undefined);
});

test("--update never raises a count and still fails while over the baseline", () => {
  const dir = makeFixture({
    files: { "src/two.ts": 'export const a = "#111";\nexport const b = "#222";\n' },
    baseline: { "src/two.ts": { colour: 1 } },
  });
  const result = run(dir, ["--update"]);
  assert.equal(result.status, 1);
  assert.equal(readBaseline(dir)["src/two.ts"].colour, 1);
  assert.match(result.output, /baseline allows 1/);
});

test("an untracked file that is not ignored is scanned", () => {
  const dir = makeFixture({
    files: {
      "src/tracked.ts": "export const value = 1;\n",
      "src/untracked.ts": 'export const color = "#fff";\n',
    },
    baseline: {},
    tracked: ["src/tracked.ts"],
  });
  const result = run(dir);
  assert.equal(result.status, 1);
  assert.match(result.output, /src\/untracked\.ts:1/);
});

test("a gitignored file is skipped", () => {
  const dir = makeFixture({
    files: { "src/ignored.ts": 'export const color = "#fff";\n' },
    gitignore: "src/ignored.ts\n",
    baseline: {},
  });
  const result = run(dir);
  assert.equal(result.status, 0);
  assert.doesNotMatch(result.output, /src\/ignored\.ts/);
});

test("exempt folders and files are skipped", () => {
  const dir = makeFixture({
    files: {
      "src/features/Malware/effect.scss": ".a { overflow: auto; }\n",
      "src/styles/tokens.scss": ":root { --x: #fff; }\n",
    },
    baseline: {},
  });
  const result = run(dir);
  assert.equal(result.status, 0);
  assert.match(result.output, /colour 0/);
  assert.match(result.output, /scroll 0/);
});

test("each remaining rule counts its matches in the per-rule totals", () => {
  const phrase = ["the", "owner"].join(" ");
  const formatCall = ["new", "Intl.NumberFormat"].join(" ");
  const dir = makeFixture({
    files: {
      "src/a.scss": ".a { overflow: auto; }\n.b { clip: rect(0 0 0 0); }\n",
      "src/b.ts": `export const format = ${formatCall}("en");\n`,
      "src/c.tsx": 'export const rows = <table><tr role="row" /></table>;\n',
      "src/d.css": `/* ${phrase} */\n.x { color: #fff; }\n`,
    },
    baseline: {
      "src/a.scss": { scroll: 1, hidden: 1 },
      "src/b.ts": { format: 1 },
      "src/c.tsx": { table: 2 },
      "src/d.css": { private: 1 },
    },
  });
  const result = run(dir);
  assert.equal(result.status, 0);
  assert.match(
    result.output,
    /Per-rule totals: colour 0, scroll 1, format 1, table 2, hidden 1, private 1/,
  );
});

test("an SCSS comment is ignored for colour but counted for private words", () => {
  const phrase = ["the", "owner"].join(" ");
  const dir = makeFixture({
    files: { "src/a.scss": `// #ffffff ${phrase}\n.b { color: red; }\n` },
    baseline: {},
  });
  const result = run(dir);
  assert.equal(result.status, 1);
  assert.match(result.output, /src\/a\.scss:1/);
  assert.match(result.output, /\[private\]/);
  assert.doesNotMatch(result.output, /\[colour\]/);
  assert.match(result.output, /colour 0/);
  assert.match(result.output, /private 1/);
});
