import type { SrcFolder, SrcEntry } from "virtual:source-files";
import { explorerDrives, type DriveLetter, type ExplorerPlace } from "@/utils/explorerPaths";

/** Drive names and icons; drive names are English in every language. */
export const driveDisplay: Record<DriveLetter, { name: string; icon: string }> = {
  A: { name: "3½ Floppy (A:)", icon: "/icon/floppy_drive.ico" },
  D: { name: "PORTFOLIO (D:)", icon: "/icon/cd_drive.ico" },
};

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

/** Icon for a file by kind: text, picture, sound, program, everything else. */
export function fileIcon(name: string): string {
  const dot = name.lastIndexOf(".");
  const extension = dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
  if (textExtensions.has(extension)) return "/icon/file_text.ico";
  if (pictureExtensions.has(extension)) return "/icon/file_picture.ico";
  if (soundExtensions.has(extension)) return "/icon/file_sound.ico";
  if (programExtensions.has(extension)) return "/icon/file_program.ico";
  return "/icon/file_other.ico";
}

/** Icon inside the address bar for the current place. */
export function addressIcon(place: ExplorerPlace): string {
  if (place.kind === "computer") return "/icon/program.ico";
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
