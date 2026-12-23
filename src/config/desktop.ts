import type { TextKey, WindowKey } from "@/config/windows";

/** Windows with a desktop icon, in icon order. The terminal's `open` command accepts the same ones. */
export const desktopWindows: WindowKey[] = [
  "computer",
  "projects",
  "resume",
  "apps",
  "media",
  "terminal",
  "experiences",
  "winamp",
];

interface DesktopFile {
  id: string;
  title: TextKey;
  icon: string;
}

/** Desktop batch file that opens Terminal with the startup splash. It has no window of its own. */
export const atomBatIcon: DesktopFile = {
  id: "atom-bat",
  title: "menu:window.atomBat",
  icon: "/icon/batch.ico",
};

/** Desktop file that starts the easter egg directly. It has no window of its own. */
export const malwareIcon: DesktopFile = {
  id: "loveletter",
  title: "menu:window.loveLetter",
  icon: "/icon/love_letter.ico",
};
