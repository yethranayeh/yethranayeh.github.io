import { useState } from "react";
import { Tab, TabBody, Tabs } from "react95-tailwind";
import { useTranslation } from "react-i18next";

import { Anchor } from "@/components/Anchor";
import { WindowFooter } from "@/components/windows/WindowFooter";
import { typeracerData } from "./data";
import { formatShortDate } from "./format";
import { HistoryTab } from "./HistoryTab";
import { RacesTab } from "./RacesTab";
import { SpeedTab } from "./SpeedTab";
import styles from "./KeyboardProperties.module.scss";

type KeyboardTab = "speed" | "history" | "races";

const tabs: readonly KeyboardTab[] = ["speed", "history", "races"];

export function KeyboardProperties() {
  const { t } = useTranslation("content");
  const [tab, setTab] = useState<KeyboardTab>("speed");
  const profileUrl = `https://data.typeracer.com/pit/profile?user=${encodeURIComponent(
    typeracerData.profile.username,
  )}`;
  const syncDate = formatShortDate(typeracerData.syncedAt);

  return (
    <div className={styles.keyboard}>
      <div className={styles.content}>
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as KeyboardTab)}
          aria-label={t("keyboard.tabs.label")}
          className={styles.tabs}
        >
          {tabs.map((name) => (
            <Tab
              key={name}
              value={name}
              selected={tab === name}
              id={`keyboard-tab-${name}`}
              aria-controls={`keyboard-panel-${name}`}
            >
              {t(`keyboard.tabs.${name}`)}
            </Tab>
          ))}
        </Tabs>
        <TabBody
          className={styles.tabBody}
          id={`keyboard-panel-${tab}`}
          aria-labelledby={`keyboard-tab-${tab}`}
        >
          {tab === "speed" && <SpeedTab />}
          {tab === "history" && <HistoryTab />}
          {tab === "races" && <RacesTab />}
        </TabBody>
      </div>
      <WindowFooter>
        <span>{t("keyboard.footer.asOf", { date: syncDate })}</span>
        <Anchor
          className={`readable ${styles.profileLink}`}
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("keyboard.footer.profile")}
        </Anchor>
      </WindowFooter>
    </div>
  );
}
