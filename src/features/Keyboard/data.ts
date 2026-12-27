import typeracer from "@/config/typeracer.json";

export interface TyperacerRace {
  id: string;
  date: string;
  wpm: number;
  accuracy: number;
  place: number;
  racers: number;
  universe: string;
  number?: number;
}

export interface TyperacerPublicProfile {
  wpmPercentile: number;
  skillLevel: string;
  experienceLevel: string;
  checkedAt: string;
}

export interface TyperacerProfile {
  username: string;
  totalRaces: number;
  totalWins: number;
  averageWpm: number | null;
  bestWpm: number | null;
  public?: TyperacerPublicProfile;
}

export interface TyperacerData {
  syncedAt: string;
  profile: TyperacerProfile;
  races: TyperacerRace[];
}

export const typeracerData = typeracer as TyperacerData;

export function compareRaceDate(a: TyperacerRace, b: TyperacerRace): number {
  return Date.parse(a.date) - Date.parse(b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** All saved races, oldest first. */
export const racesByDate: readonly TyperacerRace[] = [...typeracerData.races].sort(compareRaceDate);

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export interface SpeedSummary {
  /** Profile totals cover more races than the file, so they win where present. */
  usesProfileTotals: boolean;
  averageWpm: number | null;
  bestWpm: number | null;
  raceCount: number;
  lastRacesAverage: number | null;
  lastRacesCount: number;
}

export function speedSummary(
  data: TyperacerData = typeracerData,
  races: readonly TyperacerRace[] = racesByDate,
): SpeedSummary {
  const savedAverage = average(races.map((race) => race.wpm));
  const savedBest = races.length ? Math.max(...races.map((race) => race.wpm)) : null;
  const usesProfileTotals = data.profile.totalRaces > races.length;
  const last = races.slice(-10);
  return {
    usesProfileTotals,
    averageWpm: usesProfileTotals ? (data.profile.averageWpm ?? savedAverage) : savedAverage,
    bestWpm: usesProfileTotals ? (data.profile.bestWpm ?? savedBest) : savedBest,
    raceCount: usesProfileTotals ? data.profile.totalRaces : races.length,
    lastRacesAverage: average(last.map((race) => race.wpm)),
    lastRacesCount: last.length,
  };
}

/** Trailing mean over the last `windowSize` races, available from the first race on. */
export function rollingAverages(
  races: readonly TyperacerRace[],
  windowSize = 10,
): number[] {
  const result: number[] = [];
  for (let index = 0; index < races.length; index++) {
    const start = Math.max(0, index - windowSize + 1);
    const slice = races.slice(start, index + 1);
    result.push(slice.reduce((sum, race) => sum + race.wpm, 0) / slice.length);
  }
  return result;
}

export interface HistogramBucket {
  start: number;
  end: number;
  count: number;
}

/** Races counted in 5 WPM buckets anchored at multiples of 5, including empty runs. */
export function histogramBuckets(wpms: readonly number[]): HistogramBucket[] {
  if (wpms.length === 0) return [];
  const starts = wpms.map((wpm) => Math.floor(wpm / 5) * 5);
  const counts = new Map<number, number>();
  for (const start of starts) counts.set(start, (counts.get(start) ?? 0) + 1);
  const min = Math.min(...starts);
  const max = Math.max(...starts);
  const buckets: HistogramBucket[] = [];
  for (let start = min; start <= max; start += 5) {
    buckets.push({ start, end: start + 5, count: counts.get(start) ?? 0 });
  }
  return buckets;
}

export type HistoryRange = "last100" | "all";

export interface HistoryWindow {
  races: readonly TyperacerRace[];
  rolling: readonly number[];
}

export function historyWindow(
  races: readonly TyperacerRace[],
  rolling: readonly number[],
  range: HistoryRange,
): HistoryWindow {
  if (range === "all") return { races, rolling };
  const start = Math.max(0, races.length - 100);
  return { races: races.slice(start), rolling: rolling.slice(start) };
}
