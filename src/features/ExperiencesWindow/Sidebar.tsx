import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { ScrollArea } from "@/components/windows/ScrollArea";

import { favoritesPages } from "./favorites";
import { homePage, pageKey, pageTitle } from "./pages";
import type { Page } from "./pages";
import type { Navigator } from "./useNavigator";

import styles from "./Navigator.module.scss";

interface SidebarProps {
  nav: Navigator;
}

export function Sidebar({ nav }: SidebarProps) {
  const { t } = useTranslation("content");
  const paneRef = useRef<HTMLDivElement>(null);
  const rows: Array<{ page: Page; label: string; icon: string }> = [
    { page: homePage, label: t("explorer.homePage"), icon: "/icon/internet_explorer.ico" },
    ...favoritesPages.map((entry) => ({
      page: entry.page,
      label: pageTitle(entry.page),
      icon: "/icon/internet_document.ico",
    })),
  ];

  return (
    <ScrollArea target={paneRef} className={styles.indexArea}>
      <div ref={paneRef} className={styles.indexPane}>
        <div className={styles.indexList}>
          {rows.map((row) => (
            <button
              key={row.label}
              type="button"
              className={styles.indexRow}
              data-active={pageKey(nav.page) === pageKey(row.page) ? "" : undefined}
              onClick={() => nav.navigate(row.page)}
            >
              <img src={row.icon} className={styles.pageIcon} alt="" />
              <span>{row.label}</span>
            </button>
          ))}
        </div>
      </div>
    </ScrollArea>
  );
}
