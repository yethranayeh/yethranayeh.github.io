import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "src/utils/explorerPaths.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  MY_COMPUTER,
  explorerDrives,
  parseExplorerPath,
  formatExplorerPath,
  placeFromBackingPath,
  parentPlace,
} = await import(url);

const computer = { kind: "computer" };
const drive = (letter, backing) => ({ kind: "drive", drive: letter, path: backing });

test("drive table lists A, C and D, and C: parses while unknown drives stay invalid", () => {
  assert.deepEqual(Object.keys(explorerDrives), ["A", "C", "D"]);
  assert.equal(explorerDrives.A.root, "/home/guest");
  assert.equal(explorerDrives.C.root, "/");
  assert.equal(explorerDrives.D.root, "/");
  assert.deepEqual(parseExplorerPath("C:"), drive("C", "/"));
  assert.deepEqual(parseExplorerPath("c:/Windows"), drive("C", "/Windows"));
  assert.equal(parseExplorerPath("Z:\\"), undefined);
  assert.equal(parseExplorerPath("B:"), undefined);
});

test("My Computer names and empty input parse to computer, format back, and have no parent", () => {
  for (const input of ["My Computer", "my computer", "  My Computer  ", "MY COMPUTER", "", "   "]) {
    assert.deepEqual(parseExplorerPath(input), computer, input);
  }
  assert.equal(formatExplorerPath(computer), "My Computer");
  assert.equal(formatExplorerPath(computer), MY_COMPUTER);
  assert.equal(parentPlace(computer), undefined);
});

test("Control Panel parses in any case, formats back, and sits beside the drives under My Computer", () => {
  const controlPanel = { kind: "controlPanel" };
  for (const input of ["Control Panel", "control panel", "  CONTROL PANEL  "]) {
    assert.deepEqual(parseExplorerPath(input), controlPanel, input);
  }
  assert.equal(formatExplorerPath(controlPanel), "Control Panel");
  assert.deepEqual(parentPlace(controlPanel), computer);
  assert.equal(parseExplorerPath("Control Panel\\Keyboard"), undefined);
  assert.deepEqual(placeFromBackingPath("C", "/Control Panel"), drive("C", "/Control Panel"));
});

test("A:, C: and D: map to backing paths and round-trip in both directions", () => {
  const cases = [
    ["A:\\", "A", "/home/guest"],
    ["A:\\notes", "A", "/home/guest/notes"],
    ["C:\\", "C", "/"],
    ["C:\\Windows\\Media", "C", "/Windows/Media"],
    ["C:\\My Documents\\todo.txt", "C", "/My Documents/todo.txt"],
    ["D:\\", "D", "/"],
    ["D:\\features\\Notepad", "D", "/features/Notepad"],
    ["A:\\My Notes\\read me.txt", "A", "/home/guest/My Notes/read me.txt"],
  ];
  for (const [explorer, letter, backing] of cases) {
    const place = drive(letter, backing);
    assert.deepEqual(parseExplorerPath(explorer), place, explorer);
    assert.equal(formatExplorerPath(place), explorer);
    assert.deepEqual(placeFromBackingPath(letter, backing), place);
    assert.deepEqual(parseExplorerPath(formatExplorerPath(parseExplorerPath(explorer))), place);
    assert.deepEqual(
      parseExplorerPath(formatExplorerPath(placeFromBackingPath(letter, backing))),
      place,
    );
  }
});

test("drive letters, separators, trailing slashes and spaces normalize", () => {
  assert.deepEqual(parseExplorerPath("a:\\notes"), drive("A", "/home/guest/notes"));
  assert.deepEqual(parseExplorerPath("d:/features/Notepad"), drive("D", "/features/Notepad"));
  assert.deepEqual(parseExplorerPath("A:\\notes/sub"), drive("A", "/home/guest/notes/sub"));
  assert.deepEqual(parseExplorerPath("A:\\\\notes//sub\\\\"), drive("A", "/home/guest/notes/sub"));
  assert.deepEqual(parseExplorerPath("A:"), drive("A", "/home/guest"));
  assert.deepEqual(parseExplorerPath("A:\\"), drive("A", "/home/guest"));
  assert.deepEqual(parseExplorerPath("A:/"), drive("A", "/home/guest"));
  assert.deepEqual(
    parseExplorerPath("a:\\My Notes\\read me.txt"),
    drive("A", "/home/guest/My Notes/read me.txt"),
  );
});

test("dot segments resolve and .. above the drive root is rejected", () => {
  assert.deepEqual(parseExplorerPath("A:\\.\\notes"), drive("A", "/home/guest/notes"));
  assert.deepEqual(parseExplorerPath("A:\\notes\\..\\other"), drive("A", "/home/guest/other"));
  assert.deepEqual(parseExplorerPath("D:\\features\\Notepad\\.."), drive("D", "/features"));
  assert.equal(parseExplorerPath("A:\\.."), undefined);
  assert.equal(parseExplorerPath("A:\\notes\\..\\.."), undefined);
  assert.equal(parseExplorerPath("D:\\..\\x"), undefined);
  assert.equal(parseExplorerPath("C:\\.."), undefined);
  assert.deepEqual(parseExplorerPath("C:\\Windows\\.\\Media"), drive("C", "/Windows/Media"));
});

test("malformed and unknown Explorer paths are rejected", () => {
  const bad = [
    "A:notes",
    "notes",
    "\\notes",
    "/home/guest/notes",
    "/",
    "\\\\server\\share",
    "My Computer\\A:",
    "A:\\bad:name",
    "1:\\",
  ];
  for (const input of bad) {
    assert.equal(parseExplorerPath(input), undefined, input);
  }
});

test("placeFromBackingPath enforces drive roots, nesting and containment", () => {
  assert.deepEqual(placeFromBackingPath("A", "/home/guest"), drive("A", "/home/guest"));
  assert.deepEqual(
    placeFromBackingPath("A", "/home/guest/notes/"),
    drive("A", "/home/guest/notes"),
  );
  assert.deepEqual(
    placeFromBackingPath("A", "/home/guest//notes/./sub"),
    drive("A", "/home/guest/notes/sub"),
  );
  assert.deepEqual(
    placeFromBackingPath("A", "/home/guest/notes/../other"),
    drive("A", "/home/guest/other"),
  );
  assert.deepEqual(placeFromBackingPath("D", "/"), drive("D", "/"));
  assert.deepEqual(placeFromBackingPath("D", "/features/Notepad"), drive("D", "/features/Notepad"));
  assert.equal(placeFromBackingPath("A", "A"), undefined);
  assert.equal(placeFromBackingPath("A", "/etc/passwd"), undefined);
  assert.equal(placeFromBackingPath("A", "/home"), undefined);
  assert.equal(placeFromBackingPath("A", "/home/guests"), undefined);
  assert.equal(placeFromBackingPath("A", "/home/guest/../x"), undefined);
  assert.equal(placeFromBackingPath("A", "/home/guest\0"), undefined);
  assert.deepEqual(placeFromBackingPath("C", "/"), drive("C", "/"));
  assert.deepEqual(placeFromBackingPath("C", "/Windows"), drive("C", "/Windows"));
  assert.equal(placeFromBackingPath("C", "Windows"), undefined);
  assert.equal(placeFromBackingPath("D", "features/Notepad"), undefined);
  assert.equal(placeFromBackingPath("D", "/../x"), undefined);
});

test("formatExplorerPath emits canonical strings and rejects invalid places with RangeError", () => {
  assert.equal(formatExplorerPath(drive("A", "/home/guest/notes/")), "A:\\notes");
  assert.equal(
    formatExplorerPath(drive("A", "/home/guest//My Notes/read me.txt")),
    "A:\\My Notes\\read me.txt",
  );
  assert.equal(formatExplorerPath(drive("D", "/features/Notepad/")), "D:\\features\\Notepad");
  assert.equal(formatExplorerPath(drive("D", "/")), "D:\\");
  assert.equal(formatExplorerPath(drive("C", "/")), "C:\\");
  assert.equal(formatExplorerPath(drive("C", "/Windows/Media/")), "C:\\Windows\\Media");
  assert.throws(() => formatExplorerPath(drive("A", "/etc")), RangeError);
  assert.throws(() => formatExplorerPath(drive("A", "/home/guests")), RangeError);
  assert.throws(() => formatExplorerPath(drive("A", "home/guest")), RangeError);
  assert.throws(() => formatExplorerPath(drive("A", "/home/guest/../x")), RangeError);
  assert.throws(() => formatExplorerPath(drive("A", "/")), RangeError);
});

test("parentPlace walks up to My Computer and returns undefined for invalid places", () => {
  const parentOf = (explorer) => parentPlace(parseExplorerPath(explorer));
  assert.deepEqual(parentOf("A:\\"), computer);
  assert.equal(formatExplorerPath(parentOf("A:\\notes")), "A:\\");
  assert.equal(formatExplorerPath(parentOf("A:\\notes\\deep")), "A:\\notes");
  assert.deepEqual(parentOf("D:\\"), computer);
  assert.equal(formatExplorerPath(parentOf("D:\\features\\Notepad")), "D:\\features");
  assert.equal(formatExplorerPath(parentOf("D:\\features")), "D:\\");
  assert.deepEqual(parentOf("C:\\"), computer);
  assert.equal(formatExplorerPath(parentOf("C:\\Windows\\Media")), "C:\\Windows");
  assert.equal(parentPlace(drive("A", "/etc")), undefined);
  assert.equal(parentPlace(drive("A", "/home/guest/../x")), undefined);
  assert.equal(parentPlace(drive("A", "home/guest")), undefined);
});
