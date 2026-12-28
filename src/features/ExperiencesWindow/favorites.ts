import { projects } from "../../config/projects";
import { experiences } from "./experiences";
import { blogPage, homePage, iqTesterPage, pageKey, projectPage, webSurferTestPage } from "./pages";
import type { Page } from "./pages";

export type FavoritePageEntry = {
  kind: "page";
  label: string;
  page: Page;
  descriptionKey?: string;
};

export type FavoriteFolderEntry = {
  kind: "folder";
  name: string;
  children: FavoriteEntry[];
};

export type FavoriteEntry = FavoritePageEntry | FavoriteFolderEntry;

/** Name of the Favorites folder whose contents are the browser's Links bar. */
export const linksFolderName = "Links";

const linksFolder: FavoriteFolderEntry = {
  kind: "folder",
  name: linksFolderName,
  children: projects.map(
    (project): FavoritePageEntry => ({
      kind: "page",
      label: project.name,
      page: projectPage(project.id),
    }),
  ),
};

/** The single Favorites tree that backs the browser menus, C:\Windows\Favorites and the tools. */
export const favoritesRoot: FavoriteFolderEntry = {
  kind: "folder",
  name: "Favorites",
  children: [
    linksFolder,
    {
      kind: "folder",
      name: "Experiences",
      children: experiences.map(
        (item): FavoritePageEntry => ({
          kind: "page",
          label: item.title,
          page: { kind: "experience", slug: item.slug },
          descriptionKey: `explorer.blurbs.${item.slug}`,
        }),
      ),
    },
    {
      kind: "folder",
      name: "Quizzes",
      children: [
        {
          kind: "page",
          label: "IQ Tester",
          page: iqTesterPage,
          descriptionKey: "explorer.iqTester.welcomeCopy",
        },
        {
          kind: "page",
          label: "Web Surfer Test",
          page: webSurferTestPage,
          descriptionKey: "explorer.webSurferTest.welcomeCopy",
        },
      ],
    },
    {
      kind: "page",
      label: "Blog",
      page: blogPage,
      descriptionKey: "explorer.blogDescription",
    },
  ],
};

/** The child folder of `root` named "Links", or a thrown error when it is missing. */
export function linksFolderOf(root: FavoriteFolderEntry): FavoriteFolderEntry {
  const folder = root.children.find(
    (child): child is FavoriteFolderEntry =>
      child.kind === "folder" && child.name === linksFolderName,
  );
  if (!folder) {
    throw new Error(`Favorites root has no "${linksFolderName}" folder`);
  }
  return folder;
}

/** Every page entry in depth-first order. */
export function favoritesFlatPages(entries: readonly FavoriteEntry[]): FavoritePageEntry[] {
  return entries.flatMap((entry) =>
    entry.kind === "page" ? [entry] : favoritesFlatPages(entry.children),
  );
}

/** Every page in Favorites, in the order the browser menu lists them. */
export const favoritesPages: FavoritePageEntry[] = favoritesFlatPages(favoritesRoot.children);

/** Pages a visitor can add to Favorites: all but those that already sit directly in it, like the blog. */
export const bookmarkablePages: FavoritePageEntry[] = [
  { kind: "page", label: "Home Page", page: homePage },
  ...favoritesPages.filter((entry) => !favoritesRoot.children.includes(entry)),
];

export const isBookmarkable = (page: Page) =>
  bookmarkablePages.some((entry) => pageKey(entry.page) === pageKey(page));

/** One Links bar item: a page link, or a folder whose pages fill a dropdown. */
export type LinksBarEntry =
  | FavoritePageEntry
  | { kind: "folder"; label: string; items: FavoritePageEntry[] };

/** The Links bar model for a Links folder: page children as links, folders as dropdowns. */
export function linksBarEntries(linksFolder: FavoriteFolderEntry): LinksBarEntry[] {
  return linksFolder.children.map((child): LinksBarEntry =>
    child.kind === "page"
      ? child
      : { kind: "folder", label: child.name, items: favoritesFlatPages(child.children) },
  );
}
