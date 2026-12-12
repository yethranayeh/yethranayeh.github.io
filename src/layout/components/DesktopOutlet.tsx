import { useAtom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { desktopApps, malwareIcon } from "@/config/windowRegistry";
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
          title={t(app.titleI18nKey)}
          iconSrc={app.iconSrc}
          onOpen={() => addWindow(app)}
        />
      ))}
      <DesktopIcon
        id={malwareIcon.id}
        title={t(malwareIcon.titleI18nKey)}
        iconSrc={malwareIcon.iconSrc}
        boxWidth={96}
        boxHeight={86}
        onOpen={startMalware}
        className={styles.malwareIcon}
      />
    </div>
  );
}
