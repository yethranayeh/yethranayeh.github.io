import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AudioButton } from "@/components/AudioButton";
import { ScrollArea } from "@/components/windows/ScrollArea";
import {
  histogramBuckets,
  historyWindow,
  racesByDate,
  rollingAverages,
  type HistogramBucket,
  type HistoryRange,
  type TyperacerRace,
} from "./data";
import {
  formatChartTick,
  formatFullDate,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatSpeed,
} from "./format";
import styles from "./KeyboardProperties.module.scss";

const TIME_HEIGHT = 205;
const HISTOGRAM_HEIGHT = 155;
const PLOT_BG = "#000000";
const GRID = "#004400";
const AXIS = "#007700";
const LABEL = "#00c000";
const DATA_LINE = "#00e000";
const DATA_POINT = "#00ff00";

const rollingAll = rollingAverages(racesByDate);

interface RaceGeometry {
  count: number;
  left: number;
  right: number;
  xLeft: number;
  xRight: number;
  top: number;
  bottom: number;
  yMin: number;
  yMax: number;
}

function xForIndex(index: number, geometry: RaceGeometry): number {
  if (geometry.count <= 1) return (geometry.xLeft + geometry.xRight) / 2;
  return geometry.xLeft + (index / (geometry.count - 1)) * (geometry.xRight - geometry.xLeft);
}

function yForValue(value: number, geometry: RaceGeometry): number {
  const ratio = (value - geometry.yMin) / (geometry.yMax - geometry.yMin);
  return geometry.bottom - ratio * (geometry.bottom - geometry.top);
}

function useMeasuredWidth(fallback = 360) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      setWidth(Math.max(1, Math.round(element.getBoundingClientRect().width)));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function prepareCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  return context;
}

function WpmTimeChart({
  races,
  rolling,
}: {
  races: readonly TyperacerRace[];
  rolling: readonly number[];
}) {
  const { t, i18n } = useTranslation("content");
  const language = i18n.language;
  const [wrapperRef, width] = useMeasuredWidth();
  const baseRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const geometryRef = useRef<RaceGeometry | null>(null);
  const [activeIndex, setActiveIndex] = useState(Math.max(0, races.length - 1));

  const times = useMemo(() => races.map((race) => Date.parse(race.date)), [races]);

  const summaryText = useMemo(() => {
    if (races.length === 0) return "";
    const wpms = races.map((race) => race.wpm);
    const best = Math.max(...wpms);
    const mean = wpms.reduce((sum, wpm) => sum + wpm, 0) / wpms.length;
    return t("keyboard.history.summaryTime", {
      races: formatNumber(language, races.length),
      first: formatShortDate(races[0].date),
      last: formatShortDate(races[races.length - 1].date),
      best: formatSpeed(language, best),
      average: formatSpeed(language, mean),
    });
  }, [races, t, language]);

  useEffect(() => {
    const canvas = baseRef.current;
    if (!canvas || width <= 0 || races.length === 0) return;
    const context = prepareCanvas(canvas, width, TIME_HEIGHT);
    if (!context) return;

    context.fillStyle = PLOT_BG;
    context.fillRect(0, 0, width, TIME_HEIGHT);

    const left = 46;
    const right = Math.max(left + 20, width - 10);
    const top = 10;
    const bottom = TIME_HEIGHT - 32;
    const plotWidth = right - left;
    const xPadding = Math.min(8, plotWidth * 0.1);
    const xLeft = left + xPadding;
    const xRight = right - xPadding;

    const values = [...races.map((race) => race.wpm), ...rolling];
    let minValue = Math.min(...values);
    let maxValue = Math.max(...values);
    if (minValue === maxValue) {
      minValue -= 5;
      maxValue += 5;
    }
    const span = maxValue - minValue;
    const tickStep = span <= 15 ? 5 : span <= 40 ? 10 : span <= 100 ? 20 : 50;
    const yMin = Math.max(0, Math.floor(minValue / tickStep) * tickStep);
    let yMax = Math.ceil(maxValue / tickStep) * tickStep;
    if (yMax === yMin) yMax = yMin + tickStep;
    const yTicks: number[] = [];
    for (let value = yMin; value <= yMax + 1e-9; value += tickStep) yTicks.push(value);

    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    const timeSpan = maxTime - minTime;
    const geometry: RaceGeometry = {
      count: races.length,
      left,
      right,
      xLeft,
      xRight,
      top,
      bottom,
      yMin,
      yMax,
    };
    geometryRef.current = geometry;

    const fontFamily = getComputedStyle(canvas).fontFamily || "sans-serif";
    context.font = `11px ${fontFamily}`;

    const tickCount = plotWidth < 250 ? 3 : 4;
    const candidateIndices: number[] = [];
    if (races.length === 1) {
      candidateIndices.push(0);
    } else {
      const maxTicks = Math.min(tickCount, races.length);
      for (let index = 0; index < maxTicks; index++) {
        candidateIndices.push(Math.round((index * (races.length - 1)) / (maxTicks - 1)));
      }
    }
    const tickIndices: number[] = [];
    const tickLabels: string[] = [];
    const usedLabels = new Set<string>();
    for (const index of candidateIndices) {
      if (tickIndices.includes(index)) continue;
      const label = formatChartTick(times[index], timeSpan);
      if (usedLabels.has(label)) continue;
      usedLabels.add(label);
      tickIndices.push(index);
      tickLabels.push(label);
    }

    // Dark green grid.
    context.strokeStyle = GRID;
    context.lineWidth = 1;
    context.beginPath();
    for (const value of yTicks) {
      const y = Math.round(yForValue(value, geometry)) + 0.5;
      context.moveTo(left, y);
      context.lineTo(right, y);
    }
    for (const index of tickIndices) {
      const x = Math.round(xForIndex(index, geometry)) + 0.5;
      context.moveTo(x, top);
      context.lineTo(x, bottom);
    }
    context.stroke();

    // Axis lines.
    context.strokeStyle = AXIS;
    context.beginPath();
    context.moveTo(left + 0.5, top);
    context.lineTo(left + 0.5, bottom + 0.5);
    context.lineTo(right, bottom + 0.5);
    context.stroke();

    // Labels and axis titles.
    context.fillStyle = LABEL;
    context.textBaseline = "middle";
    context.textAlign = "right";
    for (const value of yTicks) {
      context.fillText(formatNumber(language, value), left - 6, yForValue(value, geometry));
    }
    context.textBaseline = "top";
    tickIndices.forEach((raceIndex, index) => {
      const x = xForIndex(raceIndex, geometry);
      if (tickIndices.length === 1) context.textAlign = "center";
      else if (raceIndex === 0) context.textAlign = "left";
      else if (raceIndex === races.length - 1) context.textAlign = "right";
      else context.textAlign = "center";
      context.fillText(tickLabels[index], x, bottom + 6);
    });
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText(t("keyboard.history.xAxisTime"), (left + right) / 2, TIME_HEIGHT - 3);
    context.save();
    context.translate(10, (top + bottom) / 2);
    context.rotate(-Math.PI / 2);
    context.textBaseline = "middle";
    context.fillText(t("keyboard.history.yAxisWpm"), 0, 0);
    context.restore();

    // Rolling average line over 10 races.
    context.strokeStyle = DATA_LINE;
    context.lineWidth = 1.5;
    context.beginPath();
    rolling.forEach((value, index) => {
      const x = xForIndex(index, geometry);
      const y = yForValue(value, geometry);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();

    // One bright green dot per race.
    const radius = races.length > 1500 ? 1.4 : races.length > 300 ? 1.8 : 2.4;
    context.fillStyle = DATA_POINT;
    context.beginPath();
    races.forEach((race, index) => {
      const x = xForIndex(index, geometry);
      const y = yForValue(race.wpm, geometry);
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, Math.PI * 2);
    });
    context.fill();
  }, [races, rolling, times, width, language, t]);

  useEffect(() => {
    const canvas = overlayRef.current;
    const geometry = geometryRef.current;
    if (!canvas || width <= 0) return;
    const context = prepareCanvas(canvas, width, TIME_HEIGHT);
    if (!context) return;
    if (!geometry || races.length === 0) return;
    const index = Math.min(Math.max(0, activeIndex), races.length - 1);
    const race = races[index];
    const x = xForIndex(index, geometry);
    const y = yForValue(race.wpm, geometry);

    context.strokeStyle = "rgba(0, 255, 0, 0.55)";
    context.lineWidth = 1;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.moveTo(Math.round(x) + 0.5, geometry.top);
    context.lineTo(Math.round(x) + 0.5, geometry.bottom);
    context.stroke();
    context.setLineDash([]);

    context.strokeStyle = DATA_POINT;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PLOT_BG;
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = DATA_POINT;
    context.beginPath();
    context.arc(x, y, 1.5, 0, Math.PI * 2);
    context.fill();
  }, [activeIndex, races, width]);

  function pickRace(clientX: number, element: HTMLElement) {
    const geometry = geometryRef.current;
    if (!geometry || geometry.count === 0) return;
    const rect = element.getBoundingClientRect();
    const px = clientX - rect.left;
    if (geometry.count === 1) {
      setActiveIndex(0);
      return;
    }
    const ratio = Math.min(
      1,
      Math.max(0, (px - geometry.xLeft) / Math.max(1, geometry.xRight - geometry.xLeft)),
    );
    setActiveIndex(Math.round(ratio * (geometry.count - 1)));
  }

  const activeRace = races[Math.min(activeIndex, races.length - 1)] ?? races[races.length - 1];
  const infoText = activeRace
    ? t("keyboard.history.raceInfo", {
        date: formatFullDate(activeRace.date),
        wpm: formatSpeed(language, activeRace.wpm),
        accuracy: formatPercent(language, activeRace.accuracy),
        place: formatNumber(language, activeRace.place),
        racers: formatNumber(language, activeRace.racers),
      })
    : "";

  return (
    <figure className={styles.chartFigure}>
      <h3 className={styles.chartTitle}>{t("keyboard.history.overTime")}</h3>
      <div
        ref={wrapperRef}
        className={styles.canvasWrap}
        onPointerMove={(event) => pickRace(event.clientX, event.currentTarget)}
        onPointerDown={(event) => pickRace(event.clientX, event.currentTarget)}
      >
        <canvas
          ref={baseRef}
          className={styles.chartCanvas}
          style={{ height: TIME_HEIGHT }}
          role="img"
          aria-label={summaryText}
        />
        <canvas
          ref={overlayRef}
          className={`${styles.chartCanvas} ${styles.overlayCanvas}`}
          style={{ height: TIME_HEIGHT }}
          aria-hidden="true"
        />
      </div>
      <figcaption className={styles.raceInfo}>{infoText}</figcaption>
    </figure>
  );
}

function niceIntegerStep(maxValue: number): number {
  if (maxValue <= 4) return 1;
  const raw = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return Math.max(1, Math.round(factor * magnitude));
}

function HistogramChart({ buckets }: { buckets: readonly HistogramBucket[] }) {
  const { t, i18n } = useTranslation("content");
  const language = i18n.language;
  const [wrapperRef, width] = useMeasuredWidth();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const summaryText = useMemo(() => {
    if (buckets.length === 0) return "";
    const peak = buckets.reduce((best, bucket) => (bucket.count > best.count ? bucket : best));
    const peakRange = t("keyboard.history.bucketRange", {
      from: formatNumber(language, peak.start),
      to: formatNumber(language, peak.end),
    });
    const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
    return t("keyboard.history.summaryHistogram", {
      races: formatNumber(language, total),
      min: formatNumber(language, buckets[0].start),
      max: formatNumber(language, buckets[buckets.length - 1].end),
      peak: formatNumber(language, peak.count),
      bucket: peakRange,
    });
  }, [buckets, t, language]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || buckets.length === 0) return;
    const context = prepareCanvas(canvas, width, HISTOGRAM_HEIGHT);
    if (!context) return;
    context.fillStyle = PLOT_BG;
    context.fillRect(0, 0, width, HISTOGRAM_HEIGHT);

    const left = 46;
    const right = Math.max(left + 20, width - 10);
    const top = 10;
    const bottom = HISTOGRAM_HEIGHT - 32;
    const plotWidth = right - left;
    const plotHeight = bottom - top;
    const maxCount = Math.max(1, ...buckets.map((bucket) => bucket.count));
    const step = niceIntegerStep(maxCount);
    const yMax = Math.ceil(maxCount / step) * step;
    const yTicks: number[] = [];
    for (let value = 0; value <= yMax; value += step) yTicks.push(value);
    const yFor = (value: number) => bottom - (value / yMax) * plotHeight;

    const slot = plotWidth / buckets.length;
    const barWidth = Math.max(1, slot - Math.min(3, slot * 0.25));
    const labelStride = Math.max(
      1,
      Math.ceil(buckets.length / Math.max(1, Math.floor(plotWidth / 32))),
    );
    const labelIndices = buckets
      .map((_, index) => index)
      .filter((index) => index % labelStride === 0 || index === buckets.length - 1);

    const fontFamily = getComputedStyle(canvas).fontFamily || "sans-serif";
    context.font = `11px ${fontFamily}`;

    context.strokeStyle = GRID;
    context.lineWidth = 1;
    context.beginPath();
    for (const value of yTicks) {
      const y = Math.round(yFor(value)) + 0.5;
      context.moveTo(left, y);
      context.lineTo(right, y);
    }
    for (const index of labelIndices) {
      const x = Math.round(left + slot * (index + 0.5)) + 0.5;
      context.moveTo(x, top);
      context.lineTo(x, bottom);
    }
    context.stroke();

    context.strokeStyle = AXIS;
    context.beginPath();
    context.moveTo(left + 0.5, top);
    context.lineTo(left + 0.5, bottom + 0.5);
    context.lineTo(right, bottom + 0.5);
    context.stroke();

    buckets.forEach((bucket, index) => {
      if (bucket.count === 0) return;
      const x = left + slot * index + (slot - barWidth) / 2;
      const y = yFor(bucket.count);
      const height = bottom - y;
      context.fillStyle = "#00b800";
      context.fillRect(x, y, barWidth, height);
      context.fillStyle = DATA_POINT;
      context.fillRect(x, y, barWidth, Math.min(1, height));
    });

    context.fillStyle = LABEL;
    context.textBaseline = "middle";
    context.textAlign = "right";
    for (const value of yTicks) {
      context.fillText(formatNumber(language, value), left - 6, yFor(value));
    }
    context.textBaseline = "top";
    context.textAlign = "center";
    for (const index of labelIndices) {
      const x = left + slot * (index + 0.5);
      context.fillText(formatNumber(language, buckets[index].start), x, bottom + 6);
    }
    context.textBaseline = "bottom";
    context.fillText(t("keyboard.history.xAxisWpm"), (left + right) / 2, HISTOGRAM_HEIGHT - 3);
    context.save();
    context.translate(10, (top + bottom) / 2);
    context.rotate(-Math.PI / 2);
    context.textBaseline = "middle";
    context.fillText(t("keyboard.history.yAxisRaces"), 0, 0);
    context.restore();
  }, [buckets, width, language, t]);

  return (
    <figure className={styles.chartFigure}>
      <h3 className={styles.chartTitle}>{t("keyboard.history.histogram")}</h3>
      <div ref={wrapperRef} className={styles.canvasWrap}>
        <canvas
          ref={canvasRef}
          className={styles.chartCanvas}
          style={{ height: HISTOGRAM_HEIGHT }}
          role="img"
          aria-label={summaryText}
        />
      </div>
    </figure>
  );
}

export function HistoryTab() {
  const { t } = useTranslation("content");
  const [range, setRange] = useState<HistoryRange>("last100");
  const scrollRef = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => historyWindow(racesByDate, rollingAll, range), [range]);
  const buckets = useMemo(() => histogramBuckets(visible.races.map((race) => race.wpm)), [visible]);

  if (racesByDate.length === 0) {
    return <p className={styles.empty}>{t("keyboard.history.noRaces")}</p>;
  }

  return (
    <ScrollArea target={scrollRef} className={styles.tabScrollArea}>
      <div ref={scrollRef} className={styles.tabScroll}>
        <div className={styles.historyTab}>
          <div className={styles.historyToolbar}>
            <span id="keyboard-range-label" className={styles.rangeLabel}>
              {t("keyboard.history.rangeLabel")}
            </span>
            <div
              className={styles.rangeButtons}
              role="group"
              aria-labelledby="keyboard-range-label"
            >
              <AudioButton
                size="sm"
                active={range === "last100"}
                aria-pressed={range === "last100"}
                onClick={() => setRange("last100")}
              >
                {t("keyboard.history.last100")}
              </AudioButton>
              <AudioButton
                size="sm"
                active={range === "all"}
                aria-pressed={range === "all"}
                onClick={() => setRange("all")}
              >
                {t("keyboard.history.all")}
              </AudioButton>
            </div>
          </div>
          <WpmTimeChart key={range} races={visible.races} rolling={visible.rolling} />
          <HistogramChart key={`histogram-${range}`} buckets={buckets} />
        </div>
      </div>
    </ScrollArea>
  );
}
