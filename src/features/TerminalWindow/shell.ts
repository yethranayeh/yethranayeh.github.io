import type { PlaygroundResult, InvocationContext } from "./zinn-client";

export interface ShellContext {
  open: (name: string) => boolean;
  openFile?: (path: string) => void;
  openFolder?: (path: string) => void;
  /** Opens a path on drive D: (the read-only source tree). Throws when it is missing or cannot be opened. */
  openSource?: (path: string) => void;
  /** Opens a path on drive C: (the site's own read-only files). Throws when it is missing or cannot be opened. */
  openCDrive?: (path: string) => void;
  columns?: number | (() => number);
  zinn: (
    args: string[],
    bytes?: Uint8Array,
    context?: InvocationContext,
  ) => Promise<PlaygroundResult>;
  download: (name: string, bytes: Uint8Array) => void;
  history: readonly string[];
}

export const commandNames = [
  "help",
  "pwd",
  "cd",
  "ls",
  "cat",
  "mkdir",
  "touch",
  "cp",
  "mv",
  "rm",
  "echo",
  "printf",
  "grep",
  "sort",
  "head",
  "tail",
  "wc",
  "find",
  "date",
  "whoami",
  "history",
  "clear",
  "exit",
  "about",
  "projects",
  "splash",
  "open",
  "zinn",
  "download",
];

export const welcome = "Terminal\nType help for available commands.\n\n";
export const prompt = "guest@portfolio $ ";

// Shell output and file contents must not become OSC clipboard or other terminal controls.
export function terminalText(text: string): string {
  // oxlint-disable-next-line no-control-regex -- Strip untrusted terminal control bytes.
  return text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "").replace(/\r?\n/g, "\r\n");
}

// Released SGR styles plus 24-bit foreground colour, used by terminal visuals.
const STYLED_SGR_SOURCE = "\x1b\\[(?:1|2|22|90|39|32|38;2;\\d{1,3};\\d{1,3};\\d{1,3})m";
const STYLED_SGR = new RegExp(`^${STYLED_SGR_SOURCE}$`);
const STYLED_SGR_GLOBAL = new RegExp(STYLED_SGR_SOURCE, "g");
const STYLED_SGR_SPLIT = new RegExp(`(${STYLED_SGR_SOURCE})`, "g");

// Only whitelisted foreground SGR may reach Ghostty. All other controls retain terminalText's handling.
export function styledTerminalText(text: string): string {
  return text
    .split(STYLED_SGR_SPLIT)
    .map((part) => (STYLED_SGR.test(part) ? part : terminalText(part)))
    .join("");
}
export function plainTerminalText(text: string): string {
  // Remove whitelisted SGR from the plain transcript.
  return terminalText(text.replace(STYLED_SGR_GLOBAL, ""));
}
