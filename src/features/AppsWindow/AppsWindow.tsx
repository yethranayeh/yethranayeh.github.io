import { useTranslation } from "react-i18next";
import { Frame } from "react95-tailwind";
import { useAtom } from "jotai";

import { addWindowAtom } from "@/stores/window.atom";
import { programWindows, windows } from "@/config/windows";

import { App } from "./App";
import { AddressBar } from "@/components/windows/AddressBar";
import { useUserPath } from "@/hooks/useUserPath";

import styles from "./AppsWindow.module.scss";

export function AppsWindow() {
  const { t } = useTranslation("content");

  const address = useUserPath();

  const [_, addWindow] = useAtom(addWindowAtom);

  return (
    <>
      <AddressBar
        value={address}
        icon="/icon/folder_open.ico"
        aria-label={t("computer.location")}
      />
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
