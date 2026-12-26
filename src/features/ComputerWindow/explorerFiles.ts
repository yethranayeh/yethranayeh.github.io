import type { SrcFolder, SrcEntry } from "virtual:source-files";
import type { TextKey, WindowKey } from "@/config/windows";
import { explorerDrives, type DriveLetter, type ExplorerPlace } from "@/utils/explorerPaths";

/** Drive names and icons; drive names are English in every language. */
export const driveDisplay: Record<DriveLetter, { name: string; icon: string }> = {
  A: { name: "3½ Floppy (A:)", icon: "/icon/floppy_drive.ico" },
  C: { name: "Local Disk (C:)", icon: "/icon/hard_disk_drive.ico" },
  D: { name: "PORTFOLIO (D:)", icon: "/icon/cd_drive.ico" },
};

export interface ControlPanelItem {
  id: string;
  window: WindowKey;
  icon: string;
  nameKey: TextKey;
  typeKey: TextKey;
}

/** Items inside Control Panel, in icon order. Keyboard is the only one for now. */
export const controlPanelItems: readonly ControlPanelItem[] = [
  {
    id: "keyboard",
    window: "keyboard",
    icon: "/icon/keyboard.ico",
    nameKey: "content:computer.keyboard",
    typeKey: "content:computer.typeControlPanelItem",
  },
];

const textExtensions = new Set(["txt", "md", "log"]);
const pictureExtensions = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "ico",
  "svg",
  "avif",
]);
const soundExtensions = new Set(["mp3", "wav", "ogg", "aac", "m4a", "flac"]);
const programExtensions = new Set(["exe", "com", "bat", "cmd"]);
const shortcutExtensions = new Set(["url"]);

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export type FileTypeKind = "text" | "picture" | "sound" | "program" | "shortcut" | "other";

/** Kind of a file by its extension. */
export function fileTypeKind(name: string): FileTypeKind {
  const extension = fileExtension(name);
  if (textExtensions.has(extension)) return "text";
  if (pictureExtensions.has(extension)) return "picture";
  if (soundExtensions.has(extension)) return "sound";
  if (programExtensions.has(extension)) return "program";
  if (shortcutExtensions.has(extension)) return "shortcut";
  return "other";
}

/** Icon for a file by kind: text, picture, sound, program, everything else. */
export function fileIcon(name: string): string {
  switch (fileTypeKind(name)) {
    case "text":
      return "/icon/file_text.ico";
    case "picture":
      return "/icon/file_picture.ico";
    case "sound":
      return "/icon/file_sound.ico";
    case "program":
      return "/icon/file_program.ico";
    case "shortcut":
      return "/icon/internet_document.ico";
    case "other":
      return "/icon/file_other.ico";
  }
}

export type ExplorerTypeKind =
  | "folder"
  | "driveA"
  | "driveC"
  | "driveD"
  | "text"
  | "picture"
  | "sound"
  | "program"
  | "shortcut"
  | "other";

/** Classifies an Explorer item: drives by letter, folders, or a file by its extension. */
export function explorerTypeKind(
  item:
    | { kind: "drive"; drive: DriveLetter }
    | { kind: "folder" }
    | { kind: "file"; name: string },
): ExplorerTypeKind {
  if (item.kind === "drive") {
    switch (item.drive) {
      case "A":
        return "driveA";
      case "C":
        return "driveC";
      case "D":
        return "driveD";
    }
  }
  if (item.kind === "folder") return "folder";
  return fileTypeKind(item.name);
}

export type ExplorerSortColumn = "name" | "size" | "type";

export interface ExplorerSortEntry {
  kind: "drive" | "folder" | "file" | "controlPanel" | "applet";
  name: string;
  /** File size in bytes; folders and drives have none. */
  size?: number;
  /** Displayed, localized type text. */
  typeText: string;
}

function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareEntries(
  a: ExplorerSortEntry,
  b: ExplorerSortEntry,
  column: ExplorerSortColumn,
): number {
  switch (column) {
    case "name": {
      const insensitive = compareText(a.name.toLowerCase(), b.name.toLowerCase());
      return insensitive !== 0 ? insensitive : compareText(a.name, b.name);
    }
    case "size":
      return (a.size ?? 0) - (b.size ?? 0);
    case "type":
      return compareText(a.typeText, b.typeText);
  }
}

/**
 * Sorts a listing for the Details view. Folders and drives stay ahead of files in both
 * directions; equal values keep their listing order.
 */
export function sortExplorerEntries<T extends ExplorerSortEntry>(
  entries: readonly T[],
  column: ExplorerSortColumn,
  ascending: boolean,
): T[] {
  const direction = ascending ? 1 : -1;
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const groupA = a.entry.kind === "file" ? 1 : 0;
      const groupB = b.entry.kind === "file" ? 1 : 0;
      if (groupA !== groupB) return groupA - groupB;
      const compared = compareEntries(a.entry, b.entry, column);
      return compared !== 0 ? compared * direction : a.index - b.index;
    })
    .map(({ entry }) => entry);
}

/** Icon inside the address bar for the current place. */
export function addressIcon(place: ExplorerPlace): string {
  if (place.kind === "computer") return "/icon/program.ico";
  if (place.kind === "controlPanel") return "/icon/control_panel.ico";
  const root: string = explorerDrives[place.drive].root;
  return place.path === root ? driveDisplay[place.drive].icon : "/icon/folder_open.ico";
}

/** Case-insensitive lookup in the source tree; returns the canonical tree entry (root for "/"). */
export function findSourceEntry(root: SrcFolder, path: string): SrcEntry | undefined {
  let current: SrcEntry = root;
  for (const segment of path.split("/").filter(Boolean)) {
    if (current.kind !== "folder") return undefined;
    const lower = segment.toLowerCase();
    const next: SrcEntry | undefined = current.children.find(
      (entry) => entry.name.toLowerCase() === lower,
    );
    if (!next) return undefined;
    current = next;
  }
  return current;
}

export function findSourceFolder(root: SrcFolder, path: string): SrcFolder | undefined {
  const entry = findSourceEntry(root, path);
  return entry?.kind === "folder" ? entry : undefined;
}
