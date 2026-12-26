import type { Getter, Setter } from "jotai";

import { atom } from "jotai";
import { windows as windowDefinitions } from "@/config/windows";
import type { OpenWindowRequest, WindowDefinition } from "@/config/windows";
import { projectUrl } from "@/features/ExperiencesWindow/pages";

/** A window that is open or minimized. */
export type AppWindow = WindowDefinition & {
  minimized: boolean;
  /** How many windows were open before it, minimized ones included. */
  cascadeIndex: number;
  contentProps?: Record<string, unknown>;
  /** Counts up each time a window is opened with props. */
  launch?: number;
};

const initialWindow: AppWindow = {
  ...windowDefinitions.experiences,
  minimized: false,
  cascadeIndex: 0,
  contentProps: { initialUrl: projectUrl("zinn") },
};

export const windowsAtom = atom<Array<AppWindow>>([initialWindow]);
export const windowStackingOrderAtom = atom<Array<string>>([initialWindow.id]);
export const alwaysOnTopWindowIdsAtom = atom<ReadonlySet<string>>(new Set<string>());
export const visibleWindowStackingOrderAtom = atom((get) => {
  const pinned = get(alwaysOnTopWindowIdsAtom);
  const order = get(windowStackingOrderAtom);
  return [...order.filter((id) => !pinned.has(id)), ...order.filter((id) => pinned.has(id))];
});
export const setWindowAlwaysOnTopAtom = atom(
  null,
  (get, set, { id, pinned }: { id: string; pinned: boolean }) => {
    const ids = new Set(get(alwaysOnTopWindowIdsAtom));
    if (pinned) {
      ids.add(id);
    } else {
      ids.delete(id);
    }
    set(alwaysOnTopWindowIdsAtom, ids);
  },
);
export const activeWindowIdAtom = atom<string | null>(initialWindow.id);

type WindowFocusRequest = {
  windowId: string;
  version: number;
};

export const windowFocusRequestAtom = atom<WindowFocusRequest>({ windowId: "", version: 0 });

/**
 * Per-window title overrides, keyed by window id. Some windows (the browser)
 * put the current document in the title bar, and the taskbar entry follows it.
 */
export const windowTitlesAtom = atom<Record<string, string>>({});

/** Puts the desktop back to its first window, as after a fresh visit. */
export const resetDesktopWindowsAtom = atom(null, (_get, set) => {
  set(windowsAtom, [initialWindow]);
  set(windowStackingOrderAtom, [initialWindow.id]);
  set(activeWindowIdAtom, initialWindow.id);
  set(alwaysOnTopWindowIdsAtom, new Set<string>());
  set(windowTitlesAtom, {});
  set(windowFocusRequestAtom, { windowId: "", version: 0 });
});

function requestWindowFocus(get: Getter, set: Setter, windowId: string | null) {
  set(activeWindowIdAtom, windowId);
  if (!windowId) {
    return;
  }

  const request = get(windowFocusRequestAtom);
  set(windowFocusRequestAtom, { windowId, version: request.version + 1 });
}

function raiseWindow(get: Getter, set: Setter, windowId: string, requestFocus: boolean) {
  const windows = get(windowsAtom);
  const target = windows.find((win) => win.id === windowId);
  if (!target) {
    return;
  }

  if (target.minimized) {
    set(
      windowsAtom,
      windows.map((win) => (win.id === windowId ? { ...win, minimized: false } : win)),
    );
  }

  const stackingOrder = get(windowStackingOrderAtom);
  if (stackingOrder.at(-1) !== windowId) {
    set(windowStackingOrderAtom, [...stackingOrder.filter((id) => id !== windowId), windowId]);
  }

  if (requestFocus) {
    requestWindowFocus(get, set, windowId);
  } else {
    set(activeWindowIdAtom, windowId);
  }
}

function topmostOpenWindowId(windows: Array<AppWindow>, stackingOrder: Array<string>) {
  const openWindowIds = new Set(windows.filter((win) => !win.minimized).map((win) => win.id));
  return [...stackingOrder].reverse().find((windowId) => openWindowIds.has(windowId)) ?? null;
}

function minimizeWindow(get: Getter, set: Setter, windowId: string) {
  const windows = get(windowsAtom);
  const target = windows.find((win) => win.id === windowId);
  if (!target || target.minimized) {
    return;
  }

  const nextWindows = windows.map((win) =>
    win.id === windowId ? { ...win, minimized: true } : win,
  );
  set(windowsAtom, nextWindows);

  // Windows sends a minimized window to the bottom of the Z-order. Keeping it at the front of the
  // bottom-to-top stack also puts it after open windows in the switcher, even when minimized again.
  const stackingOrder = get(windowStackingOrderAtom);
  if (stackingOrder.includes(windowId) && stackingOrder[0] !== windowId) {
    set(windowStackingOrderAtom, [windowId, ...stackingOrder.filter((id) => id !== windowId)]);
  }

  if (get(activeWindowIdAtom) === windowId) {
    const nextWindowId = topmostOpenWindowId(nextWindows, get(visibleWindowStackingOrderAtom));
    if (nextWindowId) {
      raiseWindow(get, set, nextWindowId, true);
    } else {
      requestWindowFocus(get, set, null);
    }
  }
}

let launches = 0;

/** Opens a window, or restores and raises it when it is already open. */
export const addWindowAtom = atom(null, (get, set, request: OpenWindowRequest) => {
  const { window, props: requestedProps } =
    typeof request === "string" ? { window: request, props: undefined } : request;
  const definition = typeof window === "string" ? windowDefinitions[window] : window;
  const props = requestedProps ?? definition.contentProps;
  const windows = get(windowsAtom);

  const existing = windows.find((win) => win.id === definition.id);
  const launch = props && { contentProps: props, launch: ++launches };
  const openedWindow: AppWindow = existing
    ? { ...existing, minimized: false, ...launch }
    : { ...definition, minimized: false, cascadeIndex: windows.length, ...launch };

  set(
    windowsAtom,
    existing
      ? windows.map((win) => (win.id === definition.id ? openedWindow : win))
      : [...windows, openedWindow],
  );
  raiseWindow(get, set, definition.id, true);
});

const closeChecks = new Map<string, () => boolean>();

/** Use `useCloseCheck` in window content. Returns the function that takes the check away again. */
export function registerCloseCheck(windowId: string, mayClose: () => boolean) {
  closeChecks.set(windowId, mayClose);
  return () => {
    if (closeChecks.get(windowId) === mayClose) closeChecks.delete(windowId);
  };
}

/**
 * Closes a window if its content agrees, and returns whether it did. A window that stays open is
 * raised, because it now shows why.
 */
export const closeWindowAtom = atom(null, (get, set, windowId: string) => {
  if (closeChecks.get(windowId)?.() === false) {
    raiseWindow(get, set, windowId, true);
    return false;
  }
  set(removeWindowAtom, windowId);
  return true;
});

/** Removes a window without asking its content. To close one, use `closeWindowAtom`. */
export const removeWindowAtom = atom(null, (get, set, windowId: string) => {
  const windows = get(windowsAtom);
  const nextWindows = windows.filter((win) => win.id !== windowId);
  const nextStackingOrder = get(windowStackingOrderAtom).filter((id) => id !== windowId);
  set(windowsAtom, nextWindows);
  set(windowStackingOrderAtom, nextStackingOrder);
  if (get(alwaysOnTopWindowIdsAtom).has(windowId)) {
    set(setWindowAlwaysOnTopAtom, { id: windowId, pinned: false });
  }

  if (get(activeWindowIdAtom) === windowId) {
    const nextWindowId = topmostOpenWindowId(nextWindows, get(visibleWindowStackingOrderAtom));
    if (nextWindowId) {
      raiseWindow(get, set, nextWindowId, true);
    } else {
      requestWindowFocus(get, set, null);
    }
  }
});

export const activateWindowAtom = atom(
  null,
  (get, set, request: { windowId: string; requestFocus?: boolean }) => {
    raiseWindow(get, set, request.windowId, request.requestFocus ?? false);
  },
);

export const minimizeWindowAtom = atom(null, (get, set, windowId: string) => {
  minimizeWindow(get, set, windowId);
});

export const taskbarWindowClickAtom = atom(null, (get, set, windowId: string) => {
  const target = get(windowsAtom).find((win) => win.id === windowId);
  if (!target) {
    return;
  }

  if (target.minimized || get(activeWindowIdAtom) !== windowId) {
    raiseWindow(get, set, windowId, true);
  } else {
    minimizeWindow(get, set, windowId);
  }
});
