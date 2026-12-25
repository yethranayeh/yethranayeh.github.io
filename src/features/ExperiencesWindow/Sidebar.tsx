import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { ScrollArea } from "@/components/windows/ScrollArea";

import { experiences } from "./experiences";
import { blogPage, homePage, pageKey, pageTitle, projectBookmarks } from "./pages";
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
    ...projectBookmarks.map((bookmark) => ({
      page: bookmark.page,
      label: bookmark.label,
      icon: "/icon/internet_document.ico",
    })),
    { page: blogPage, label: pageTitle(blogPage), icon: "/icon/internet_document.ico" },
    ...experiences.map((item) => ({
      page: { kind: "experience", slug: item.slug } as Page,
      label: item.title,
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
