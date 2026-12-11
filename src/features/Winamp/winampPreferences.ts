import type { AnalyzerMode } from "./skin/lcd-renderer";
import type { WinampSize } from "./ModernGeometry";

export type WinampWorkspace = "playlist" | "mediaLibrary" | "visualizer";

export type WinampPreferences = {
  workspace: WinampWorkspace | null;
  configOpen: boolean;
  doubleSize: boolean;
  shaded: boolean;
  hue: number;
  remaining: boolean;
  analyzerMode: AnalyzerMode;
  customSize: WinampSize | null;
  alwaysOnTop: boolean;
};

export const defaultWinampPreferences: WinampPreferences = {
  workspace: "visualizer",
  configOpen: false,
  doubleSize: false,
  shaded: false,
  hue: 0,
  remaining: false,
  analyzerMode: "spectrum",
  customSize: null,
  alwaysOnTop: false,
};

const storageKey = "portfolio-winamp-view-preferences";
const workspaces = new Set<WinampWorkspace>(["playlist", "mediaLibrary", "visualizer"]);
const analyzerModes = new Set<AnalyzerMode>(["spectrum", "oscilloscope", "off"]);
let unsaved: WinampPreferences | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function loadWinampPreferences(): WinampPreferences {
  if (unsaved) {
    return unsaved;
  }
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) {
      return defaultWinampPreferences;
    }

    const value: unknown = JSON.parse(stored);
    if (!isRecord(value)) {
      return defaultWinampPreferences;
    }

    const size = value.customSize;
    const customSize =
      isRecord(size) &&
      typeof size.width === "number" &&
      Number.isFinite(size.width) &&
      size.width > 0 &&
      typeof size.height === "number" &&
      Number.isFinite(size.height) &&
      size.height > 0
        ? { width: size.width, height: size.height }
        : null;

    return {
      workspace:
        value.workspace === null || workspaces.has(value.workspace as WinampWorkspace)
          ? (value.workspace as WinampWorkspace | null)
          : defaultWinampPreferences.workspace,
      configOpen: typeof value.configOpen === "boolean" ? value.configOpen : false,
      doubleSize: typeof value.doubleSize === "boolean" ? value.doubleSize : false,
      shaded: typeof value.shaded === "boolean" ? value.shaded : false,
      hue:
        typeof value.hue === "number" && Number.isFinite(value.hue)
          ? value.hue
          : defaultWinampPreferences.hue,
      remaining: typeof value.remaining === "boolean" ? value.remaining : false,
      analyzerMode: analyzerModes.has(value.analyzerMode as AnalyzerMode)
        ? (value.analyzerMode as AnalyzerMode)
        : defaultWinampPreferences.analyzerMode,
      customSize,
      alwaysOnTop: typeof value.alwaysOnTop === "boolean" ? value.alwaysOnTop : false,
    };
  } catch {
    return defaultWinampPreferences;
  }
}

export function saveWinampPreferences(preferences: WinampPreferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(preferences));
    unsaved = undefined;
  } catch {
    // Keep preferences within this tab when browser storage is unavailable.
    unsaved = preferences;
  }
}
