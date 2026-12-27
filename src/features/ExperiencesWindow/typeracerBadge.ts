import typeracer from "@/config/typeracer.json";
import type { TyperacerData, TyperacerRace } from "@/features/Keyboard/data";

export interface TyperacerBadge {
  bestWpm: number;
  percentile: number;
  skillLevel: string;
  raceUrl: string;
}

/** Result page of the highest-WPM race that has a race number. */
export function bestRaceResult(races: readonly TyperacerRace[], username: string): string | null {
  let best: TyperacerRace | null = null;
  for (const race of races) {
    if (race.number === undefined) continue;
    if (best === null || race.wpm > best.wpm) best = race;
  }
  if (best === null) return null;
  return `https://data.typeracer.com/pit/result?id=|tr:${username}|${best.number}`;
}

function readBadge(data: TyperacerData): TyperacerBadge | null {
  const { profile, races } = data;
  const publicProfile = profile.public;
  if (!publicProfile) return null;
  const bestWpm =
    profile.bestWpm ?? (races.length ? Math.max(...races.map((race) => race.wpm)) : null);
  if (bestWpm === null) return null;
  const raceUrl = bestRaceResult(races, profile.username);
  if (!raceUrl) return null;
  return {
    bestWpm,
    percentile: publicProfile.wpmPercentile,
    skillLevel: publicProfile.skillLevel,
    raceUrl,
  };
}

// Built once so the component keeps the same data object between renders.
export const typeracerBadge: TyperacerBadge | null = readBadge(typeracer as TyperacerData);
