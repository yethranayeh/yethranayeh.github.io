import { createContext, useCallback, useContext, useLayoutEffect, useRef } from "react";
import { useSetAtom } from "jotai";

import { registerCloseCheck, removeWindowAtom } from "@/stores/window.atom";

export type WindowContextValue = {
  id: string;
  /** New each time the window is opened with props, also while it is already open. */
  launch: number | undefined;
  isActive: boolean;
  isMinimized: boolean;
  isPinned: boolean;
  minimize: () => void;
  /** Closes the window, unless its content asks first (`useCloseCheck`). */
  close: () => void;
  activate: () => void;
  setPinned: (pinned: boolean) => void;
};

export const WindowContext = createContext<WindowContextValue | null>(null);

export function useWindowContext() {
  const context = useContext(WindowContext);
  if (!context) {
    throw new Error("useWindowContext must be used within a window");
  }
  return context;
}

/**
 * Runs `onLaunch` once for every time the window was opened with props, starting with the one that
 * mounted it. While `ready` is false the launch waits.
 *
 * A layout effect, because the browser window has to push its history entry within the click.
 */
export function useLaunchRequest(onLaunch: (launch: number) => void, ready = true) {
  const { launch } = useWindowContext();
  const handled = useRef<number | undefined>(undefined);

  // No dependency list: each render brings a new `onLaunch`, and `handled` stops repeats.
  useLayoutEffect(() => {
    if (!ready || launch === undefined || launch === handled.current) {
      return;
    }
    handled.current = launch;
    onLaunch(launch);
  });
}

/**
 * Asks the content each time something wants to close its window: the title bar, a menu item or any
 * other caller. Return false to keep the window open, for example to show a question. The returned
 * function closes the window without asking.
 */
export function useCloseCheck(mayClose: () => boolean) {
  const { id } = useWindowContext();
  const removeWindow = useSetAtom(removeWindowAtom);
  const latest = useRef(mayClose);

  useLayoutEffect(() => {
    latest.current = mayClose;
  });
  useLayoutEffect(() => registerCloseCheck(id, () => latest.current()), [id]);

  return useCallback(() => removeWindow(id), [removeWindow, id]);
}
