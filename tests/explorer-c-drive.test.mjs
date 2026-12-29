import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/features/ComputerWindow/cDrive.ts";
      export { bookmarkablePages, favoritesRoot } from "./src/features/ExperiencesWindow/favorites.ts";
      export { pageUrl, projectUrl } from "./src/features/ExperiencesWindow/pages.ts";
      export { projects } from "./src/config/projects.ts";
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
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  cDriveRoot,
  cDriveChildren,
  cDriveEntryPath,
  cDriveEntryVisible,
  findCDriveEntry,
  bookmarkablePages,
  favoritesRoot,
  pageUrl,
  projectUrl,
  projects,
} = await import(moduleUrl);

function walk(entries, parentPath = "/") {
  const result = [];
  for (const entry of entries) {
    const entryPath = parentPath === "/" ? `/${entry.name}` : `${parentPath}/${entry.name}`;
    result.push({ entry, path: entryPath });
    if (entry.kind === "folder") result.push(...walk(entry.children, entryPath));
  }
  return result;
}

function favoritesLayout(entries) {
  return entries.map((entry) =>
    entry.kind === "folder"
      ? { folder: entry.name, children: favoritesLayout(entry.children) }
      : { file: `${entry.label}.url`, open: { type: "url", url: pageUrl(entry.page) } },
  );
}

function layout(entries) {
  return entries.map((entry) =>
    entry.kind === "folder"
      ? {
          folder: entry.name,
          ...(entry.icon && { icon: entry.icon }),
          children: layout(entry.children),
        }
      : { file: entry.name, open: entry.open },
  );
}

test("C: root, folders, files and open kinds match the hand-made list", () => {
  assert.deepEqual(Object.keys(cDriveRoot).sort(), ["children", "kind", "name"]);
  assert.equal(cDriveRoot.kind, "folder");
  assert.equal(cDriveRoot.name, "C:");
  assert.equal(cDriveChildren, cDriveRoot.children);

  const expected = [
    { file: "ATOM.BAT", open: { type: "batch" } },
    { file: "RAIN.BAT", open: { type: "rain" } },
    {
      folder: "My Documents",
      children: [
        {
          file: "todo.txt",
          open: { type: "text" },
        },
        {
          folder: "Projects",
          children: projects.map((project) => ({
            file: `${project.name}.url`,
            open: { type: "url", url: projectUrl(project.id) },
          })),
        },
        {
          folder: "Pictures",
          children: [
            { file: "portrait.png", open: { type: "image" } },
            { file: "blinking.webp", open: { type: "image" } },
            {
              folder: "Logo",
              icon: "pictures",
              children: [
                "01-block-map",
                "02-ball",
                "03-ball-blue",
                "04-spin",
                "05-name-orbit",
                "06-signature",
                "07-ah",
                "08-depth",
                "09-spin-dots",
                "10-a-tom",
                "11-alive",
                "12-wire",
                "13-gyro",
                "14-kit",
                "15-final",
              ].map((name) => ({ file: `${name}.png`, open: { type: "image" } })),
            },
            {
              folder: "QR codes",
              icon: "pictures",
              children: [
                { file: "visitor.png", open: { type: "image" } },
                { file: "guestbook.png", open: { type: "image" } },
                {
                  folder: "Prototypes",
                  icon: "pictures",
                  children: [
                    "visitor",
                    "guestbook",
                    "pencil",
                    "download",
                    "downloading",
                    "dialog",
                    "loading",
                  ].map((name) => ({ file: `${name}.png`, open: { type: "image" } })),
                },
              ],
            },
            {
              folder: "Old websites",
              icon: "pictures",
              children: [
                ...["2021-11-14", "2022-09-17", "2023-11-24", "2024-01-07", "2025-02-07", "2026-06-06"].map(
                  (name) => ({ file: `${name}.png`, open: { type: "image" } }),
                ),
                {
                  file: "readme.txt",
                  open: { type: "text", textKey: "computer.oldWebsitesReadme" },
                },
              ],
            },
          ],
        },
        {
          folder: "Music",
          children: [{ file: "winamp.mp3", open: { type: "audio" } }],
        },
        {
          folder: "Videos",
          children: [{ file: "screensaver.mp4", open: { type: "video" } }],
        },
        {
          folder: "School",
          children: [
            {
              folder: "Homework",
              children: [
                { file: "booby.jpeg", open: { type: "image" } },
                { file: "big boobies.jpeg", open: { type: "image" } },
              ],
            },
          ],
        },
      ],
    },
    {
      folder: "Program Files",
      children: [
        { file: "Winamp", open: { type: "program", window: "winamp" } },
        { file: "Terminal", open: { type: "program", window: "terminal" } },
        { file: "Internet Explorer", open: { type: "program", window: "experiences" } },
        { file: "Vigenere Cipher", open: { type: "program", window: "vigenereCipher" } },
      ],
    },
    {
      folder: "Windows",
      children: [
        {
          file: "spider.gif",
          open: { type: "image", fullscreen: true, lunge: true },
        },
        {
          folder: "Favorites",
          icon: "favorites",
          children: favoritesLayout([...favoritesRoot.children, ...bookmarkablePages]),
        },
        {
          folder: "Media",
          children: ["click", "error", "login", "logoff", "typing"].map((name) => ({
            file: `${name}.mp3`,
            open: { type: "audio" },
          })),
        },
        { file: "clippy.log", open: { type: "log" } },
      ],
    },
  ];

  assert.deepEqual(layout(cDriveChildren), expected);
  const favorites = layout(cDriveChildren)[4].children[1];
  assert.equal(favorites.icon, "favorites");
  assert.deepEqual(
    favorites.children.slice(0, 4).map((child) => child.folder ?? child.file),
    ["Links", "Experiences", "Quizzes", "Blog.url"],
  );
  assert.deepEqual(
    favorites.children[0].children.map((child) => child.file),
    projects.map((project) => `${project.name}.url`),
  );
  const pictures = layout(cDriveChildren)[2].children[2];
  assert.equal(pictures.folder, "Pictures");
  assert.deepEqual(
    pictures.children.map((child) => [child.folder ?? child.file, child.icon]),
    [
      ["portrait.png", undefined],
      ["blinking.webp", undefined],
      ["Logo", "pictures"],
      ["QR codes", "pictures"],
      ["Old websites", "pictures"],
    ],
  );
});

test("C: files with a publicPath exist under public/ and virtual files have none", () => {
  for (const { entry, path: entryPath } of walk(cDriveChildren)) {
    if (entry.kind !== "file") continue;
    if (["image", "video", "audio"].includes(entry.open.type)) {
      assert.ok(entry.publicPath, `${entryPath} needs a publicPath`);
      assert.ok(
        fs.existsSync(path.join(root, "public", entry.publicPath)),
        `${entry.publicPath} missing for ${entryPath}`,
      );
      continue;
    }
    if (entry.open.type === "text" && entry.open.textKey) {
      assert.equal(entry.publicPath, undefined, `${entryPath} is virtual`);
      continue;
    }
    if (entry.open.type === "text") {
      assert.ok(entry.publicPath, `${entryPath} needs a publicPath`);
      assert.ok(
        fs.existsSync(path.join(root, "public", entry.publicPath)),
        `${entry.publicPath} missing for ${entryPath}`,
      );
      continue;
    }
    assert.ok(["url", "program", "batch", "log", "rain"].includes(entry.open.type), entryPath);
    assert.equal(entry.publicPath, undefined, `${entryPath} is virtual`);
  }
  const readme = findCDriveEntry("/My Documents/Pictures/Old websites/readme.txt");
  assert.equal(readme?.node.kind, "file");
  assert.equal(readme?.node.publicPath, undefined);
  assert.deepEqual(readme?.node.open, { type: "text", textKey: "computer.oldWebsitesReadme" });
});

test("C: sibling names are unique in every folder", () => {
  const folders = [cDriveRoot, ...walk(cDriveChildren).map(({ entry }) => entry)].filter(
    (entry) => entry.kind === "folder",
  );
  for (const folder of folders) {
    const names = folder.children.map((child) => child.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, `${folder.name} has duplicate names`);
  }
});

test("C: backing-style paths are canonical per entry", () => {
  const paths = walk(cDriveChildren).map(({ entry, path: entryPath }) => {
    assert.equal(cDriveEntryPath(entry), entryPath);
    return entryPath;
  });
  assert.ok(paths.includes("/My Documents/todo.txt"));
  assert.ok(paths.includes("/My Documents/Projects/Zinn.url"));
  assert.ok(paths.includes("/Program Files/Vigenere Cipher"));
  assert.ok(paths.includes("/Windows/spider.gif"));
  assert.ok(paths.includes("/Windows/Favorites/Blog.url"));
  assert.ok(paths.includes("/Windows/Favorites/Links/Zinn.url"));
  assert.ok(paths.includes("/Windows/Media/typing.mp3"));
  assert.ok(paths.includes("/My Documents/School/Homework/booby.jpeg"));
  assert.ok(paths.includes("/My Documents/School/Homework/big boobies.jpeg"));
});

test("C: School/Homework holds the two homework photos as image files", () => {
  const homework = findCDriveEntry("/My Documents/School/Homework");
  assert.equal(homework?.path, "/My Documents/School/Homework");
  assert.equal(homework?.node.kind, "folder");
  assert.equal(homework?.node.name, "Homework");
  const children = homework.node.children;
  assert.deepEqual(
    children.map((child) => [child.name, child.kind, child.publicPath, child.open]),
    [
      ["booby.jpeg", "file", "/pictures/homework/booby.jpeg", { type: "image" }],
      ["big boobies.jpeg", "file", "/pictures/homework/big-boobies.jpeg", { type: "image" }],
    ],
  );
  assert.equal(children.length, 2);

  const booby = findCDriveEntry("/My Documents/School/Homework/booby.jpeg");
  assert.equal(booby?.path, "/My Documents/School/Homework/booby.jpeg");
  assert.equal(booby?.node.kind, "file");
  assert.equal(booby?.node.publicPath, "/pictures/homework/booby.jpeg");
  assert.deepEqual(booby?.node.open, { type: "image" });

  const big = findCDriveEntry("/my documents/school/HOMEWORK/BIG BOOBIES.JPEG");
  assert.equal(big?.path, "/My Documents/School/Homework/big boobies.jpeg");
  assert.equal(big?.node.kind, "file");
  assert.equal(big?.node.publicPath, "/pictures/homework/big-boobies.jpeg");
  assert.deepEqual(big?.node.open, { type: "image" });

  assert.equal(
    findCDriveEntry("/my documents/school/homework/BOOBY.JPEG")?.path,
    "/My Documents/School/Homework/booby.jpeg",
  );
  assert.equal(
    findCDriveEntry("/My Documents/School/Homework/Big Boobies.jpeg")?.path,
    "/My Documents/School/Homework/big boobies.jpeg",
  );
});

test("C: lookup is case-insensitive, canonical and undefined when missing", () => {
  assert.deepEqual(findCDriveEntry("/"), { node: cDriveRoot, path: "/" });
  const media = findCDriveEntry("/windows/media");
  assert.equal(media.node.name, "Media");
  assert.equal(media.path, "/Windows/Media");
  assert.equal(findCDriveEntry("/WINDOWS/MEDIA/")?.path, "/Windows/Media");
  const todo = findCDriveEntry("/my documents/TODO.TXT");
  assert.equal(todo.node.kind, "file");
  assert.equal(todo.node.open.type, "text");
  assert.equal(todo.path, "/My Documents/todo.txt");
  const zinn = findCDriveEntry("/my documents/projects/ZINN.URL");
  assert.equal(zinn?.node.kind, "file");
  assert.equal(zinn?.node.open.type, "url");
  assert.equal(zinn?.path, "/My Documents/Projects/Zinn.url");
  assert.equal(findCDriveEntry("/Windows/Favorites/blog.url")?.node.name, "Blog.url");
  const zinnFavorite = findCDriveEntry("/windows/favorites/links/ZINN.URL");
  assert.equal(zinnFavorite?.node.kind, "file");
  assert.equal(zinnFavorite?.node.open.type, "url");
  assert.equal(zinnFavorite?.path, "/Windows/Favorites/Links/Zinn.url");

  for (const missing of [
    "/Windows/Nope",
    "/Program Files/Winamp.exe",
    "/Windows/Favorites/NoSuch.url",
    "/Windows/Favorites/Links/NoSuch.url",
    "/Windows/Favorites/Links/Zinn.url/extra",
    "Windows/Media",
    "",
    "/..",
    "/Windows\0",
  ]) {
    assert.equal(findCDriveEntry(missing), undefined, missing);
  }
});

function withLocalStorage(value, run) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value,
    configurable: true,
    writable: true,
  });
  try {
    return run();
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete globalThis.localStorage;
  }
}

test("C: clippy.log is present only while Clippy has notes", () => {
  const windows = cDriveChildren.find((entry) => entry.kind === "folder" && entry.name === "Windows");
  const log = windows.children.find((entry) => entry.name === "clippy.log");
  assert.ok(log && log.kind === "file");
  assert.deepEqual(log.open, { type: "log" });
  assert.equal(cDriveEntryPath(log), "/Windows/clippy.log");

  for (const raw of [
    null,
    "",
    "not json",
    "[]",
    "{}",
    JSON.stringify({ version: 4 }),
    JSON.stringify({ version: 4, notes: [] }),
    JSON.stringify({ version: 4, notes: [["bad", "visit.firstTime", {}]] }),
  ]) {
    const storage = raw === null ? undefined : { getItem: () => raw };
    withLocalStorage(storage, () => {
      assert.equal(cDriveEntryVisible(log), false, String(raw));
      assert.equal(cDriveEntryVisible(windows), true, String(raw));
      assert.equal(findCDriveEntry("/Windows/clippy.log"), undefined, String(raw));
      assert.equal(findCDriveEntry("/windows/CLIPPY.LOG"), undefined, String(raw));
      assert.equal(cDriveEntryPath(log), "/Windows/clippy.log", String(raw));
    });
  }

  const raw = JSON.stringify({ version: 4, notes: [[123, "visit.firstTime", {}]] });
  withLocalStorage({ getItem: (key) => (key === "portfolio-clippy" ? raw : null) }, () => {
    assert.equal(cDriveEntryVisible(log), true);
    assert.equal(cDriveEntryVisible(windows), true);
    const found = findCDriveEntry("/Windows/clippy.log");
    assert.equal(found?.node, log);
    assert.equal(found?.path, "/Windows/clippy.log");
    assert.deepEqual(found?.node.open, { type: "log" });
    assert.equal(findCDriveEntry("/windows/clippy.log")?.path, "/Windows/clippy.log");
    assert.equal(cDriveEntryPath(log), "/Windows/clippy.log");
  });
});
