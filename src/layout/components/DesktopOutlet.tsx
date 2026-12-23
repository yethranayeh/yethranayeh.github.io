import { useAtom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { atomBatIcon, desktopWindows, malwareIcon } from "@/config/desktop";
import { windows } from "@/config/windows";
import { addWindowAtom } from "@/stores/window.atom";
import { startMalwareAtom } from "@/features/Malware/state";

import DesktopIcon from "@/components/DesktopIcon";

import styles from "./DesktopOutlet.module.scss";

export default function DesktopOutlet() {
  const { t } = useTranslation();
  const [, addWindow] = useAtom(addWindowAtom);
  const startMalware = useSetAtom(startMalwareAtom);

  return (
    <div className={styles.iconGrid} data-desktop-icons="">
      {desktopWindows.map((key) => (
        <DesktopIcon
          key={key}
          id={windows[key].id}
          title={t(windows[key].title)}
          iconSrc={windows[key].icon}
          onOpen={() => addWindow(key)}
        />
      ))}
      <DesktopIcon
        id={atomBatIcon.id}
        title={t(atomBatIcon.title)}
        iconSrc={atomBatIcon.icon}
        onOpen={() =>
          addWindow({
            window: "terminal",
            props: { initialCommand: "splash", launchId: Date.now() },
          })
        }
      />
      <DesktopIcon
        id={malwareIcon.id}
        title={t(malwareIcon.title)}
        iconSrc={malwareIcon.icon}
        onOpen={startMalware}
        className={styles.malwareIcon}
      />
    </div>
  );
}
