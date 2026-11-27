import { useAtom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import {
  activeWindowIdAtom,
  taskbarWindowClickAtom,
  windowsAtom,
  windowTitlesAtom,
} from "@/stores/window.atom";

import { Flex } from "@/components/Styled";
import { TaskbarButton } from "./TaskbarButton";

import styles from "./WindowTabs.module.scss";

export function WindowTabs() {
  const { t } = useTranslation();
  const [windows] = useAtom(windowsAtom);
  const [activeWindowId] = useAtom(activeWindowIdAtom);
  const [titles] = useAtom(windowTitlesAtom);
  const handleTaskbarClick = useSetAtom(taskbarWindowClickAtom);

  return (
    <Flex className={styles.container}>
      {windows.map((w) => (
        <TaskbarButton
          key={w.id}
          windowId={w.id}
          onClick={() => handleTaskbarClick(w.id)}
          isActive={w.id === activeWindowId}
          iconSrc={w.id === activeWindowId ? (w.openWindowIconSrc ?? w.iconSrc) : w.iconSrc}
          text={titles[w.id] ?? t(w.titleI18nKey)}
        />
      ))}
    </Flex>
  );
}
