import { useEffect, useRef } from "react";
import { useAtom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import {
  activeWindowIdAtom,
  taskbarWindowClickAtom,
  windowsAtom,
  windowTitlesAtom,
} from "@/stores/window.atom";
import { useMediaQuery } from "@/hooks/useMediaQuery";

import { Flex } from "@/components/Styled";
import { TaskbarButton } from "./TaskbarButton";

import styles from "./WindowTabs.module.scss";

export function WindowTabs() {
  const { t } = useTranslation();
  const biggerThanSm = useMediaQuery("sm");
  const [windows] = useAtom(windowsAtom);
  const [activeWindowId] = useAtom(activeWindowIdAtom);
  const [titles] = useAtom(windowTitlesAtom);
  const handleTaskbarClick = useSetAtom(taskbarWindowClickAtom);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeWindow = windows.find((w) => w.id === activeWindowId);
  const activeTitle = activeWindow ? (titles[activeWindow.id] ?? t(activeWindow.title)) : "";

  useEffect(() => {
    if (biggerThanSm || !activeWindowId) return;
    const container = containerRef.current;
    if (!container) return;
    const activeButton = Array.from(
      container.querySelectorAll<HTMLElement>("[data-window-taskbar-id]"),
    ).find((button) => button.dataset.windowTaskbarId === activeWindowId);
    activeButton?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [activeWindowId, windows, biggerThanSm, titles, activeTitle]);

  return (
    <Flex ref={containerRef} className={styles.container}>
      {windows.map((w) => (
        <TaskbarButton
          key={w.id}
          windowId={w.id}
          onClick={() => handleTaskbarClick(w.id)}
          isActive={w.id === activeWindowId}
          iconSrc={w.id === activeWindowId ? (w.openIcon ?? w.icon) : w.icon}
          text={titles[w.id] ?? t(w.title)}
          showText={biggerThanSm || w.id === activeWindowId}
        />
      ))}
    </Flex>
  );
}
