import { useAtom, useSetAtom } from "jotai";
import { Suspense } from "react";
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
} from "@/stores/window.atom";

import { DraggableWindow } from "@/components/windows/DraggableWindow";
import { Loader } from "@/components/Loader";
import { getWindowHelpTextKey } from "@/config/windowHelp";

export function WindowsOutlet() {
  "use memo";
  const { t } = useTranslation();
  const [windows] = useAtom(windowsAtom);
  const [windowStackingOrder] = useAtom(visibleWindowStackingOrderAtom);
  const [activeWindowId] = useAtom(activeWindowIdAtom);
  const [focusRequest] = useAtom(windowFocusRequestAtom);
  const [titles] = useAtom(windowTitlesAtom);
  const closeWindow = useSetAtom(removeWindowAtom);
  const activateWindow = useSetAtom(activateWindowAtom);
  const minimizeWindow = useSetAtom(minimizeWindowAtom);
  const stackingRank = new Map(windowStackingOrder.map((windowId, index) => [windowId, index]));
  const stackedWindows = [...windows].sort(
    (left, right) => (stackingRank.get(left.id) ?? -1) - (stackingRank.get(right.id) ?? -1),
  );

  return (
    <>
      {stackedWindows.map((w) => {
        const isActive = w.id === activeWindowId;
        const Content = w.content;
        return (
          <DraggableWindow
            key={w.id}
            {...w.WindowProps}
            windowId={w.id}
            isActive={isActive}
            isMinimized={w.minimized}
            focusRequestVersion={focusRequest.windowId === w.id ? focusRequest.version : 0}
            onActivate={(requestFocus) => activateWindow({ windowId: w.id, requestFocus })}
            title={titles[w.id] ?? t(w.titleI18nKey)}
            helpText={t(w.helpTextI18nKey ?? getWindowHelpTextKey(w.id))}
            slotProps={{
              ...w.WindowProps?.slotProps,
              window: {
                ...w.WindowProps?.slotProps?.window,
              },
              minimizeButton: {
                onClick: () => minimizeWindow(w.id),
                ...w.WindowProps?.slotProps?.minimizeButton,
              },
              closeButton: {
                onClick: () => closeWindow(w.id),
                ...w.WindowProps?.slotProps?.closeButton,
              },
            }}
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
        );
      })}
    </>
  );
}
