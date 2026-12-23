import { useTranslation } from "react-i18next";
import { Frame } from "react95";
import { useAtom } from "jotai";

import { addWindowAtom } from "@/stores/window.atom";
import { programWindows, windows } from "@/config/windows";

import { App } from "./App";
import { WindowURL } from "@/components/windows/WindowURL";

import styles from "./AppsWindow.module.scss";

export function AppsWindow() {
  const { t } = useTranslation("content");

  const [_, addWindow] = useAtom(addWindowAtom);

  return (
    <>
      <WindowURL />
      <Frame as="section" variant="field" className={styles.frame}>
        {programWindows.map((key) => (
          <App
            key={key}
            name={t(windows[key].title)}
            iconSrc={windows[key].icon}
            onDoubleClick={() => addWindow(key)}
          />
        ))}
      </Frame>
    </>
  );
}
