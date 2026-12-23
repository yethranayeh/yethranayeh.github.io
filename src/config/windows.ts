import type { PublicFile } from "virtual:public-files";
import type { DraggableWindowProps } from "@/components/windows/DraggableWindow";
import type { WindowContentKey, WindowContentProps } from "@/config/windowContent";

import windowStyles from "@/components/windows/Window.module.scss";

/** An i18n key with its namespace, so every caller resolves it to the same text. */
export type TextKey = `${"general" | "menu" | "content"}:${string}`;

export interface WindowDefinition {
  /** Matched by Clippy tips, the terminal's `open` command and WebMCP. Do not rename. */
  id: string;
  title: TextKey;
  icon: string;
  /** Taskbar icon while the window is active. */
  openIcon?: string;
  content: WindowContentKey;
  /** Text behind the ? button. Defaults to the generic help; `false` hides the button. */
  help?: TextKey | false;
  /** `false` hides the minimize button. */
  minimizable?: boolean;
  /** "app" content draws its own title bar and buttons. */
  chrome?: "shell" | "app";
  windowProps?: Omit<DraggableWindowProps, "chrome" | "title">;
}

const definitions = {
  computer: {
    id: "computer",
    title: "menu:window.myComputer",
    icon: "/icon/program.ico",
    content: "computer",
    help: "content:windowHelp.computer",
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
  projects: {
    id: "projects",
    title: "menu:window.projects",
    icon: "/icon/desktop.ico",
    content: "projects",
    help: "content:windowHelp.projects",
  },
  resume: {
    id: "resume",
    title: "menu:window.resume",
    icon: "/icon/user_card.ico",
    content: "resume",
    help: "content:windowHelp.resume",
    windowProps: {
      slotProps: { window: { as: "section", style: { minWidth: "22.7cm", maxWidth: "unset" } } },
    },
  },
  apps: {
    id: "apps",
    title: "menu:window.apps",
    icon: "/icon/folder.ico",
    openIcon: "/icon/folder_open.ico",
    content: "apps",
    help: "content:windowHelp.apps",
  },
  media: {
    id: "media",
    title: "menu:window.media",
    icon: "/icon/folder-media.svg",
    openIcon: "/icon/folder-media-open.svg",
    content: "media",
    help: "content:windowHelp.media",
  },
  terminal: {
    id: "terminal",
    title: "menu:window.terminal",
    icon: "/icon/terminal.svg",
    content: "terminal",
    help: "content:windowHelp.terminal",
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
  },
  experiences: {
    id: "experiences",
    title: "menu:window.experiences",
    icon: "/icon/internet_explorer.ico",
    content: "experiences",
    help: "content:windowHelp.experiences",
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
  },
  winamp: {
    id: "winamp",
    title: "menu:window.winamp",
    icon: "/icon/winamp.svg",
    content: "winamp",
    help: "content:windowHelp.winamp",
    chrome: "app",
    windowProps: {
      slotProps: {
        appRoot: { style: { minWidth: 0, maxWidth: "none", maxHeight: "none" } },
        draggable: { defaultPosition: { x: 16, y: 58 } },
      },
    },
  },
  winampVisualizer: {
    id: "winamp-visualizer",
    title: "content:winamp.visualizer.windowTitle",
    icon: "/icon/winamp.svg",
    content: "winampVisualizer",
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
  },
  help: {
    id: "help",
    title: "menu:nav.help",
    icon: "/icon/book.ico",
    content: "helpDialog",
    help: false,
  },
  shutdown: {
    id: "shutdown-dialog",
    title: "content:shutdown.title",
    icon: "/icon/shut_down_with_computer.ico",
    content: "shutdownDialog",
    help: false,
    minimizable: false,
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
  },
  vigenereCipher: {
    id: "app:vigenère cipher",
    title: "content:vigenere-cipher.title",
    icon: "/icon/program.ico",
    content: "vigenereCipher",
    help: "content:windowHelp.vigenereCipher",
  },
} satisfies Record<string, WindowDefinition>;

export type WindowKey = keyof typeof definitions;

export const windows: Record<WindowKey, WindowDefinition> = definitions;

type MediaViewerContent = "imageViewer" | "videoPlayer";
type MediaViewerWindow = WindowDefinition & { content: MediaViewerContent };

type PropsOf<Content extends WindowContentKey> = Content extends keyof WindowContentProps
  ? WindowContentProps[Content]
  : never;

/** What `addWindowAtom` opens: a key, or a window together with the props its content accepts. */
export type OpenWindowRequest =
  | WindowKey
  | {
      [Key in WindowKey]: { window: Key; props: PropsOf<(typeof definitions)[Key]["content"]> };
    }[WindowKey]
  | { window: MediaViewerWindow; props: PropsOf<MediaViewerContent> };

/** Programs listed in the Apps window. */
export const programWindows: WindowKey[] = ["vigenereCipher"];

/** One window per image or video file. */
export function mediaViewerWindow(
  entry: PublicFile,
  { fullscreen = false }: { fullscreen?: boolean } = {},
): MediaViewerWindow {
  const isImage = entry.mediaType === "image";
  return {
    id: `media:${entry.path}`,
    title: isImage ? "menu:window.imageViewer" : "menu:window.videoPlayer",
    icon: "/icon/media-player.svg",
    content: isImage ? "imageViewer" : "videoPlayer",
    help: isImage ? "content:windowHelp.imageViewer" : "content:windowHelp.videoPlayer",
    ...(fullscreen && {
      windowProps: {
        slotProps: {
          window: { className: `${windowStyles.window} ${windowStyles.fullscreen}` },
          draggable: { disabled: true, defaultPosition: { x: 0, y: 0 } },
        },
      },
    }),
  };
}
