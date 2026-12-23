import type { ComponentType, LazyExoticComponent } from "react";
import type { DraggableWindowProps } from "@/components/windows/DraggableWindow";
import type { Getter, Setter } from "jotai";

import { atom } from "jotai";
import { projectsWindow } from "@/config/desktop";

/** An i18n key with its namespace, so every caller resolves it to the same text. */
export type TextKey = `${"general" | "menu" | "content"}:${string}`;

export type AppWindow = {
  id: string;
  title: TextKey;
  minimized: boolean;
  icon: string;
  openIcon?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  content: LazyExoticComponent<ComponentType<any>>;
  contentProps?: Record<string, unknown>;
  /** Text behind the ? button. Defaults to the generic help. */
  help?: TextKey;
  chrome?: "shell" | "app";
  windowProps?: Omit<DraggableWindowProps, "chrome" | "title">;
};

export const windowsAtom = atom<Array<AppWindow>>([projectsWindow]);
export const windowStackingOrderAtom = atom<Array<string>>([projectsWindow.id]);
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
export const activeWindowIdAtom = atom<string | null>(projectsWindow.id);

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

  if (get(activeWindowIdAtom) === windowId) {
    const nextWindowId = topmostOpenWindowId(nextWindows, get(visibleWindowStackingOrderAtom));
    if (nextWindowId) {
      raiseWindow(get, set, nextWindowId, true);
    } else {
      requestWindowFocus(get, set, null);
    }
  }
}

export const addWindowAtom = atom(null, (get, set, newWindow: AppWindow) => {
  const windows = get(windowsAtom);

  const existing = windows.find((win) => win.id === newWindow.id);
  const openedWindow = existing
    ? {
        ...existing,
        minimized: false,
        contentProps: newWindow.contentProps ?? existing.contentProps,
      }
    : newWindow;

  set(
    windowsAtom,
    existing
      ? windows.map((win) => (win.id === newWindow.id ? openedWindow : win))
      : [...windows, openedWindow],
  );
  raiseWindow(get, set, newWindow.id, true);
});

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
