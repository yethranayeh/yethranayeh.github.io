import { useEffect } from "react";
import { useSetAtom } from "jotai";

import { useWindowContext } from "@/components/windows/WindowContext";
import { windowTitlesAtom } from "@/stores/window.atom";

/**
 * Lets a window's content drive its title bar and taskbar entry.
 *
 * The window's `title` stays the fallback — a window that never calls
 * this keeps its translated title.
 */
export function useWindowTitle(title: string) {
  const { id: windowId } = useWindowContext();
  const setTitles = useSetAtom(windowTitlesAtom);

  useEffect(() => {
    setTitles((current) =>
      current[windowId] === title ? current : { ...current, [windowId]: title },
    );
  }, [setTitles, title, windowId]);

  useEffect(() => {
    return () => {
      setTitles((current) => {
        if (!(windowId in current)) return current;
        const next = { ...current };
        delete next[windowId];
        return next;
      });
    };
  }, [setTitles, windowId]);
}
