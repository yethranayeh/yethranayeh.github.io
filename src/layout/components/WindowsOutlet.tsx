import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { Suspense, useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  activateWindowAtom,
  activeWindowIdAtom,
  minimizeWindowAtom,
  removeWindowAtom,
  windowsAtom,
  visibleWindowStackingOrderAtom,
  windowFocusRequestAtom,
  windowTitlesAtom,
  alwaysOnTopWindowIdsAtom,
  setWindowAlwaysOnTopAtom,
} from "@/stores/window.atom";

import { DraggableWindow } from "@/components/windows/DraggableWindow";
import { Loader } from "@/components/Loader";
import { windowComponents } from "@/config/windowContent";
import { WindowContext, type WindowContextValue } from "@/components/windows/WindowContext";

function WindowContextProvider({
  windowId,
  isActive,
  isMinimized,
  children,
}: {
  windowId: string;
  isActive: boolean;
  isMinimized: boolean;
  children: ReactNode;
}) {
  const minimizeWindow = useSetAtom(minimizeWindowAtom);
  const closeWindow = useSetAtom(removeWindowAtom);
  const activateWindow = useSetAtom(activateWindowAtom);
  const setPinned = useSetAtom(setWindowAlwaysOnTopAtom);
  const setTitles = useSetAtom(windowTitlesAtom);
  const isPinned = useAtomValue(alwaysOnTopWindowIdsAtom).has(windowId);
  const value = useMemo<WindowContextValue>(
    () => ({
      isActive,
      isMinimized,
      isPinned,
      minimize: () => minimizeWindow(windowId),
      close: () => closeWindow(windowId),
      activate: () => activateWindow({ windowId, requestFocus: true }),
      setPinned: (pinned) => setPinned({ id: windowId, pinned }),
      setTitle: (title) => setTitles((current) => ({ ...current, [windowId]: title })),
    }),
    [
      isActive,
      isMinimized,
      windowId,
      isPinned,
      minimizeWindow,
      closeWindow,
      activateWindow,
      setPinned,
      setTitles,
    ],
  );
  return <WindowContext.Provider value={value}>{children}</WindowContext.Provider>;
}

export function WindowsOutlet() {
  "use memo";
  const { t } = useTranslation();
  const [windows] = useAtom(windowsAtom);
  const [windowStackingOrder] = useAtom(visibleWindowStackingOrderAtom);
  const [activeWindowId] = useAtom(activeWindowIdAtom);
  const [focusRequest] = useAtom(windowFocusRequestAtom);
  const [titles] = useAtom(windowTitlesAtom);
  const activateWindow = useSetAtom(activateWindowAtom);
  const stackingRank = new Map(windowStackingOrder.map((windowId, index) => [windowId, index]));
  const stackedWindows = [...windows].sort(
    (left, right) => (stackingRank.get(left.id) ?? -1) - (stackingRank.get(right.id) ?? -1),
  );

  return (
    <>
      {stackedWindows.map((w) => {
        const isActive = w.id === activeWindowId;
        const Content = windowComponents[w.content];
        return (
          <WindowContextProvider
            key={w.id}
            windowId={w.id}
            isActive={isActive}
            isMinimized={w.minimized}
          >
            <DraggableWindow
              {...w.windowProps}
              chrome={w.chrome ?? "shell"}
              windowId={w.id}
              isActive={isActive}
              isMinimized={w.minimized}
              focusRequestVersion={focusRequest.windowId === w.id ? focusRequest.version : 0}
              onActivate={(requestFocus) => activateWindow({ windowId: w.id, requestFocus })}
              title={titles[w.id] ?? t(w.title)}
              helpText={w.help === false ? undefined : t(w.help ?? "content:windowHelp.generic")}
              minimizable={w.minimizable}
            >
              <Suspense fallback={<Loader />}>
                <Content
                  {...(w.contentProps ?? {})}
                  windowId={w.id}
                  isVisible={!w.minimized}
                  {...(w.id === "terminal" ? { isActive } : {})}
                />
              </Suspense>
            </DraggableWindow>
          </WindowContextProvider>
        );
      })}
    </>
  );
}
