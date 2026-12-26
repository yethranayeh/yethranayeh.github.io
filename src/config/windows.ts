import { projectsFolderPath } from "@/config/projects";
import type { WindowContentKey, WindowContentProps } from "@/config/windowContent";

/** An i18n key with its namespace, so every caller resolves it to the same text. */
export type TextKey = `${"general" | "menu" | "content"}:${string}`;

/**
 * Sizes are CSS lengths. No window opens larger than the desktop area less a 32 px margin, and the
 * CSS max caps in Window.module.scss still cap a resized window when the browser is smaller.
 * `resizable` gives a window eight frame handles; `minWidth` and `minHeight` are in px.
 */
export type WindowLayout =
  /** As wide as its content between 340 and 450 px, or at least `width`, and as tall as its content. */
  | {
      kind: "auto";
      width?: string;
      minWidth?: number;
      minHeight?: number;
      resizable?: boolean;
    }
  /** A preferred size that the content fills. */
  | {
      kind: "sized";
      width: string;
      height: string;
      minWidth?: number;
      minHeight?: number;
      resizable?: boolean;
    }
  | { kind: "fullscreen" };

/** "cascade" opens each window a little further right and down, starting beside the desktop icons. */
export type WindowPlacement = "cascade" | "center";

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
  /** Defaults to `{ kind: "auto" }`. "app" windows size themselves. */
  layout?: WindowLayout;
  /** For content without a height of its own. On phones other windows are as tall as their content. */
  fillHeightOnMobile?: boolean;
  /** Defaults to "cascade". */
  placement?: WindowPlacement;
  /** Props used when the window is opened by key alone. */
  contentProps?: Record<string, unknown>;
}

const definitions = {
  computer: {
    id: "computer",
    title: "menu:window.myComputer",
    icon: "/icon/program.ico",
    content: "computer",
    help: "content:windowHelp.computer",
    layout: { kind: "sized", width: "620px", height: "520px", minWidth: 340, minHeight: 240, resizable: true },
  },
  projects: {
    id: "projects",
    title: "menu:window.projects",
    icon: "/icon/folder.ico",
    openIcon: "/icon/folder_open.ico",
    content: "computer",
    help: "content:windowHelp.computer",
    layout: { kind: "sized", width: "620px", height: "520px", minWidth: 340, minHeight: 240, resizable: true },
    contentProps: { initialPath: projectsFolderPath },
  },
  resume: {
    id: "resume",
    title: "menu:window.resume",
    icon: "/icon/user_card.ico",
    content: "resume",
    help: "content:windowHelp.resume",
    layout: { kind: "auto", width: "23.4cm", minWidth: 868, minHeight: 240, resizable: true },
    fillHeightOnMobile: true,
  },
  terminal: {
    id: "terminal",
    title: "menu:window.terminal",
    icon: "/icon/terminal.svg",
    content: "terminal",
    help: "content:windowHelp.terminal",
    layout: {
      kind: "sized",
      width: "760px",
      height: "550px",
      minWidth: 340,
      minHeight: 300,
      resizable: true,
    },
    fillHeightOnMobile: true,
  },
  experiences: {
    id: "experiences",
    title: "menu:window.experiences",
    icon: "/icon/internet_explorer.ico",
    content: "experiences",
    help: "content:windowHelp.experiences",
    layout: {
      kind: "sized",
      width: "1000px",
      height: "720px",
      minWidth: 520,
      minHeight: 240,
      resizable: true,
    },
    fillHeightOnMobile: true,
  },
  winamp: {
    id: "winamp",
    title: "menu:window.winamp",
    icon: "/icon/winamp.svg",
    content: "winamp",
    help: "content:windowHelp.winamp",
    chrome: "app",
  },
  winampVisualizer: {
    id: "winamp-visualizer",
    title: "content:winamp.visualizer.windowTitle",
    icon: "/icon/winamp.svg",
    content: "winampVisualizer",
    layout: {
      kind: "sized",
      width: "960px",
      height: "520px",
      minWidth: 340,
      minHeight: 180,
      resizable: true,
    },
    fillHeightOnMobile: true,
  },
  help: {
    id: "help",
    title: "menu:nav.help",
    icon: "/icon/book.ico",
    content: "helpDialog",
    help: false,
    layout: { kind: "sized", width: "450px", height: "480px" },
    placement: "center",
  },
  shutdown: {
    id: "shutdown-dialog",
    title: "content:shutdown.title",
    icon: "/icon/shut_down_with_computer.ico",
    content: "shutdownDialog",
    help: false,
    minimizable: false,
    placement: "center",
  },
  vigenereCipher: {
    id: "app:vigenère cipher",
    title: "content:vigenere-cipher.title",
    icon: "/icon/program.ico",
    content: "vigenereCipher",
    help: "content:windowHelp.vigenereCipher",
  },
  keyboard: {
    id: "keyboard",
    title: "menu:window.keyboard",
    icon: "/icon/keyboard.ico",
    content: "keyboard",
    help: "content:windowHelp.keyboard",
    layout: {
      kind: "auto",
      width: "460px",
      minWidth: 340,
      minHeight: 240,
      resizable: true,
    },
  },
} satisfies Record<string, WindowDefinition>;

export type WindowKey = keyof typeof definitions;

export const windows: Record<WindowKey, WindowDefinition> = definitions;

type MediaViewerContent = "imageViewer" | "videoPlayer";
type MediaViewerWindow = WindowDefinition & { content: MediaViewerContent };
type NotepadWindow = WindowDefinition & { content: "notepad" };

type PropsOf<Content extends WindowContentKey> = Content extends keyof WindowContentProps
  ? WindowContentProps[Content]
  : never;

/** What `addWindowAtom` opens: a key, or a window together with the props its content accepts. */
export type OpenWindowRequest =
  | WindowKey
  | {
      [Key in WindowKey]: { window: Key; props: PropsOf<(typeof definitions)[Key]["content"]> };
    }[WindowKey]
  | { window: MediaViewerWindow; props: PropsOf<MediaViewerContent> }
  | { window: NotepadWindow; props: PropsOf<"notepad"> };

/** One window per image or video file. */
export type MediaViewerSource = { name: string; path: string; kind: "image" | "video" };

export function mediaViewerWindow(
  source: MediaViewerSource,
  { fullscreen = false }: { fullscreen?: boolean } = {},
): MediaViewerWindow {
  const isImage = source.kind === "image";
  return {
    id: `media:${source.path}`,
    title: isImage ? "menu:window.imageViewer" : "menu:window.videoPlayer",
    icon: "/icon/media-player.svg",
    content: isImage ? "imageViewer" : "videoPlayer",
    help: isImage ? "content:windowHelp.imageViewer" : "content:windowHelp.videoPlayer",
    layout: fullscreen
      ? { kind: "fullscreen" }
      : { kind: "auto", minWidth: 340, minHeight: 240, resizable: true },
  };
}

/** Opens a text file in Notepad, one window per file: a visitor file, or a read-only source file. */
export function openInNotepad(
  path: string,
  {
    readOnly = false,
    url,
    textKey,
    clippyLog,
  }: { readOnly?: boolean; url?: string; textKey?: string; clippyLog?: boolean } = {},
): OpenWindowRequest {
  return {
    window: {
      id: `notepad:${path}`,
      title: "content:notepad.title",
      icon: "/icon/notepad.ico",
      content: "notepad",
      help: "content:windowHelp.notepad",
      layout: {
        kind: "sized",
        width: "640px",
        height: "480px",
        minWidth: 340,
        minHeight: 260,
        resizable: true,
      },
      fillHeightOnMobile: true,
    },
    props: {
      path,
      readOnly,
      ...(url === undefined ? {} : { url }),
      ...(textKey === undefined ? {} : { textKey }),
      ...(clippyLog ? { clippyLog: true } : {}),
    },
  };
}
