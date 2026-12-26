export const MY_COMPUTER = "My Computer";
export const CONTROL_PANEL = "Control Panel";

/**
 * Drives Explorer shows. A: is the visitor's files rooted at /home/guest; C: is the site's own
 * hand-made files (see `src/features/ComputerWindow/cDrive.ts`) rooted at /; D: is the portfolio
 * source tree rooted at /. Adding an entry extends DriveLetter and the parser without a rewrite.
 */
export const explorerDrives = {
  A: { root: "/home/guest" },
  C: { root: "/" },
  D: { root: "/" },
} as const satisfies Record<string, { root: string }>;

export type DriveLetter = keyof typeof explorerDrives;

export type ExplorerPlace =
  | { readonly kind: "computer" }
  /** The Control Panel beside the drives in My Computer; not a folder on any drive. */
  | { readonly kind: "controlPanel" }
  | {
      readonly kind: "drive";
      readonly drive: DriveLetter;
      /** Absolute path in the drive's backing store, normalized: "/home/guest", "/home/guest/notes", "/", "/Windows/Media". */
      readonly path: string;
    };

function isDriveLetter(value: string): value is DriveLetter {
  return Object.prototype.hasOwnProperty.call(explorerDrives, value);
}

// Normalize an absolute POSIX backing path; undefined if relative, NUL, or escaping the root.
function normalizeBackingPath(path: string): string | undefined {
  if (!path.startsWith("/") || path.includes("\0")) return undefined;
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length === 0) return undefined;
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return `/${segments.join("/")}`;
}

export function parseExplorerPath(value: string): ExplorerPlace | undefined {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.toLowerCase() === MY_COMPUTER.toLowerCase()) {
    return { kind: "computer" };
  }
  if (trimmed.toLowerCase() === CONTROL_PANEL.toLowerCase()) {
    return { kind: "controlPanel" };
  }
  const match = /^([A-Za-z]):(.*)$/.exec(trimmed);
  if (!match) return undefined;
  const drive = match[1].toUpperCase();
  if (!isDriveLetter(drive)) return undefined;
  const rest = match[2];
  // "A:" alone is the drive root; otherwise a separator is required before any segments (rejects "A:notes").
  if (rest !== "" && !rest.startsWith("\\") && !rest.startsWith("/")) return undefined;
  const segments: string[] = [];
  for (const segment of rest.split(/[\\/]/)) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length === 0) return undefined;
      segments.pop();
      continue;
    }
    if (segment.includes(":") || segment.includes("\0")) return undefined;
    segments.push(segment);
  }
  const root: string = explorerDrives[drive].root;
  const path =
    root === "/"
      ? `/${segments.join("/")}`
      : root + (segments.length > 0 ? `/${segments.join("/")}` : "");
  return { kind: "drive", drive, path };
}

export function placeFromBackingPath(drive: DriveLetter, path: string): ExplorerPlace | undefined {
  if (!isDriveLetter(drive)) return undefined;
  const normalized = normalizeBackingPath(path);
  if (normalized === undefined) return undefined;
  const root: string = explorerDrives[drive].root;
  if (root !== "/" && normalized !== root && !normalized.startsWith(`${root}/`)) return undefined;
  return { kind: "drive", drive, path: normalized };
}

export function formatExplorerPath(place: ExplorerPlace): string {
  if (place.kind === "computer") return MY_COMPUTER;
  if (place.kind === "controlPanel") return CONTROL_PANEL;
  const normalized = placeFromBackingPath(place.drive, place.path);
  if (normalized === undefined || normalized.kind !== "drive") {
    throw new RangeError("Not an Explorer drive path");
  }
  const root: string = explorerDrives[normalized.drive].root;
  const relative = root === "/" ? normalized.path : normalized.path.slice(root.length);
  const segments = relative.split("/").filter(Boolean);
  return `${normalized.drive}:\\${segments.join("\\")}`;
}

export function parentPlace(place: ExplorerPlace): ExplorerPlace | undefined {
  if (place.kind === "computer") return undefined;
  if (place.kind === "controlPanel") return { kind: "computer" };
  const normalized = placeFromBackingPath(place.drive, place.path);
  if (normalized === undefined || normalized.kind !== "drive") return undefined;
  if (normalized.path === explorerDrives[normalized.drive].root) return { kind: "computer" };
  const parent = normalized.path.slice(0, normalized.path.lastIndexOf("/")) || "/";
  return { kind: "drive", drive: normalized.drive, path: parent };
}
