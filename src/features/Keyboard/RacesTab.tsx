import type { CSSProperties, UIEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Table,
  TableBody,
  TableDataCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from "react95-tailwind";
import { useTranslation } from "react-i18next";

import { ScrollArea } from "@/components/windows/ScrollArea";
import { playButtonSound } from "@/utils/interactionSounds";
import { racesByDate } from "./data";
import { formatFullDate, formatNumber, formatPercent, formatSpeed } from "./format";
import styles from "./KeyboardProperties.module.scss";

type RaceSortColumn = "date" | "wpm" | "accuracy" | "place";

const ROW_HEIGHT = 24;
const OVERSCAN = 6;

export function RacesTab() {
  const { t, i18n } = useTranslation("content");
  const language = i18n.language;
  const [sort, setSort] = useState<{ column: RaceSortColumn; ascending: boolean }>({
    column: "date",
    ascending: false,
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(260);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const update = () => setViewportHeight(element.clientHeight || 260);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const sorted = useMemo(() => {
    const direction = sort.ascending ? 1 : -1;
    return [...racesByDate].sort((a, b) => {
      let compared = 0;
      switch (sort.column) {
        case "date":
          compared = Date.parse(a.date) - Date.parse(b.date);
          break;
        case "wpm":
          compared = a.wpm - b.wpm;
          break;
        case "accuracy":
          compared = a.accuracy - b.accuracy;
          break;
        case "place":
          compared = a.place - b.place || a.racers - b.racers;
          break;
      }
      if (compared !== 0) return compared * direction;
      return (
        Date.parse(b.date) - Date.parse(a.date) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
    });
  }, [sort]);

  const columns: { column: RaceSortColumn; label: string; numeric: boolean }[] = [
    { column: "date", label: t("keyboard.races.date"), numeric: false },
    { column: "wpm", label: t("keyboard.races.wpm"), numeric: true },
    { column: "accuracy", label: t("keyboard.races.accuracy"), numeric: true },
    { column: "place", label: t("keyboard.races.place"), numeric: true },
  ];

  function changeSort(column: RaceSortColumn) {
    playButtonSound();
    setSort((current) =>
      current.column === column
        ? { column, ascending: !current.ascending }
        : { column, ascending: true },
    );
    setScrollTop(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    setScrollTop(event.currentTarget.scrollTop);
  }

  if (sorted.length === 0) {
    return <p className={styles.empty}>{t("keyboard.races.empty")}</p>;
  }

  const total = sorted.length;
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(
    total,
    Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN,
  );
  const visible = sorted.slice(start, end);
  const topSpacer = start * ROW_HEIGHT;
  const bottomSpacer = Math.max(0, (total - end) * ROW_HEIGHT);

  return (
    <div
      className={styles.racesTab}
      style={{ "--race-row-height": `${ROW_HEIGHT}px` } as CSSProperties}
    >
      <ScrollArea target={scrollRef} className={styles.tableArea}>
        <div ref={scrollRef} className={styles.tableScroll} onScroll={handleScroll}>
          <Table className={styles.racesTable}>
            <caption className={styles.srOnly}>
              {t("keyboard.races.caption", { races: formatNumber(language, total) })}
            </caption>
            <TableHead>
              <TableRow className={styles.headRow}>
                {columns.map(({ column, label, numeric }) => {
                  const active = sort.column === column;
                  return (
                    <TableHeadCell
                      key={column}
                      className={`${styles.headCell}${numeric ? ` ${styles.numericCell}` : ""}`}
                      sort={active ? (sort.ascending ? "asc" : "desc") : undefined}
                      title={t("keyboard.races.sortBy", { column: label })}
                      onClick={() => changeSort(column)}
                    >
                      <span>{label}</span>
                      {active && <span aria-hidden="true">{sort.ascending ? "▲" : "▼"}</span>}
                    </TableHeadCell>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {topSpacer > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={4} style={{ height: topSpacer, padding: 0, border: 0 }} />
                </tr>
              )}
              {visible.map((race) => (
                <TableRow key={race.id} className={styles.raceRow}>
                  <TableDataCell className={`${styles.raceCell} ${styles.dateCell}`}>
                    {formatFullDate(race.date)}
                  </TableDataCell>
                  <TableDataCell className={`${styles.raceCell} ${styles.numericCell}`}>
                    {formatSpeed(language, race.wpm)}
                  </TableDataCell>
                  <TableDataCell className={`${styles.raceCell} ${styles.numericCell}`}>
                    {formatPercent(language, race.accuracy)}
                  </TableDataCell>
                  <TableDataCell className={`${styles.raceCell} ${styles.numericCell}`}>
                    {t("keyboard.races.placing", {
                      place: formatNumber(language, race.place),
                      racers: formatNumber(language, race.racers),
                    })}
                  </TableDataCell>
                </TableRow>
              ))}
              {bottomSpacer > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={4} style={{ height: bottomSpacer, padding: 0, border: 0 }} />
                </tr>
              )}
            </TableBody>
          </Table>
        </div>
      </ScrollArea>
    </div>
  );
}
