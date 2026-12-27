import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { projects } from "@/config/projects";
import { addWindowAtom } from "@/stores/window.atom";

import { browserBookmarks, pageKey, projectPage } from "./pages";
import { experiences } from "./experiences";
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
  | { kind: "folder"; key: "folder"; label: string; icon: string; children: Array<PageLink> };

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
  const folderRef = useRef<HTMLButtonElement>(null);

  const blogBookmark = browserBookmarks.find((bookmark) => bookmark.page.kind === "blog");
  const folderChildren: Array<PageLink> = experiences.map((item) => {
    const page: Page = { kind: "experience", slug: item.slug };
    return {
      key: pageKey(page),
      label: item.title,
      page,
      icon: LINK_ICON,
      descriptionKey: `explorer.blurbs.${item.slug}`,
    };
  });

  const entries: Array<BarEntry> = [
    ...projects.map((project): BarEntry => {
      const page = projectPage(project.id);
      return { kind: "page", key: pageKey(page), label: project.name, page, icon: LINK_ICON };
    }),
    { kind: "resume", key: "resume", label: t("introduction.menu.resume"), icon: RESUME_ICON },
    { kind: "divider", key: "divider" },
    ...(blogBookmark
      ? [
          {
            kind: "page" as const,
            key: pageKey(blogBookmark.page),
            label: blogBookmark.label,
            page: blogBookmark.page,
            icon: LINK_ICON,
            descriptionKey: blogBookmark.descriptionKey,
          },
        ]
      : []),
    {
      kind: "folder",
      key: "folder",
      label: t("explorer.home.experiences"),
      icon: FOLDER_ICON,
      children: folderChildren,
    },
  ];

  const [visibleCount, setVisibleCount] = useState(entries.length);
  const [open, setOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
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
    setFolderOpen((current) => (overflow ? false : current));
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
    if (!open && !folderOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!barRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setFolderOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setFolderOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, folderOpen]);

  const folderVisible = visibleCount >= entries.length;
  const visibleEntries = entries.slice(0, visibleCount);
  const hiddenEntries = entries.slice(visibleCount);
  const menuEntries: Array<MenuEntry> = hiddenEntries.flatMap((entry) => {
    if (entry.kind === "divider") return [];
    if (entry.kind === "folder") {
      return entry.children.map((child): MenuEntry => ({ kind: "page", ...child }));
    }
    return [entry];
  });

  const navigateTo = (page: Page) => {
    setOpen(false);
    setFolderOpen(false);
    nav.navigate(page);
  };

  const openResume = () => {
    setOpen(false);
    setFolderOpen(false);
    addWindow("resume");
  };

  const toggleFolder = () => {
    setOpen(false);
    if (folderOpen) {
      setFolderOpen(false);
      return;
    }
    const bar = barRef.current;
    const button = folderRef.current;
    if (bar && button) {
      const barRect = bar.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      setFolderLeft(buttonRect.left - barRect.left);
    }
    setFolderOpen(true);
  };

  const renderEntry = (entry: BarEntry, measuring: boolean) => {
    if (entry.kind === "divider") {
      return <span key={entry.key} className={styles.linksDivider} aria-hidden="true" />;
    }

    if (entry.kind === "folder") {
      return (
        <button
          key={entry.key}
          ref={measuring ? undefined : folderRef}
          type="button"
          className={styles.linksItem}
          tabIndex={measuring ? -1 : undefined}
          aria-haspopup={measuring ? undefined : "menu"}
          aria-expanded={measuring ? undefined : folderVisible && folderOpen}
          onClick={measuring ? undefined : toggleFolder}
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
            setFolderOpen(false);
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

      {folderOpen && folderVisible && (
        <div
          className={`${styles.linksMenu} ${styles.linksFolderMenu}`}
          role="menu"
          style={{ left: folderLeft }}
        >
          {folderChildren.map((child) => (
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
