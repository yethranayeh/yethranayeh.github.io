import { createContext, useContext, useLayoutEffect, useRef } from "react";

export type WindowContextValue = {
  id: string;
  /** New each time the window is opened with props, also while it is already open. */
  launch: number | undefined;
  isActive: boolean;
  isMinimized: boolean;
  isPinned: boolean;
  minimize: () => void;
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
