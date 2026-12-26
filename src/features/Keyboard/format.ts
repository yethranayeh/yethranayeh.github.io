export function formatSpeed(language: string, value: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);
}

export function formatNumber(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** TypeRacer accuracy is stored as a percentage number (94.7 means 94.7%). */
export function formatPercent(language: string, value: number): string {
  return new Intl.NumberFormat(language, {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value / 100);
}

/**
 * Dates are shown in dotted European order (26.12.2026) in every language, with
 * 24-hour times. Intl's German numeric pattern gives dots without string assembly.
 */
const EUROPEAN_DATE_LOCALE = "de-DE";
const dateFormatter = new Intl.DateTimeFormat(EUROPEAN_DATE_LOCALE, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat(EUROPEAN_DATE_LOCALE, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const timeFormatter = new Intl.DateTimeFormat(EUROPEAN_DATE_LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatFullDate(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

export function formatTableDate(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** Chart x-axis tick: a 24-hour time for short spans, otherwise a dotted date. */
export function formatChartTick(time: number, span: number): string {
  const date = new Date(time);
  if (span <= 36 * 60 * 60 * 1000) return timeFormatter.format(date);
  return dateFormatter.format(date);
}
