import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { beforeEach, test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { createStore, getDefaultStore } from "jotai";
      export * from "./src/stores/bookmarks.atom.ts";
      export { bookmarksStorageKey } from "./src/config/storage.ts";
      export { homePage, blogPage, pageUrl, projectPage } from "./src/features/ExperiencesWindow/pages.ts";
      export { bookmarkablePages, favoritesPages, isBookmarkable } from "./src/features/ExperiencesWindow/favorites.ts";
      export { cDriveEntryVisible, findCDriveEntry } from "./src/features/ComputerWindow/cDrive.ts";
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

const saved = new Map();
let blocked = false;
const guard = () => {
  if (blocked) throw new Error("blocked");
};
globalThis.window = new EventTarget();
globalThis.localStorage = {
  getItem: (key) => (guard(), saved.get(key) ?? null),
  setItem: (key, value) => (guard(), saved.set(key, value)),
  removeItem: (key) => (guard(), saved.delete(key)),
};

const {
  createStore,
  getDefaultStore,
  bookmarksAtom,
  addBookmarkAtom,
  removeBookmarkAtom,
  bookmarksStorageKey,
  homePage,
  blogPage,
  pageUrl,
  projectPage,
  bookmarkablePages,
  favoritesPages,
  isBookmarkable,
  cDriveEntryVisible,
  findCDriveEntry,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
);

const savedUrls = () => JSON.parse(saved.get(bookmarksStorageKey));
const save = (value) => saved.set(bookmarksStorageKey, JSON.stringify(value));
const zinn = projectPage("zinn");

/** A tab with an open browser window. */
function openTab() {
  const store = createStore();
  const close = store.sub(bookmarksAtom, () => {});
  return {
    close,
    pages: () => store.get(bookmarksAtom),
    add: (page) => store.set(addBookmarkAtom, page),
    remove: (page) => store.set(removeBookmarkAtom, page),
    reopen: () => store.sub(bookmarksAtom, () => {}),
  };
}

/** What a browser tells the other tabs after a write. */
function tellOtherTabs(key = bookmarksStorageKey) {
  const event = new Event("storage");
  window.dispatchEvent(Object.assign(event, { key, newValue: saved.get(key) ?? null }));
}

beforeEach(() => {
  saved.clear();
  blocked = false;
});

test("every page can be bookmarked, is found again after a reload and can be removed", () => {
  const pages = bookmarkablePages.map((entry) => entry.page);
  const tab = openTab();
  pages.forEach(tab.add);
  pages.forEach(tab.add);
  assert.deepEqual(savedUrls(), pages.map(pageUrl));
  tab.close();

  const reloaded = openTab();
  assert.deepEqual(reloaded.pages(), pages);
  pages.forEach(reloaded.remove);
  assert.deepEqual(savedUrls(), []);
  reloaded.close();
});

test("a bookmark saved in another tab is kept", () => {
  const tab = openTab();
  save([pageUrl(homePage)]);
  tellOtherTabs();
  assert.deepEqual(tab.pages(), [homePage]);

  tab.add(zinn);
  assert.deepEqual(savedUrls(), [homePage, zinn].map(pageUrl));

  saved.clear();
  tellOtherTabs(null);
  assert.deepEqual(tab.pages(), []);
  tab.close();
});

test("a reopened browser window knows what another tab saved while it was closed", () => {
  const tab = openTab();
  tab.close();
  save([pageUrl(blogPage)]);
  const close = tab.reopen();
  tab.add(zinn);
  assert.deepEqual(savedUrls(), [blogPage, zinn].map(pageUrl));
  close();
});

test("damaged saved data is skipped", () => {
  save([pageUrl(zinn), "https://example.com/", 42, null, pageUrl(zinn), "javascript:alert(1)"]);
  const tab = openTab();
  assert.deepEqual(tab.pages(), [zinn]);
  tab.close();

  for (const value of ["{", '"text"', "null"]) {
    saved.set(bookmarksStorageKey, value);
    const damaged = openTab();
    assert.deepEqual(damaged.pages(), [], value);
    damaged.close();
  }
});

test("bookmarks work while localStorage is blocked", () => {
  blocked = true;
  const tab = openTab();
  tab.add(homePage);
  assert.deepEqual(tab.pages(), [homePage]);
  tab.close();
});

test("only pages that sit directly in Favorites can't be added again", () => {
  assert.deepEqual(
    [homePage, ...favoritesPages.map((entry) => entry.page)].filter(
      (page) => !isBookmarkable(page),
    ),
    [blogPage],
  );
});

test("a bookmark is a shortcut in C:\\Windows\\Favorites for as long as it exists", () => {
  const store = getDefaultStore();
  const names = () =>
    findCDriveEntry("/Windows/Favorites")
      .node.children.filter(cDriveEntryVisible)
      .map((entry) => entry.name);
  const usual = ["Links", "Experiences", "Quizzes", "Blog.url"];
  assert.deepEqual(names(), usual);
  assert.equal(findCDriveEntry("/Windows/Favorites/Home Page.url"), undefined);

  store.set(addBookmarkAtom, homePage);
  store.set(addBookmarkAtom, zinn);
  assert.deepEqual(names(), [...usual, "Home Page.url", "Zinn.url"]);
  assert.deepEqual(findCDriveEntry("/Windows/Favorites/Home Page.url").node.open, {
    type: "url",
    url: pageUrl(homePage),
  });

  store.set(removeBookmarkAtom, homePage);
  store.set(removeBookmarkAtom, zinn);
  assert.deepEqual(names(), usual);
});
