import type { AppWindow } from "@/stores/window.atom";

import {
  AppsContent,
  ComputerContent,
  ExperiencesContent,
  MediaContent,
  ProjectsContent,
  ResumeContent,
  TerminalContent,
  WinampContent,
} from "@/config/windowContent";

export const terminalWindow: AppWindow = {
  id: "terminal",
  title: "menu:window.terminal",
  help: "content:windowHelp.terminal",
  minimized: false,
  icon: "/icon/terminal.svg",
  content: TerminalContent,
  windowProps: {
    fillHeightOnMobile: true,
    slotProps: {
      window: {
        style: {
          width: "min(760px, calc(100vw - 32px))",
          maxWidth: "unset",
          maxHeight: "unset",
          height: "min(550px, calc(100svh - 120px))",
          minHeight: 300,
          display: "flex",
          flexDirection: "column",
          resize: "both",
          overflow: "hidden",
        },
      },
      draggable: { defaultPosition: { x: 24, y: 70 } },
    },
  },
};

export const projectsWindow: AppWindow = {
  id: "projects",
  title: "menu:window.projects",
  help: "content:windowHelp.projects",
  minimized: false,
  icon: "/icon/desktop.ico",
  content: ProjectsContent,
};

export const experiencesWindow: AppWindow = {
  id: "experiences",
  title: "menu:window.experiences",
  help: "content:windowHelp.experiences",
  minimized: false,
  icon: "/icon/internet_explorer.ico",
  content: ExperiencesContent,
  windowProps: {
    fillHeightOnMobile: true,
    slotProps: {
      window: {
        style: {
          width: "min(1000px, calc(100vw - 44px))",
          height: "min(720px, calc(100svh - 120px))",
          maxWidth: "unset",
          maxHeight: "unset",
          minWidth: 520,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          resize: "both",
        },
      },
      draggable: { defaultPosition: { x: 112, y: 78 } },
    },
  },
};

export const winampWindow: AppWindow = {
  id: "winamp",
  title: "menu:window.winamp",
  help: "content:windowHelp.winamp",
  minimized: false,
  icon: "/icon/winamp.svg",
  chrome: "app",
  content: WinampContent,
  windowProps: {
    slotProps: {
      appRoot: { style: { minWidth: 0, maxWidth: "none", maxHeight: "none" } },
      draggable: { defaultPosition: { x: 16, y: 58 } },
    },
  },
};

export const desktopApps: Array<AppWindow> = [
  {
    id: "computer",
    title: "menu:window.myComputer",
    help: "content:windowHelp.computer",
    minimized: false,
    icon: "/icon/program.ico",
    content: ComputerContent,
    windowProps: {
      slotProps: {
        window: {
          style: {
            width: "min(620px, calc(100vw - 32px))",
            maxWidth: "unset",
            height: "min(520px, calc(100svh - 120px))",
            display: "flex",
            flexDirection: "column",
          },
        },
      },
    },
  },
  projectsWindow,
  {
    id: "resume",
    title: "menu:window.resume",
    help: "content:windowHelp.resume",
    minimized: false,
    icon: "/icon/user_card.ico",
    content: ResumeContent,
    windowProps: {
      slotProps: { window: { as: "section", style: { minWidth: "22.7cm", maxWidth: "unset" } } },
    },
  },
  {
    id: "apps",
    title: "menu:window.apps",
    help: "content:windowHelp.apps",
    minimized: false,
    icon: "/icon/folder.ico",
    openIcon: "/icon/folder_open.ico",
    content: AppsContent,
  },
  {
    id: "media",
    title: "menu:window.media",
    help: "content:windowHelp.media",
    minimized: false,
    icon: "/icon/folder-media.svg",
    openIcon: "/icon/folder-media-open.svg",
    content: MediaContent,
  },
  terminalWindow,
  experiencesWindow,
  winampWindow,
];

/**
 * Desktop batch file that opens Terminal with the startup splash. Not part of
 * `desktopApps` because it opens Terminal rather than a window of its own.
 */
export const atomBatIcon = {
  id: "atom-bat",
  title: "menu:window.atomBat",
  icon: "/icon/batch.ico",
};

/**
 * Deliberately not part of `desktopApps`: this is a desktop file rather than
 * an app window, and opening it starts the easter egg directly.
 */
export const malwareIcon = {
  id: "loveletter",
  title: "menu:window.loveLetter",
  icon: "/icon/love_letter.ico",
};
