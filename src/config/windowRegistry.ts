import type { AppWindow } from "@/stores/window.atom";

import { atomBatIcon, desktopApps, malwareIcon } from "./desktop";
import {
  HelpDialogContent,
  ShutdownDialogContent,
  VigenereCipherContent,
  WinampVisualizerContent,
} from "./windowContent";

export const winampVisualizerWindow: AppWindow = {
  id: "winamp-visualizer",
  title: "content:winamp.visualizer.windowTitle",
  minimized: false,
  icon: "/icon/winamp.svg",
  content: WinampVisualizerContent,
  windowProps: {
    fillHeightOnMobile: true,
    slotProps: {
      window: {
        style: {
          width: "min(960px, calc(100vw - 130px))",
          height: "min(520px, calc(100svh - 156px))",
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100svh - 100px)",
          minHeight: 180,
          display: "flex",
          flexDirection: "column",
          resize: "both",
          overflow: "hidden",
        },
      },
      draggable: { defaultPosition: { x: 104, y: 82 } },
    },
  },
};
export const helpWindow: AppWindow = {
  id: "help",
  title: "menu:nav.help",
  content: HelpDialogContent,
  minimized: false,
  icon: "/icon/book.ico",
};

export const shutdownWindow: AppWindow = {
  id: "shutdown-dialog",
  title: "content:shutdown.title",
  content: ShutdownDialogContent,
  minimized: false,
  icon: "/icon/shut_down_with_computer.ico",
  windowProps: {
    slotProps: {
      draggable: {
        defaultPosition: {
          x: (document.body.clientWidth - 340) / 2,
          y: (document.body.clientHeight - 230) / 2,
        },
      },
    },
  },
};

const Apps = {
  VigenereCipher: {
    name: "vigenère cipher",
    title: "content:vigenere-cipher.title",
    help: "content:windowHelp.vigenereCipher",
    icon: "/icon/program.ico",
    Element: VigenereCipherContent,
  },
} as const;

export type AppKey = keyof typeof Apps;

export function createAppWindow(appKey: AppKey): AppWindow | undefined {
  const app = Apps[appKey];
  if (!app) return undefined;

  return {
    id: `app:${app.name}`,
    title: app.title,
    help: app.help,
    icon: app.icon,
    minimized: false,
    content: app.Element,
  };
}

export const appKeys = Object.keys(Apps) as Array<AppKey>;

const allWindows: AppWindow[] = [
  ...desktopApps,
  helpWindow,
  shutdownWindow,
  winampVisualizerWindow,
];

export function getWindowById(id: string) {
  return allWindows.find((w) => w.id === id);
}

export { atomBatIcon, desktopApps, malwareIcon };
