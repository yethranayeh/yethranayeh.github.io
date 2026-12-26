// What Clippy knows about the site. Names come from the i18n files, the logo count from drive C:.
import { findCDriveEntry } from "@/features/ComputerWindow/cDrive";
import enContent from "@/i18n/en/content.json";
import trContent from "@/i18n/tr/content.json";
import deContent from "@/i18n/de/content.json";
import enMenu from "@/i18n/en/menu.json";
import trMenu from "@/i18n/tr/menu.json";
import deMenu from "@/i18n/de/menu.json";

function logoPictures(): string[] {
  const folder = findCDriveEntry("/My Documents/Pictures/Logo");
  if (!folder || folder.node.kind !== "folder") return [];
  return folder.node.children
    .filter((entry) => entry.kind === "file")
    .map((entry) => entry.name);
}

const logoFiles = logoPictures();
const glowingPosition = logoFiles.indexOf("08-depth.png");

export const clippyData = {
  count: logoFiles.length,
  glowing: glowingPosition + 1,
  clippyFile: "D:\\features\\Clippy\\Clippy.tsx",
  fileMenu: "fileMenu",
  copyDisk: "copyDisk",
};

type Lang = "en" | "de" | "tr";

const menus = { en: enMenu, de: deMenu, tr: trMenu };
const contents = { en: enContent, de: deContent, tr: trContent };

function namesFor(lang: Lang): Record<string, string> {
  const menu = menus[lang].window;
  const content = contents[lang];
  return {
    resume: menu.resume,
    projects: menu.projects,
    winamp: menu.winamp,
    terminal: menu.terminal,
    website: menu.imageViewer,
    logos: menu.imageViewer,
    source: content.notepad.title,
    log: content.notepad.title,
    notepad: content.notepad.title,
    experiences: menu.experiences,
    computer: menu.myComputer,
    fileMenu: content.computer.fileMenu,
    copyDisk: content.computer.copyDisk,
    loveletter: menu.loveLetter,
  };
}

export const clippyNames: Record<Lang, Record<string, string>> = {
  en: namesFor("en"),
  de: namesFor("de"),
  tr: namesFor("tr"),
};
