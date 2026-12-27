import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { addWindowAtom } from "@/stores/window.atom";

import {
  favoritesRoot,
  linksBarEntries,
  linksFolderOf,
  type FavoritePageEntry,
} from "./favorites";
import { pageKey } from "./pages";
import type { Page } from "./pages";
import type { Navigator } from "./useNavigator";

import styles from "./Navigator.module.scss";

const GAP = 2;
const MORE_WIDTH = 24;
const BAR_PADDING = 6;
const SAFETY = 2;

const LINK_ICON = "/icon/internet_document.ico";
const RESUME_ICON = "/icon/user_card.ico";
const FOLDER_ICON = "/icon/folder_favorites.ico";

type PageLink = {
  key: string;
  label: string;
  page: Page;
  icon: string;
  descriptionKey?: string;
};

type BarEntry =
  | {
      kind: "page";
      key: string;
      label: string;
      page: Page;
      icon: string;
      descriptionKey?: string;
    }
  | { kind: "resume"; key: "resume"; label: string; icon: string }
  | { kind: "divider"; key: "divider" }
  | { kind: "folder"; key: string; label: string; icon: string; children: Array<PageLink> };

type MenuEntry =
  | {
      kind: "page";
      key: string;
      label: string;
      page: Page;
      icon: string;
      descriptionKey?: string;
    }
  | { kind: "resume"; key: "resume"; label: string; icon: string };

const toPageLink = (entry: FavoritePageEntry): PageLink => ({
  key: pageKey(entry.page),
  label: entry.label,
  page: entry.page,
  icon: LINK_ICON,
  descriptionKey: entry.descriptionKey,
});

const linksEntries: Array<BarEntry> = linksBarEntries(linksFolderOf(favoritesRoot)).map(
  (entry): BarEntry =>
    entry.kind === "page"
      ? {
          kind: "page",
          key: pageKey(entry.page),
          label: entry.label,
          page: entry.page,
          icon: LINK_ICON,
          descriptionKey: entry.descriptionKey,
        }
      : {
          kind: "folder",
          key: `folder:${entry.label}`,
          label: entry.label,
          icon: FOLDER_ICON,
          children: entry.items.map(toPageLink),
        },
);

const outerWidth = (element: HTMLElement) => {
  const style = window.getComputedStyle(element);
  return (
    element.offsetWidth +
    (Number.parseFloat(style.marginLeft) || 0) +
    (Number.parseFloat(style.marginRight) || 0)
  );
};

export function LinksBar({ nav }: { nav: Navigator }) {
  const { t } = useTranslation("content");
  const addWindow = useSetAtom(addWindowAtom);
  const barRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);

  const entries: Array<BarEntry> = [
    ...linksEntries,
    { kind: "divider", key: "divider" },
    { kind: "resume", key: "resume", label: t("introduction.menu.resume"), icon: RESUME_ICON },
  ];

  const [visibleCount, setVisibleCount] = useState(entries.length);
  const [open, setOpen] = useState(false);
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const [folderLeft, setFolderLeft] = useState(0);

  const measure = useCallback(() => {
    const bar = barRef.current;
    const row = measureRef.current;
    const label = labelRef.current;
    if (!bar || !row || !label) return;

    const items = Array.from(row.children) as Array<HTMLElement>;
    const available = bar.clientWidth - label.offsetWidth - BAR_PADDING - SAFETY;

    const fit = (budget: number) => {
      let total = 0;
      for (let index = 0; index < items.length; index += 1) {
        total += outerWidth(items[index]) + GAP;
        if (total > budget) return index;
      }
      return items.length;
    };

    const all = fit(available);
    let count = all === items.length ? all : fit(available - MORE_WIDTH - GAP);
    if (count < items.length) {
      while (count > 0 && items[count - 1].classList.contains(styles.linksDivider)) {
        count -= 1;
      }
    }

    const overflow = count < items.length;
    setOpen((current) => (overflow ? current : false));
    setVisibleCount((current) => (current === count ? current : count));
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    document.fonts?.ready.then(measure).catch(() => {});

    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!open && openFolder === null) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!barRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setOpenFolder(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setOpenFolder(null);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, openFolder]);

  const visibleEntries = entries.slice(0, visibleCount);
  const hiddenEntries = entries.slice(visibleCount);
  const openFolderEntry =
    openFolder === null
      ? undefined
      : visibleEntries.find(
          (entry): entry is Extract<BarEntry, { kind: "folder" }> =>
            entry.kind === "folder" && entry.label === openFolder,
        );
  const menuEntries: Array<MenuEntry> = hiddenEntries.flatMap((entry) => {
    if (entry.kind === "divider") return [];
    if (entry.kind === "folder") {
      return entry.children.map((child): MenuEntry => ({ kind: "page", ...child }));
    }
    return [entry];
  });

  const navigateTo = (page: Page) => {
    setOpen(false);
    setOpenFolder(null);
    nav.navigate(page);
  };

  const openResume = () => {
    setOpen(false);
    setOpenFolder(null);
    addWindow("resume");
  };

  const toggleFolder = (label: string, button: HTMLButtonElement) => {
    setOpen(false);
    if (openFolder === label) {
      setOpenFolder(null);
      return;
    }
    const bar = barRef.current;
    if (bar) {
      const barRect = bar.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      setFolderLeft(buttonRect.left - barRect.left);
    }
    setOpenFolder(label);
  };

  const renderEntry = (entry: BarEntry, measuring: boolean) => {
    if (entry.kind === "divider") {
      return <span key={entry.key} className={styles.linksDivider} aria-hidden="true" />;
    }

    if (entry.kind === "folder") {
      return (
        <button
          key={entry.key}
          type="button"
          className={styles.linksItem}
          tabIndex={measuring ? -1 : undefined}
          aria-haspopup={measuring ? undefined : "menu"}
          aria-expanded={measuring ? undefined : openFolder === entry.label}
          onClick={
            measuring ? undefined : (event) => toggleFolder(entry.label, event.currentTarget)
          }
        >
          <img src={entry.icon} className={styles.smallIcon} alt="" />
          {entry.label}
          <span aria-hidden="true">▾</span>
        </button>
      );
    }

    if (entry.kind === "resume") {
      return (
        <button
          key={entry.key}
          type="button"
          className={styles.linksItem}
          tabIndex={measuring ? -1 : undefined}
          onClick={measuring ? undefined : openResume}
        >
          <img src={entry.icon} className={styles.smallIcon} alt="" />
          {entry.label}
        </button>
      );
    }

    return (
      <button
        key={entry.key}
        type="button"
        className={styles.linksItem}
        tabIndex={measuring ? -1 : undefined}
        title={measuring || !entry.descriptionKey ? undefined : t(entry.descriptionKey)}
        data-active={!measuring && pageKey(nav.page) === pageKey(entry.page) ? "" : undefined}
        onClick={measuring ? undefined : () => navigateTo(entry.page)}
      >
        <img src={entry.icon} className={styles.smallIcon} alt="" />
        {entry.label}
      </button>
    );
  };

  return (
    <div className={styles.linksBar} ref={barRef}>
      <span className={styles.linksLabel} ref={labelRef}>
        {t("explorer.links")}
      </span>

      <div className={styles.linksItems}>
        {visibleEntries.map((entry) => renderEntry(entry, false))}
      </div>

      {hiddenEntries.length > 0 && (
        <button
          type="button"
          className={styles.linksMore}
          aria-label={t("explorer.moreLinks", { count: menuEntries.length })}
          aria-expanded={open}
          data-open={open ? "" : undefined}
          onClick={() => {
            setOpenFolder(null);
            setOpen((value) => !value);
          }}
        >
          »
        </button>
      )}

      {open && menuEntries.length > 0 && (
        <div className={styles.linksMenu} role="menu">
          {menuEntries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="menuitem"
              className={styles.linksMenuItem}
              title={
                entry.kind === "page" && entry.descriptionKey ? t(entry.descriptionKey) : undefined
              }
              data-active={
                entry.kind === "page" && pageKey(nav.page) === pageKey(entry.page) ? "" : undefined
              }
              onClick={() => {
                if (entry.kind === "resume") {
                  openResume();
                  return;
                }
                navigateTo(entry.page);
              }}
            >
              <img src={entry.icon} className={styles.smallIcon} alt="" />
              {entry.label}
            </button>
          ))}
        </div>
      )}

      {openFolderEntry && (
        <div
          className={`${styles.linksMenu} ${styles.linksFolderMenu}`}
          role="menu"
          style={{ left: folderLeft }}
        >
          {openFolderEntry.children.map((child) => (
            <button
              key={child.key}
              type="button"
              role="menuitem"
              className={styles.linksMenuItem}
              title={child.descriptionKey ? t(child.descriptionKey) : undefined}
              data-active={pageKey(nav.page) === pageKey(child.page) ? "" : undefined}
              onClick={() => navigateTo(child.page)}
            >
              <img src={child.icon} className={styles.smallIcon} alt="" />
              {child.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.linksMeasure} ref={measureRef} aria-hidden="true">
        {entries.map((entry) => renderEntry(entry, true))}
      </div>
    </div>
  );
}
