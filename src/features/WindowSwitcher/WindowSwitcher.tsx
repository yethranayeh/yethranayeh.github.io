import type { CSSProperties } from "react";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAtomValue, useStore } from "jotai";
import { useTranslation } from "react-i18next";

import { malwareAtom } from "@/features/Malware/state";
import { isScreensaverActiveAtom } from "@/stores/screensaver.atom";
import {
  activateWindowAtom,
  activeWindowIdAtom,
  alwaysOnTopWindowIdsAtom,
  windowsAtom,
  windowStackingOrderAtom,
  windowTitlesAtom,
} from "@/stores/window.atom";

import {
  cycleSwitchIndex,
  initialSwitchIndex,
  isSwitchChord,
  maxSwitchColumns,
  switcherOrder,
  type SwitchDirection,
} from "./switchOrder";

import styles from "./WindowSwitcher.module.scss";

type SwitchSession = {
  /** Window ids in display order, fixed while the chord is held. */
  order: string[];
  selectedIndex: number;
  /** The active window when the chord began. */
  activeId: string | null;
  /** Where focus returns if the switch is cancelled. */
  returnFocus: HTMLElement | null;
};

const OPTION_ID_PREFIX = "window-switcher-option-";
const INSTRUCTIONS_ID = "window-switcher-instructions";

function isAltKey(event: KeyboardEvent) {
  return event.key === "Alt" || event.code === "AltLeft" || event.code === "AltRight";
}

function isAvailable(store: ReturnType<typeof useStore>) {
  return !store.get(isScreensaverActiveAtom) && store.get(malwareAtom).phase === "idle";
}

function focusIfPossible(element: HTMLElement | null) {
  if (element?.isConnected && typeof element.focus === "function") {
    element.focus({ preventScroll: true });
  }
}

/**
 * Windows 95-style window switcher. The browser cannot claim the OS-owned Alt+Tab chord, so the
 * desktop uses the closest free stand-in: hold Alt, tap Q (Shift+Q goes back), release Alt to switch,
 * Escape cancels. While the chord is held the panel is the only thing that receives keyboard input.
 */
export function WindowSwitcher() {
  const { t } = useTranslation();
  const store = useStore();
  const windows = useAtomValue(windowsAtom);
  const titles = useAtomValue(windowTitlesAtom);
  const screensaverActive = useAtomValue(isScreensaverActiveAtom);
  const malwareRunning = useAtomValue(malwareAtom).phase !== "idle";
  const available = !screensaverActive && !malwareRunning;

  const [session, setSession] = useState<SwitchSession | null>(null);
  const sessionRef = useRef<SwitchSession | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [maxColumns, setMaxColumns] = useState(() => maxSwitchColumns(window.innerWidth));

  const applySession = useCallback((next: SwitchSession | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const finishSession = useCallback(
    (restoreFocus: boolean) => {
      const current = sessionRef.current;
      if (!current) return null;
      applySession(null);
      if (restoreFocus) focusIfPossible(current.returnFocus);
      return current;
    },
    [applySession],
  );

  const cancelSession = useCallback(() => {
    finishSession(true);
  }, [finishSession]);

  const cycleSession = useCallback(
    (direction: SwitchDirection) => {
      const current = sessionRef.current;
      if (!current) return;
      const selectedIndex = cycleSwitchIndex(
        current.selectedIndex,
        current.order.length,
        direction,
      );
      if (selectedIndex === -1 || selectedIndex === current.selectedIndex) return;
      applySession({ ...current, selectedIndex });
    },
    [applySession],
  );

  const commitSession = useCallback(() => {
    const current = finishSession(false);
    if (!current) return;

    const targetId = current.order[current.selectedIndex];
    const target = store.get(windowsAtom).find((win) => win.id === targetId);
    if (!targetId || !target) return;

    if (targetId === current.activeId && !target.minimized) {
      focusIfPossible(current.returnFocus);
      return;
    }
    store.set(activateWindowAtom, { windowId: targetId, requestFocus: true });
  }, [finishSession, store]);

  const openSession = useCallback(
    (direction: SwitchDirection) => {
      const currentWindows = store.get(windowsAtom);
      if (currentWindows.length === 0) return;

      const order = switcherOrder(
        currentWindows,
        store.get(windowStackingOrderAtom),
        store.get(alwaysOnTopWindowIdsAtom),
      );
      if (order.length === 0) return;

      const activeId = store.get(activeWindowIdAtom);
      const returnFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      applySession({
        order,
        selectedIndex: initialSwitchIndex(order, activeId, direction),
        activeId,
        returnFocus,
      });
    },
    [applySession, store],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.isComposing) return;

      if (sessionRef.current) {
        // The switcher owns the keyboard until Alt is released or Escape cancels, so terminal keys,
        // editor shortcuts and Clippy's typing listeners do not see the chord.
        event.preventDefault();
        event.stopPropagation();
        if (event.code === "KeyQ" && !event.ctrlKey && !event.metaKey) {
          cycleSession(event.shiftKey ? -1 : 1);
        } else if (event.key === "Escape" && !event.repeat) {
          cancelSession();
        }
        return;
      }

      if (!isSwitchChord(event)) return;
      if (!isAvailable(store)) return;

      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      openSession(event.shiftKey ? -1 : 1);
    },
    [cancelSession, cycleSession, openSession, store],
  );

  const handleKeyUp = useCallback(
    (event: KeyboardEvent) => {
      if (!sessionRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (isAltKey(event)) commitSession();
    },
    [commitSession],
  );

  const handleWindowBlur = useCallback(() => {
    finishSession(false);
  }, [finishSession]);

  const handleVisibilityChange = useCallback(() => {
    if (document.hidden) finishSession(false);
  }, [finishSession]);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [handleKeyDown, handleKeyUp, handleWindowBlur, handleVisibilityChange]);

  useEffect(() => {
    if (!available) finishSession(false);
  }, [available, finishSession]);

  useEffect(() => {
    const current = sessionRef.current;
    if (!current) return;
    const openIds = new Set(windows.map((win) => win.id));
    if (current.order.some((id) => !openIds.has(id))) finishSession(false);
  }, [windows, finishSession]);

  useEffect(() => {
    const handleResize = () => setMaxColumns(maxSwitchColumns(window.innerWidth));
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const panelSession = available && session && session.order.length > 1 ? session : null;
  const panelOpen = panelSession !== null;
  const selectedId = panelSession?.order[panelSession.selectedIndex] ?? null;

  useEffect(() => {
    if (!panelOpen) return;
    listRef.current?.focus({ preventScroll: true });
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen || !selectedId) return;
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [maxColumns, panelOpen, selectedId]);

  if (!panelSession) return null;

  const items = panelSession.order.flatMap((id) => {
    const win = windows.find((candidate) => candidate.id === id);
    if (!win) return [];
    return [
      {
        id,
        title: titles[id] ?? t(win.title),
        iconSrc: id === panelSession.activeId ? (win.openIcon ?? win.icon) : win.icon,
      },
    ];
  });
  if (items.length !== panelSession.order.length) return null;

  const selected = items[panelSession.selectedIndex];
  if (!selected) return null;

  const columns = Math.min(items.length, maxColumns);
  const gridStyle = { "--cols": columns } as CSSProperties;

  return createPortal(
    <div
      className={styles.overlay}
      onClick={(event) => {
        if (event.target === event.currentTarget) cancelSession();
      }}
    >
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={t("content:windowSwitcher.label")}
        aria-describedby={INSTRUCTIONS_ID}
      >
        <div
          ref={listRef}
          className={styles.grid}
          style={gridStyle}
          role="listbox"
          aria-label={t("content:windowSwitcher.listLabel")}
          aria-activedescendant={`${OPTION_ID_PREFIX}${panelSession.selectedIndex}`}
          tabIndex={-1}
        >
          {items.map((item, index) => {
            const isSelected = index === panelSession.selectedIndex;
            return (
              <div
                key={item.id}
                id={`${OPTION_ID_PREFIX}${index}`}
                className={styles.cell}
                role="option"
                aria-selected={isSelected}
                aria-label={item.title}
                data-selected={isSelected ? "" : undefined}
              >
                <img src={item.iconSrc} alt="" width={32} height={32} draggable={false} />
              </div>
            );
          })}
        </div>
        <div className={styles.caption} aria-hidden="true">
          {selected.title}
        </div>
        <p id={INSTRUCTIONS_ID} className={styles.srOnly}>
          {t("content:windowSwitcher.instructions")}
        </p>
      </div>
    </div>,
    document.body,
  );
}
