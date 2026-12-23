import { useAtom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { terminalWindow } from "@/config/desktop";
import { atomBatIcon, desktopApps, malwareIcon } from "@/config/windowRegistry";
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
      {desktopApps.map((app) => (
        <DesktopIcon
          key={app.id}
          id={app.id}
          title={t(app.title)}
          iconSrc={app.icon}
          onOpen={() => addWindow(app)}
        />
      ))}
      <DesktopIcon
        id={atomBatIcon.id}
        title={t(atomBatIcon.title)}
        iconSrc={atomBatIcon.icon}
        onOpen={() =>
          addWindow({
            ...terminalWindow,
            contentProps: { initialCommand: "splash", launchId: Date.now() },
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
