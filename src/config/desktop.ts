import type { TextKey, WindowKey } from "@/config/windows";

/** Windows with a desktop icon, in icon order. The terminal's `open` command accepts the same ones. */
export const desktopWindows: WindowKey[] = [
  "computer",
  "projects",
  "resume",
  "terminal",
  "experiences",
  "winamp",
];

interface DesktopFile {
  id: string;
  title: TextKey;
  icon: string;
}

/** Desktop file that starts the easter egg directly. It has no window of its own. */
export const malwareIcon: DesktopFile = {
  id: "loveletter",
  title: "menu:window.loveLetter",
  icon: "/icon/love_letter.ico",
};
