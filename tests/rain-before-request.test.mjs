import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rainDir = path.join(root, "src/features/Rain");
const ALLOWED_RAIN = new Set(
  ["request.ts", "RainHost.tsx", "blockers.ts"].map((name) => path.join(rainDir, name)),
);
const HEAVY_RAIN = ["rain.ts", "sound.ts", "weave.ts", "shelterArt.ts", "rainRun.ts"].map((name) =>
  path.join(rainDir, name),
);
const EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];

const SPECIFIER_PATTERNS = [
  /^[ \t]*import\s+(?:type\s+)?(?:[^;"']|"[^"]*"|'[^']*')*?\bfrom\s*["']([^"']+)["']/gm,
  /^[ \t]*export\s+(?:type\s+)?(?:[^;"']|"[^"]*"|'[^']*')*?\bfrom\s*["']([^"']+)["']/gm,
  /^[ \t]*import\s+["']([^"']+)["']/gm,
];

function staticSpecifiers(source) {
  const found = [];
  for (const pattern of SPECIFIER_PATTERNS) {
    for (const match of source.matchAll(pattern)) found.push(match[1]);
  }
  return found;
}

function resolveImport(fromFile, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(root, "src", specifier.slice(2));
  else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else return null;
  const extension = path.extname(base);
  if (extension === ".scss" || extension === ".css") return null;
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const suffix of EXTENSIONS) {
    if (fs.existsSync(base + suffix)) return base + suffix;
  }
  for (const suffix of EXTENSIONS) {
    const index = path.join(base, "index" + suffix);
    if (fs.existsSync(index)) return index;
  }
  return null;
}

function staticGraph(entry) {
  const visited = new Map();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    visited.set(file, source);
    for (const specifier of staticSpecifiers(source)) {
      const next = resolveImport(file, specifier);
      if (next && !visited.has(next)) queue.push(next);
    }
  }
  return visited;
}

test("the static entry graph does not reach the rain engine, its sound or its art", () => {
  const graph = staticGraph(path.join(root, "src/layout/MainLayout.tsx"));
  assert.ok(graph.has(path.join(root, "src/layout/MainLayout.tsx")));
  assert.ok(graph.has(path.join(rainDir, "RainHost.tsx")), "MainLayout mounts RainHost statically");
  for (const [file, source] of graph) {
    assert.ok(!HEAVY_RAIN.includes(file), `${file} is imported statically`);
    if (file.startsWith(rainDir + path.sep)) {
      assert.ok(ALLOWED_RAIN.has(file), `${file} is statically imported from the entry graph`);
    }
    assert.ok(!source.includes("/audio/rain/"), `${file} mentions the rain audio files`);
  }
});

test("the light window preload set has no rain entry", () => {
  const source = fs.readFileSync(path.join(root, "src/config/windowContent.ts"), "utf8");
  const start = source.indexOf("export const lightWindowContent");
  const end = source.indexOf("preloadLightWindowContent", start);
  assert.ok(start >= 0, "lightWindowContent is defined");
  assert.ok(end > start, "preloadLightWindowContent follows it");
  const literal = source.slice(start, end);
  assert.ok(!/rain/i.test(literal), "lightWindowContent mentions rain");
  assert.ok(!/from\s+["'][^"']*rain/i.test(source), "windowContent imports from the Rain feature");
});

const bundle = await build({
  stdin: {
    contents: `
      export { findCDriveEntry } from "./src/features/ComputerWindow/cDrive.ts";
      export { openCDriveFile } from "./src/features/ComputerWindow/cDriveOpen.ts";
      export { rainRequestAtom } from "./src/features/Rain/request.ts";
      export { getDefaultStore } from "jotai";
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
const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  bundle.outputFiles[0].contents,
).toString("base64")}`;
const { findCDriveEntry, openCDriveFile, rainRequestAtom, getDefaultStore } = await import(
  moduleUrl
);

test("RAIN.BAT asks for rain without opening a window", () => {
  const rainEntry = findCDriveEntry("/RAIN.BAT");
  const atomEntry = findCDriveEntry("/ATOM.BAT");
  assert.ok(rainEntry, "RAIN.BAT is listed on drive C:");
  assert.ok(atomEntry, "ATOM.BAT is listed on drive C:");
  assert.equal(rainEntry.node.kind, "file");
  assert.equal(atomEntry.node.kind, "file");
  assert.deepEqual(rainEntry.node.open, { type: "rain" });
  assert.deepEqual(atomEntry.node.open, { type: "batch" });

  const store = getDefaultStore();
  const before = store.get(rainRequestAtom);
  const opened = [];
  openCDriveFile(rainEntry, (request) => opened.push(request));
  assert.deepEqual(opened, [], "RAIN.BAT opens no window");
  assert.equal(store.get(rainRequestAtom), before + 1);
});

test("the rain prompt texts and Clippy's rain lines exist in all three languages", () => {
  const languages = ["en", "de", "tr"];
  const content = languages.map((lang) =>
    JSON.parse(fs.readFileSync(path.join(root, `src/i18n/${lang}/content.json`), "utf8")),
  );
  const promptKeys = Object.keys(content[0].rainPrompt).sort();
  assert.deepEqual(promptKeys, [
    "checking",
    "clouds",
    "command",
    "rainPolicy",
    "registry",
    "wind",
    "windows",
  ]);
  for (const texts of content) {
    assert.deepEqual(Object.keys(texts.rainPrompt).sort(), promptKeys);
    for (const value of Object.values(texts.rainPrompt)) assert.equal(typeof value, "string");
    assert.ok(texts.rainPrompt.windows.includes("{{count}}"), "the windows line has the count");
  }

  const clippy = languages.map((lang) =>
    JSON.parse(fs.readFileSync(path.join(root, `src/i18n/${lang}/clippy.json`), "utf8")),
  );
  const rainKeys = ["dry", "roof", "soak", "start", "startAgain"];
  for (const texts of clippy) {
    assert.deepEqual(Object.keys(texts.lines.rain).sort(), rainKeys);
    for (const value of Object.values(texts.lines.rain)) {
      assert.equal(typeof value, "string");
      assert.ok(value.length > 0);
    }
  }
});
