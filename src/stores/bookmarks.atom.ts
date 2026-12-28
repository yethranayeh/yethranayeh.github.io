import { atom, getDefaultStore } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";

import { bookmarksStorageKey } from "@/config/storage";
import { pageKey, pageUrl, resolveUrl, type Page } from "@/features/ExperiencesWindow/pages";

import { guardedLocalStorage } from "./guardedLocalStorage";

const bookmarkStorage = {
  ...guardedLocalStorage,
  /** Reports what other tabs save. The key is null when a tab clears everything. */
  subscribe: (key: string, callback: (value: string | null) => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) callback(event.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  },
};

const savedUrlsAtom = atomWithStorage<unknown>(
  bookmarksStorageKey,
  [],
  createJSONStorage<unknown>(() => bookmarkStorage),
  { getOnInit: true },
);

/** The bookmarked pages, in the order they were saved. Addresses the browser can't open are skipped. */
export const bookmarksAtom = atom((get): Page[] => {
  const saved = get(savedUrlsAtom);
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved)].flatMap((url) => {
    const page = typeof url === "string" ? resolveUrl(url) : null;
    return page ? [page] : [];
  });
});

export const addBookmarkAtom = atom(null, (get, set, page: Page) => {
  const url = pageUrl(page);
  const urls = get(bookmarksAtom).map(pageUrl);
  if (!urls.includes(url)) set(savedUrlsAtom, [...urls, url]);
});

export const removeBookmarkAtom = atom(null, (get, set, page: Page) => {
  const urls = get(bookmarksAtom).map(pageUrl);
  set(
    savedUrlsAtom,
    urls.filter((url) => url !== pageUrl(page)),
  );
});

/** Whether a page is bookmarked now, for code outside React. */
export const isBookmarked = (page: Page) =>
  getDefaultStore()
    .get(bookmarksAtom)
    .some((saved) => pageKey(saved) === pageKey(page));
