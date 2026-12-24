import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { browserBookmarks, pageKey } from "./pages";
import type { Navigator } from "./useNavigator";

import styles from "./Navigator.module.scss";

const GAP = 2;
const MORE_WIDTH = 24;
const BAR_PADDING = 6;
const SAFETY = 2;

export function LinksBar({ nav }: { nav: Navigator }) {
  const { t } = useTranslation("content");
  const barRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(browserBookmarks.length);
  const [open, setOpen] = useState(false);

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
        total += items[index].offsetWidth + GAP;
        if (total > budget) return index;
      }
      return items.length;
    };

    const all = fit(available);
    const count = all === items.length ? all : fit(available - MORE_WIDTH - GAP);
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
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const visibleBookmarks = browserBookmarks.slice(0, visibleCount);
  const hiddenBookmarks = browserBookmarks.slice(visibleCount);

  return (
    <div className={styles.linksBar} ref={barRef}>
      <span className={styles.linksLabel} ref={labelRef}>
        {t("explorer.menu.bookmarks")}
      </span>

      <div className={styles.linksItems}>
        {visibleBookmarks.map((bookmark) => {
          return (
            <button
              key={pageKey(bookmark.page)}
              type="button"
              className={styles.linksItem}
              title={bookmark.descriptionKey ? t(bookmark.descriptionKey) : undefined}
              data-active={pageKey(nav.page) === pageKey(bookmark.page) ? "" : undefined}
              onClick={() => nav.navigate(bookmark.page)}
            >
              <img src="/icon/internet_document.ico" className={styles.smallIcon} alt="" />
              {bookmark.label}
            </button>
          );
        })}
      </div>

      {hiddenBookmarks.length > 0 && (
        <button
          type="button"
          className={styles.linksMore}
          aria-label={t("explorer.moreBookmarks", { count: hiddenBookmarks.length })}
          aria-expanded={open}
          data-open={open ? "" : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          »
        </button>
      )}

      {open && hiddenBookmarks.length > 0 && (
        <div className={styles.linksMenu} role="menu">
          {hiddenBookmarks.map((bookmark) => (
            <button
              key={pageKey(bookmark.page)}
              type="button"
              role="menuitem"
              className={styles.linksMenuItem}
              onClick={() => {
                setOpen(false);
                nav.navigate(bookmark.page);
              }}
            >
              <img src="/icon/internet_document.ico" className={styles.smallIcon} alt="" />
              {bookmark.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.linksMeasure} ref={measureRef} aria-hidden="true">
        {browserBookmarks.map((bookmark) => (
          <button
            key={pageKey(bookmark.page)}
            type="button"
            className={styles.linksItem}
            tabIndex={-1}
          >
            <img src="/icon/internet_document.ico" className={styles.smallIcon} alt="" />
            {bookmark.label}
          </button>
        ))}
      </div>
    </div>
  );
}
