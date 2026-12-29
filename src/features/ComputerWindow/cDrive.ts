import { hasClippyNotes } from "@/features/Clippy/clippyMemory";
import { projects } from "@/config/projects";
import { bookmarkablePages, favoritesRoot } from "@/features/ExperiencesWindow/favorites";
import type { FavoriteEntry } from "@/features/ExperiencesWindow/favorites";
import { pageUrl, projectUrl } from "@/features/ExperiencesWindow/pages";
import { isBookmarked } from "@/stores/bookmarks.atom";

/** Programs a file on drive C: can open. These are window keys in `src/config/windows.ts`. */
export type CDriveProgramWindow = "winamp" | "terminal" | "experiences" | "vigenereCipher";

/** What opening a file on C: does. */
export type CDriveOpen =
  | { type: "image"; fullscreen?: boolean; lunge?: boolean }
  | { type: "video" }
  | { type: "audio" }
  | { type: "text"; textKey?: string }
  | { type: "url"; url: string }
  | { type: "program"; window: CDriveProgramWindow }
  | { type: "batch" }
  | { type: "log" }
  | { type: "rain" };

export type CDriveFolder = {
  kind: "folder";
  name: string;
  /** Special folder icons understood by Explorer. */
  icon?: "favorites" | "pictures";
  children: CDriveEntry[];
};

export type CDriveFile = {
  kind: "file";
  name: string;
  /** Public URL path of the real file, such as "/misc/todo.txt". Virtual files have none. */
  publicPath?: string;
  open: CDriveOpen;
  /** Whether the file is present now; a file without it is always present. */
  present?: () => boolean;
};

export type CDriveEntry = CDriveFolder | CDriveFile;

/** A file found by path, with its canonical backing-style path such as "/Windows/Media". */
export type CDriveLookupEntry = { readonly node: CDriveEntry; readonly path: string };

function favoriteEntries(entries: readonly FavoriteEntry[]): CDriveEntry[] {
  return entries.map((entry) =>
    entry.kind === "folder"
      ? { kind: "folder", name: entry.name, children: favoriteEntries(entry.children) }
      : {
          kind: "file",
          name: `${entry.label}.url`,
          open: { type: "url", url: pageUrl(entry.page) },
        },
  );
}

/** One shortcut per page a visitor can bookmark, present while it is bookmarked. */
const bookmarkFiles = bookmarkablePages.map(
  ({ label, page }): CDriveFile => ({
    kind: "file",
    name: `${label}.url`,
    open: { type: "url", url: pageUrl(page) },
    present: () => isBookmarked(page),
  }),
);

const children: CDriveEntry[] = [
  { kind: "file", name: "ATOM.BAT", open: { type: "batch" } },
  { kind: "file", name: "RAIN.BAT", open: { type: "rain" } },
  {
    kind: "folder",
    name: "My Documents",
    children: [
      {
        kind: "file",
        name: "todo.txt",
        publicPath: "/misc/todo.txt",
        open: { type: "text" },
      },
      {
        kind: "folder",
        name: "Projects",
        children: projects.map((project) => ({
          kind: "file" as const,
          name: `${project.name}.url`,
          open: { type: "url" as const, url: projectUrl(project.id) },
        })),
      },
      {
        kind: "folder",
        name: "Pictures",
        children: [
          {
            kind: "file",
            name: "portrait.png",
            publicPath: "/misc/portrait.png",
            open: { type: "image" },
          },
          {
            kind: "file",
            name: "blinking.webp",
            publicPath: "/misc/blinking.webp",
            open: { type: "image" },
          },
          {
            kind: "folder",
            name: "Logo",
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
            ].map((name) => ({
              kind: "file" as const,
              name: `${name}.png`,
              publicPath: `/pictures/logo/${name}.webp`,
              open: { type: "image" as const },
            })),
          },
          {
            kind: "folder",
            name: "QR codes",
            icon: "pictures",
            children: [
              ...["visitor", "guestbook"].map((name) => ({
                kind: "file" as const,
                name: `${name}.png`,
                publicPath: `/pictures/qr/${name}.webp`,
                open: { type: "image" as const },
              })),
              {
                kind: "folder" as const,
                name: "Prototypes",
                icon: "pictures" as const,
                children: [
                  "visitor",
                  "guestbook",
                  "pencil",
                  "download",
                  "downloading",
                  "dialog",
                  "loading",
                ].map((name) => ({
                  kind: "file" as const,
                  name: `${name}.png`,
                  publicPath: `/pictures/qr/prototypes/${name}.webp`,
                  open: { type: "image" as const },
                })),
              },
            ],
          },
          {
            kind: "folder",
            name: "Old websites",
            icon: "pictures",
            children: [
              ...[
                "2021-11-14",
                "2022-09-17",
                "2023-11-24",
                "2024-01-07",
                "2025-02-07",
                "2026-06-06",
              ].map((name) => ({
                kind: "file" as const,
                name: `${name}.png`,
                publicPath: `/pictures/old-websites/${name}.webp`,
                open: { type: "image" as const },
              })),
              {
                kind: "file" as const,
                name: "readme.txt",
                open: { type: "text" as const, textKey: "computer.oldWebsitesReadme" },
              },
            ],
          },
        ],
      },
      {
        kind: "folder",
        name: "Music",
        children: [
          {
            kind: "file",
            name: "winamp.mp3",
            publicPath: "/audio/winamp.mp3",
            open: { type: "audio" },
          },
        ],
      },
      {
        kind: "folder",
        name: "Videos",
        children: [
          {
            kind: "file",
            name: "screensaver.mp4",
            publicPath: "/video/screensaver.mp4",
            open: { type: "video" },
          },
        ],
      },
      // Public-domain photos from Wikimedia Commons:
      // https://commons.wikimedia.org/wiki/File:Blue-footed_Booby_on_Seymour_Island.jpg
      // https://commons.wikimedia.org/wiki/File:Pair_of_boobies.JPG
      {
        kind: "folder",
        name: "School",
        children: [
          {
            kind: "folder",
            name: "Homework",
            children: [
              {
                kind: "file",
                name: "booby.jpeg",
                publicPath: "/pictures/homework/booby.jpeg",
                open: { type: "image" },
              },
              {
                kind: "file",
                name: "big boobies.jpeg",
                publicPath: "/pictures/homework/big-boobies.jpeg",
                open: { type: "image" },
              },
            ],
          },
        ],
      },
    ],
  },
  {
    kind: "folder",
    name: "Program Files",
    children: [
      { kind: "file", name: "Winamp", open: { type: "program", window: "winamp" } },
      { kind: "file", name: "Terminal", open: { type: "program", window: "terminal" } },
      {
        kind: "file",
        name: "Internet Explorer",
        open: { type: "program", window: "experiences" },
      },
      {
        kind: "file",
        name: "Vigenere Cipher",
        open: { type: "program", window: "vigenereCipher" },
      },
    ],
  },
  {
    kind: "folder",
    name: "Windows",
    children: [
      {
        kind: "file",
        name: "spider.gif",
        publicPath: "/console/spider.gif",
        open: { type: "image", fullscreen: true, lunge: true },
      },
      {
        kind: "folder",
        name: "Favorites",
        icon: "favorites",
        children: [...favoriteEntries(favoritesRoot.children), ...bookmarkFiles],
      },
      {
        kind: "folder",
        name: "Media",
        children: [
          {
            kind: "file",
            name: "click.mp3",
            publicPath: "/audio/click.mp3",
            open: { type: "audio" },
          },
          {
            kind: "file",
            name: "error.mp3",
            publicPath: "/audio/error.mp3",
            open: { type: "audio" },
          },
          {
            kind: "file",
            name: "login.mp3",
            publicPath: "/audio/login.mp3",
            open: { type: "audio" },
          },
          {
            kind: "file",
            name: "logoff.mp3",
            publicPath: "/audio/logoff.mp3",
            open: { type: "audio" },
          },
          {
            kind: "file",
            name: "typing.mp3",
            publicPath: "/audio/typing.mp3",
            open: { type: "audio" },
          },
        ],
      },
      {
        kind: "file",
        name: "clippy.log",
        open: { type: "log" },
        present: hasClippyNotes,
      },
    ],
  },
];

/** The root of drive C:; its backing-style path is "/". */
export const cDriveRoot: CDriveFolder = { kind: "folder", name: "C:", children };

/** The top-level entries listed in C:\. */
export const cDriveChildren: readonly CDriveEntry[] = cDriveRoot.children;

const pathsByEntry = new Map<CDriveEntry, string>();
const entriesByLowerPath = new Map<string, CDriveEntry>();

function indexEntries(entry: CDriveEntry, path: string) {
  pathsByEntry.set(entry, path);
  entriesByLowerPath.set(path.toLowerCase(), entry);
  if (entry.kind !== "folder") return;
  for (const child of entry.children) {
    indexEntries(child, path === "/" ? `/${child.name}` : `${path}/${child.name}`);
  }
}

indexEntries(cDriveRoot, "/");

/** Whether an entry is shown now: folders always are, a file follows its `present` check. */
export function cDriveEntryVisible(entry: CDriveEntry): boolean {
  if (entry.kind === "folder") return true;
  return entry.present ? entry.present() : true;
}

/** Canonical backing-style path of an entry in the C: list, such as "/Windows/Media". */
export function cDriveEntryPath(entry: CDriveEntry): string | undefined {
  return pathsByEntry.get(entry);
}

/** Case-insensitive lookup by backing-style path, such as "/windows/media". Root is "/". */
export function findCDriveEntry(path: string): CDriveLookupEntry | undefined {
  if (!path.startsWith("/") || path.includes("\0")) return undefined;
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length === 0) return undefined;
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  const node = entriesByLowerPath.get(`/${segments.join("/")}`.toLowerCase());
  if (!node || !cDriveEntryVisible(node)) return undefined;
  const canonical = pathsByEntry.get(node);
  return canonical === undefined ? undefined : { node, path: canonical };
}
