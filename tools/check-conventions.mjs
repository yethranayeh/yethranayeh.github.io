import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Checks design-system conventions against a baseline of existing breaks.
 *
 * A file/rule count above the baseline fails; a count below it passes and
 * suggests lowering the baseline with --update. Updating only lowers numbers
 * and drops entries that reach zero, so the baseline shrinks as files are fixed.
 */

const RULE_NAMES = ["colour", "scroll", "format", "table", "hidden", "private"];

const USE_INSTEAD = {
  colour: "Use a colour token from src/styles/tokens.scss.",
  scroll: "Use WindowBody, ScrollArea or ScrollView.",
  format: "Use the shared formatters.",
  table: "Use Table from react95-tailwind.",
  hidden: "Use the shared visually-hidden part, or one shared class until the library has it.",
  private: "Say what the code does instead of naming who it is for or what inspired it.",
};

const EXEMPTIONS = [
  {
    path: "src/features/ExperiencesWindow/",
    reason: "The pages inside the browser window keep their own classic web look.",
  },
  { path: "src/features/Winamp/skin/", reason: "Adapted Winamp UI SDK skins." },
  { path: "src/features/Winamp/modern-skin.scss", reason: "Adapted Winamp UI SDK skins." },
  { path: "src/features/Malware/", reason: "The malware effect keeps its own animated look." },
  { path: "src/components/PromptWindow/", reason: "The MS-DOS prompt keeps its terminal palette." },
  { path: "src/features/Rain/", reason: "The rain drawing keeps the few pixel colours of the sketch." },
  { path: "src/features/WhiteRoom/", reason: "The white room scene keeps its own look." },
  { path: "src/features/ScreenSaver/", reason: "The screensavers keep their own look." },
  { path: "src/styles/tokens.scss", reason: "Defines the colour tokens." },
];

const SCAN_EXTENSIONS = new Set([".scss", ".css", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx"]);
const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx"]);

const FORMAT_PATTERN =
  /new\s+Intl\.(?:NumberFormat|DateTimeFormat)\b|\btoLocale(?:String|DateString|TimeString)\b/g;
const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/g;
const COLOUR_FUNCTION_PATTERN = /\b(?:rgba?|hsla?)\(/g;
const TABLE_PATTERN = /role=["'](?:row|columnheader)["']|<table\b/g;
const SCROLL_PATTERN = /\boverflow(?:-[xy])?\s*:\s*([^;{}\n]*)/g;
const SCROLL_VALUE_PATTERN = /\b(?:auto|scroll)\b/;
const HIDDEN_PATTERN = /clip\s*:\s*rect\(/g;

const PRIVATE_PATTERNS = [
  ["the", "owner"].join(" "),
  ["the", "prototype"].join(" "),
  ["PORT", "\\d+"].join("-"),
];
const PRIVATE_PATTERN = new RegExp(`\\b(?:${PRIVATE_PATTERNS.join("|")})\\b`, "gi");

function isExempt(file) {
  return EXEMPTIONS.some((entry) =>
    entry.path.endsWith("/") ? file.startsWith(entry.path) : file === entry.path,
  );
}

function listFiles(root) {
  const result = spawnSync(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      "src",
      "tests",
      "tools",
      "worker",
    ],
    { cwd: root, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`git ls-files failed: ${result.stderr.trim()}`);
  }
  return result.stdout
    .split("\n")
    .filter(Boolean)
    .filter((file) => !file.startsWith("src/vendor/"))
    .filter((file) => !isExempt(file))
    .filter((file) => SCAN_EXTENSIONS.has(path.extname(file).toLowerCase()))
    .filter((file) => {
      try {
        return statSync(path.join(root, file)).isFile();
      } catch {
        return false;
      }
    });
}

/** Splits text into comments and the same text with comment bodies blanked, keeping offsets. */
function splitComments(text, kind) {
  const pattern =
    kind === "scss"
      ? /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*)/g
      : /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g;
  const comments = [];
  let masked = "";
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const value = match[0];
    if (!value.startsWith("//") && !value.startsWith("/*")) continue;
    const start = match.index;
    comments.push({ text: value, start });
    masked += text.slice(last, start);
    masked += value.replace(/[^\n]/g, " ");
    last = start + value.length;
  }
  masked += text.slice(last);
  return { masked, comments };
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function excerpt(text, index) {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  let lineEnd = text.indexOf("\n", index);
  if (lineEnd === -1) lineEnd = text.length;
  const line = text.slice(lineStart, lineEnd).trim();
  return line.length > 140 ? `${line.slice(0, 137)}...` : line;
}

function collect(text, haystack, regex, matches) {
  regex.lastIndex = 0;
  for (const match of haystack.matchAll(regex)) {
    const index = match.index;
    matches.push({ index, line: lineOf(text, index), excerpt: excerpt(text, index) });
  }
}

function scanColourScss(text) {
  const { masked } = splitComments(text, "scss");
  const matches = [];
  collect(text, masked, HEX_PATTERN, matches);
  collect(text, masked, COLOUR_FUNCTION_PATTERN, matches);
  matches.sort((a, b) => a.index - b.index);
  return matches;
}

function scanColourCode(text) {
  const matches = [];
  collect(text, text, HEX_PATTERN, matches);
  return matches;
}

function scanScroll(text) {
  const { masked } = splitComments(text, "scss");
  const matches = [];
  SCROLL_PATTERN.lastIndex = 0;
  for (const match of masked.matchAll(SCROLL_PATTERN)) {
    if (!SCROLL_VALUE_PATTERN.test(match[1])) continue;
    const index = match.index;
    matches.push({ index, line: lineOf(text, index), excerpt: excerpt(text, index) });
  }
  return matches;
}

function scanFormat(text) {
  const matches = [];
  collect(text, text, FORMAT_PATTERN, matches);
  return matches;
}

function scanTable(text) {
  const matches = [];
  collect(text, text, TABLE_PATTERN, matches);
  return matches;
}

function scanHidden(text) {
  const { masked } = splitComments(text, "scss");
  const matches = [];
  collect(text, masked, HIDDEN_PATTERN, matches);
  return matches;
}

function scanPrivate(text, kind) {
  const { comments } = splitComments(text, kind);
  const matches = [];
  for (const comment of comments) {
    PRIVATE_PATTERN.lastIndex = 0;
    for (const match of comment.text.matchAll(PRIVATE_PATTERN)) {
      const index = comment.start + match.index;
      matches.push({ index, line: lineOf(text, index), excerpt: excerpt(text, index) });
    }
  }
  matches.sort((a, b) => a.index - b.index);
  return matches;
}

function scanFile(file, text) {
  const ext = path.extname(file).toLowerCase();
  const results = {};
  if (ext === ".scss") {
    results.colour = scanColourScss(text);
    results.scroll = scanScroll(text);
    results.hidden = scanHidden(text);
    results.private = scanPrivate(text, "scss");
  } else if (ext === ".css") {
    results.private = scanPrivate(text, "scss");
  } else if (CODE_EXTENSIONS.has(ext)) {
    if (ext === ".ts" || ext === ".tsx") results.colour = scanColourCode(text);
    results.format = scanFormat(text);
    if (ext === ".tsx") results.table = scanTable(text);
    results.private = scanPrivate(text, "js");
  }
  return results;
}

/** Returns file -> rule -> count for every nonzero count, and the matches behind each count. */
export function collectCurrent(root) {
  const counts = {};
  const matchesByKey = new Map();
  for (const file of listFiles(root)) {
    let text;
    try {
      text = readFileSync(path.join(root, file), "utf8");
    } catch {
      continue;
    }
    const results = scanFile(file, text);
    const entry = {};
    for (const [rule, matches] of Object.entries(results)) {
      if (matches.length) {
        entry[rule] = matches.length;
        matchesByKey.set(`${file}\u0000${rule}`, matches);
      }
    }
    if (Object.keys(entry).length) counts[file] = entry;
  }
  return { counts, matchesByKey };
}

function readBaseline(baselinePath) {
  if (!existsSync(baselinePath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(baselinePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    throw new Error(`Could not read ${baselinePath}: ${error.message}`);
  }
}

function sortedBaseline(table) {
  const sorted = {};
  for (const file of Object.keys(table).sort()) {
    const entry = table[file] ?? {};
    const sortedEntry = {};
    for (const rule of Object.keys(entry).sort()) {
      if (entry[rule] > 0) sortedEntry[rule] = entry[rule];
    }
    if (Object.keys(sortedEntry).length) sorted[file] = sortedEntry;
  }
  return sorted;
}

function compare(baseline, counts) {
  const over = [];
  const under = [];
  const files = [...new Set([...Object.keys(baseline), ...Object.keys(counts)])].sort();
  for (const file of files) {
    for (const rule of RULE_NAMES) {
      const base = baseline[file]?.[rule] ?? 0;
      const current = counts[file]?.[rule] ?? 0;
      if (current > base) over.push({ file, rule, base, current });
      else if (current < base) under.push({ file, rule, base, current });
    }
  }
  return { over, under };
}

function loweredBaseline(baseline, counts) {
  const lowered = [];
  const next = {};
  for (const file of Object.keys(baseline).sort()) {
    const entry = baseline[file] ?? {};
    const nextEntry = {};
    for (const rule of Object.keys(entry).sort()) {
      const base = entry[rule];
      const current = counts[file]?.[rule] ?? 0;
      const value = Math.min(base, current);
      if (value > 0) nextEntry[rule] = value;
      if (value !== base) lowered.push({ file, rule, base, current: value });
    }
    if (Object.keys(nextEntry).length) next[file] = nextEntry;
  }
  return { next: sortedBaseline(next), lowered };
}

function reportOver(over, matchesByKey) {
  for (const item of over) {
    console.error(
      `\n${item.file}: ${item.rule} has ${item.current}, baseline allows ${item.base}. ${USE_INSTEAD[item.rule]}`,
    );
    const matches = matchesByKey.get(`${item.file}\u0000${item.rule}`) ?? [];
    for (const match of matches) {
      console.error(`  ${item.file}:${match.line} [${item.rule}] ${match.excerpt}`);
    }
  }
  if (over.length) {
    console.error(`\n${over.length} file/rule pair(s) over baseline. Fix the new breaks above.`);
  }
}

function main() {
  const root = process.cwd();
  const baselinePath = path.join(root, "tools/conventions-baseline.json");
  const update = process.argv.slice(2).includes("--update");

  const { counts, matchesByKey } = collectCurrent(root);
  const totals = Object.fromEntries(RULE_NAMES.map((rule) => [rule, 0]));
  for (const entry of Object.values(counts)) {
    for (const rule of RULE_NAMES) totals[rule] += entry[rule] ?? 0;
  }
  console.log(`Per-rule totals: ${RULE_NAMES.map((rule) => `${rule} ${totals[rule]}`).join(", ")}`);

  const baseline = readBaseline(baselinePath);

  if (update) {
    const { next, lowered } = loweredBaseline(baseline, counts);
    writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`);
    for (const item of lowered) {
      console.log(`Lowered ${item.file} [${item.rule}]: ${item.base} -> ${item.current}`);
    }
    const after = compare(next, counts);
    reportOver(after.over, matchesByKey);
    process.exit(after.over.length ? 1 : 0);
  }

  const { over, under } = compare(baseline, counts);
  for (const item of under) {
    console.log(
      `Baseline can be lowered with --update: ${item.file} [${item.rule}] ${item.base} -> ${item.current}`,
    );
  }
  if (under.length) {
    console.log("Run npm run check:conventions -- --update to lower tools/conventions-baseline.json.");
  }
  reportOver(over, matchesByKey);
  process.exit(over.length ? 1 : 0);
}

const entryPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entryPath) {
  main();
}
