#!/usr/bin/env node
/**
 * Merges my TypeRacer race history into src/config/typeracer.json, which the
 * Keyboard Properties window reads. This script alone reads TYPERACER_API.
 *
 * The saved file is the lasting history: every sync merges by the stable race
 * id, updates known races in place, adds new ones, and never removes a race
 * that is missing from the API response.
 *
 * After the API part succeeds, one read of the public profile page saves the
 * WPM percentile, skill level and experience level. A failed or odd profile
 * page only records a warning and keeps the saved values.
 *
 * Usage:
 *   npm run typeracer:sync
 */
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const USERNAME = "alperhalil";
export const UNIVERSE = "play";
export const API_BASE = "https://data.typeracer.com/api";
export const PAGE_SIZE = 1000;
export const PROFILE_URL = `https://data.typeracer.com/pit/profile?user=${USERNAME}`;
const USER_AGENT = "yethranayeh.github.io typeracer sync";
const PROFILE_TEXT_LIMIT = 40;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUTPUT_PATH = path.join(root, "src/config/typeracer.json");
const ENV_PATH = path.join(root, ".env");

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value >= 1;
}

/** Reads one key from .env text without logging or exposing other keys. */
export function parseEnvValue(text, name) {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match || match[1] !== name) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value || undefined;
  }
  return undefined;
}

async function loadApiKey() {
  const fromEnvironment = process.env.TYPERACER_API?.trim();
  if (fromEnvironment) return fromEnvironment;
  let envText;
  try {
    envText = await readFile(ENV_PATH, "utf8");
  } catch (error) {
    if (error && typeof error === "object" && error.code === "ENOENT") return undefined;
    throw error;
  }
  return parseEnvValue(envText, "TYPERACER_API");
}

/** Converts TypeRacer's UTC "YYYY-MM-DD HH:MM:SS.mmmmm" timestamp to ISO 8601. */
export function parseApiDate(value) {
  if (typeof value !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?$/.exec(value);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second, fraction = "0"] = match;
  const milliseconds = (fraction + "000").slice(0, 3);
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}.${milliseconds}Z`;
  return Number.isNaN(Date.parse(iso)) ? undefined : iso;
}

/** Validates and normalizes one API RaceResult, keeping only fields the window uses. */
export function normalizeApiRace(item) {
  if (!isRecord(item)) throw new Error("a race is not an object");
  if (typeof item.univ !== "string" || !item.univ) throw new Error("a race has no universe");
  const date = parseApiDate(item.t);
  if (!date) throw new Error("a race has an invalid date");
  if (!isFiniteNumber(item.wpm) || item.wpm <= 0) throw new Error("a race has an invalid WPM");
  if (!isFiniteNumber(item.acc) || item.acc < 0 || item.acc > 1) {
    throw new Error("a race has an invalid accuracy");
  }
  if (!isPositiveInteger(item.r)) throw new Error("a race has an invalid place");
  if (!isPositiveInteger(item.nr) || item.r > item.nr) {
    throw new Error("a race has an invalid racer count");
  }
  if (item.rn !== undefined && item.rn !== null && !isPositiveInteger(item.rn)) {
    throw new Error("a race has an invalid race number");
  }

  // rid is the stable race id. If a future response omits it, universe + exact
  // timestamp + the racer's race number is the safest fallback.
  let id;
  if (typeof item.rid === "string" && item.rid.trim()) {
    id = item.rid;
  } else if (isPositiveInteger(item.rn)) {
    id = `${item.univ}|${item.t}|${item.rn}`;
  } else {
    throw new Error("a race has no stable id");
  }

  const race = {
    id,
    date,
    wpm: item.wpm,
    accuracy: Math.round(item.acc * 1000) / 10,
    place: item.r,
    racers: item.nr,
    universe: item.univ,
  };
  if (isPositiveInteger(item.rn)) race.number = item.rn;
  return race;
}

/** Validates a JSON API envelope and returns its data array. */
export function validateEnvelope(payload) {
  if (!isRecord(payload)) throw new Error("the response is not a JSON object");
  if (payload.success !== true) {
    const message = isRecord(payload.error) ? payload.error.message : undefined;
    throw new Error(message ? `TypeRacer reported: ${message}` : "TypeRacer reported a failure");
  }
  if (payload.error !== null && payload.error !== undefined) {
    throw new Error("TypeRacer reported an error alongside success");
  }
  if (!Array.isArray(payload.data)) throw new Error("the response has no data array");
  return payload.data;
}

/**
 * Validates one page of API RaceResults and keeps the raw timestamps for paging.
 * Races without a WPM (null) are counted as skipped instead of rejecting the page;
 * malformed races still reject it. Paging metadata covers every raw item, so a
 * skipped race at the edge of a page still advances the cursor correctly.
 */
export function normalizeRacePage(payload) {
  const data = validateEnvelope(payload);
  const entries = [];
  const rawItems = [];
  let skipped = 0;
  for (const item of data) {
    try {
      if (!isRecord(item)) throw new Error("a race is not an object");
      if (typeof item.univ !== "string" || !item.univ) throw new Error("a race has no universe");
      const rawTime = item.t;
      const date = parseApiDate(rawTime);
      if (!date) throw new Error("a race has an invalid date");
      rawItems.push({ rawTime, date });
      if (item.wpm === null) {
        skipped += 1;
        continue;
      }
      entries.push({ race: normalizeApiRace(item), rawTime });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`unexpected race data: ${detail}`);
    }
  }
  entries.sort((a, b) => Date.parse(b.race.date) - Date.parse(a.race.date));
  rawItems.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const newest = rawItems[0];
  const oldest = rawItems[rawItems.length - 1];
  return {
    entries,
    skipped,
    rawCount: data.length,
    newestTime: newest?.date,
    oldestTime: oldest?.date,
    oldestRawTime: oldest?.rawTime,
  };
}

function normalizeProfile(payload, expectedUsername) {
  const data = validateEnvelope(payload);
  const row = data.find(
    (entry) =>
      isRecord(entry) &&
      entry.universe === UNIVERSE &&
      (data.length === 1 || entry.username === expectedUsername),
  );
  if (!row) throw new Error(`the profile has no "${UNIVERSE}" stats`);
  if (row.username !== expectedUsername) throw new Error("the profile is for another username");
  if (!isNonNegativeInteger(row.total_races)) throw new Error("invalid total_races");
  if (!isNonNegativeInteger(row.total_wins) || row.total_wins > row.total_races) {
    throw new Error("invalid total_wins");
  }
  for (const field of ["avg_wpm", "best_wpm"]) {
    const value = row[field];
    if (value !== null && (!isFiniteNumber(value) || value < 0)) {
      throw new Error(`invalid ${field}`);
    }
  }
  return {
    username: row.username,
    totalRaces: row.total_races,
    totalWins: row.total_wins,
    averageWpm: row.avg_wpm,
    bestWpm: row.best_wpm,
  };
}

function normalizeSavedRace(race) {
  if (!isRecord(race)) throw new Error("a saved race is not an object");
  if (typeof race.id !== "string" || !race.id) throw new Error("a saved race has no id");
  if (typeof race.date !== "string" || Number.isNaN(Date.parse(race.date))) {
    throw new Error("a saved race has an invalid date");
  }
  if (!isFiniteNumber(race.wpm) || race.wpm <= 0) throw new Error("a saved race has invalid WPM");
  if (!isFiniteNumber(race.accuracy) || race.accuracy < 0 || race.accuracy > 100) {
    throw new Error("a saved race has invalid accuracy");
  }
  if (
    !isPositiveInteger(race.place) ||
    !isPositiveInteger(race.racers) ||
    race.place > race.racers
  ) {
    throw new Error("a saved race has an invalid place");
  }
  if (typeof race.universe !== "string" || !race.universe) {
    throw new Error("a saved race has no universe");
  }
  if (race.number !== undefined && !isPositiveInteger(race.number)) {
    throw new Error("a saved race has an invalid race number");
  }
  const normalized = {
    id: race.id,
    date: race.date,
    wpm: race.wpm,
    accuracy: race.accuracy,
    place: race.place,
    racers: race.racers,
    universe: race.universe,
  };
  if (race.number !== undefined) normalized.number = race.number;
  return normalized;
}

/** Validates the public profile part of the saved file and returns its four fields. */
function validatePublicProfile(value) {
  if (!isRecord(value)) throw new Error("typeracer.json has an invalid profile.public");
  const { wpmPercentile, skillLevel, experienceLevel, checkedAt } = value;
  if (!isFiniteNumber(wpmPercentile) || wpmPercentile < 0 || wpmPercentile > 100) {
    throw new Error("typeracer.json has an invalid profile.public wpmPercentile");
  }
  for (const text of [skillLevel, experienceLevel]) {
    if (typeof text !== "string" || !text || text.length > PROFILE_TEXT_LIMIT) {
      throw new Error("typeracer.json has an invalid profile.public level");
    }
  }
  if (typeof checkedAt !== "string" || Number.isNaN(Date.parse(checkedAt))) {
    throw new Error("typeracer.json has an invalid profile.public checkedAt");
  }
  return { wpmPercentile, skillLevel, experienceLevel, checkedAt };
}

export function validateSavedFile(payload) {
  if (!isRecord(payload)) throw new Error("typeracer.json is not an object");
  if (typeof payload.syncedAt !== "string" || Number.isNaN(Date.parse(payload.syncedAt))) {
    throw new Error("typeracer.json has an invalid syncedAt");
  }
  if (!isRecord(payload.profile)) throw new Error("typeracer.json has no profile");
  const { username, totalRaces, totalWins, averageWpm, bestWpm } = payload.profile;
  if (typeof username !== "string" || !username) throw new Error("invalid profile username");
  if (!isNonNegativeInteger(totalRaces) || !isNonNegativeInteger(totalWins)) {
    throw new Error("invalid profile race totals");
  }
  for (const value of [averageWpm, bestWpm]) {
    if (value !== null && (!isFiniteNumber(value) || value < 0)) {
      throw new Error("invalid profile speed");
    }
  }
  if (payload.profile.public !== undefined) validatePublicProfile(payload.profile.public);
  if (!Array.isArray(payload.races)) throw new Error("typeracer.json has no races array");
  const races = payload.races.map(normalizeSavedRace);
  const seen = new Set();
  for (const race of races) {
    if (seen.has(race.id)) throw new Error(`typeracer.json has duplicate race ${race.id}`);
    seen.add(race.id);
  }
  return { syncedAt: payload.syncedAt, profile: payload.profile, races };
}

function compareRaces(a, b) {
  return Date.parse(a.date) - Date.parse(b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Merges incoming races into the saved list by stable id. Known ids are updated
 * in place, new ids are added, and saved races missing from the response stay.
 * An update without a race number keeps the saved number.
 */
export function mergeRaces(existing, incoming) {
  const byId = new Map();
  for (const race of existing) byId.set(race.id, normalizeSavedRace(race));
  for (const race of incoming) {
    const normalized = normalizeSavedRace(race);
    const saved = byId.get(normalized.id);
    if (normalized.number === undefined && saved?.number !== undefined) {
      normalized.number = saved.number;
    }
    byId.set(normalized.id, normalized);
  }
  return [...byId.values()].sort(compareRaces);
}

async function fetchJson(fetchImpl, apiKey, url) {
  const authorization = Buffer.from(`${USERNAME}:${apiKey}`).toString("base64");
  let response;
  try {
    response = await fetchImpl(url, {
      headers: {
        accept: "application/json",
        authorization: `Basic ${authorization}`,
        "user-agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`could not reach TypeRacer: ${message}`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`TypeRacer returned unreadable data (HTTP ${response.status})`);
  }
  if (!response.ok) {
    const message =
      isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
        ? payload.error.message
        : `HTTP ${response.status}`;
    throw new Error(`TypeRacer API error (HTTP ${response.status}): ${message}`);
  }
  return payload;
}

/** Fetches the public profile page without credentials; failures are thrown for the caller. */
async function fetchProfilePage(fetchImpl) {
  let response;
  try {
    response = await fetchImpl(PROFILE_URL, {
      headers: { accept: "text/html", "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`could not reach ${PROFILE_URL}: ${message}`);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${PROFILE_URL}`);
  try {
    return await response.text();
  } catch {
    throw new Error(`unreadable body from ${PROFILE_URL}`);
  }
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Reads the Stat__Top text paired with a Stat__Btm label by regex, because the
 * page has unclosed tags and cannot be parsed by nesting.
 */
function readProfileStat(html, label) {
  const pattern = new RegExp(
    `<span[^>]*class="[^"]*Stat__Top[^"]*"[^>]*>([^<]*)</span>` +
      `\\s*<span[^>]*class="[^"]*Stat__Btm[^"]*"[^>]*>${escapeRegExp(label)}</span>`,
  );
  const match = pattern.exec(html);
  return match ? match[1] : undefined;
}

function readProfileText(html, label, problems) {
  const raw = readProfileStat(html, label);
  if (raw === undefined) {
    problems.push(`${label} is missing`);
    return undefined;
  }
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) {
    problems.push(`${label} is empty`);
    return undefined;
  }
  if (text.length > PROFILE_TEXT_LIMIT) {
    problems.push(`${label} is longer than ${PROFILE_TEXT_LIMIT} characters`);
    return undefined;
  }
  return text;
}

/**
 * Parses the three public profile stats, adding a warning for each strange one.
 * Returns undefined when any of them is missing or unusable.
 */
function parsePublicProfile(html, warnings) {
  const problems = [];
  const percentileRaw = readProfileStat(html, "WPM %");
  const percentileMatch = /^(\d+(?:\.\d+)?)%$/.exec((percentileRaw ?? "").replace(/\s+/g, ""));
  const wpmPercentile = percentileMatch ? Number(percentileMatch[1]) : Number.NaN;
  if (!isFiniteNumber(wpmPercentile) || wpmPercentile < 0 || wpmPercentile > 100) {
    problems.push(
      percentileRaw === undefined ? "WPM % is missing" : "WPM % is not a percentage from 0 to 100",
    );
  }
  const skillLevel = readProfileText(html, "Skill Level", problems);
  const experienceLevel = readProfileText(html, "Exp Level", problems);
  if (problems.length > 0) {
    for (const problem of problems) warnings.push(`profile page: ${problem}`);
    return undefined;
  }
  return { wpmPercentile, skillLevel, experienceLevel };
}

async function readExisting(outputPath) {
  let text;
  try {
    text = await readFile(outputPath, "utf8");
  } catch (error) {
    if (error && typeof error === "object" && error.code === "ENOENT") return undefined;
    throw error;
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("src/config/typeracer.json is not valid JSON; leaving it untouched");
  }
  try {
    return validateSavedFile(payload);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${detail}; leaving it untouched`);
  }
}

/**
 * Runs one sync and returns the written document. Exported with injectable I/O
 * so the merge and failure paths can be tested without the network or a key.
 */
export async function syncTyperacer({
  apiKey,
  outputPath = OUTPUT_PATH,
  fetchImpl = fetch,
  now = () => new Date(),
  username = USERNAME,
  universe = UNIVERSE,
  pageSize = PAGE_SIZE,
} = {}) {
  if (!apiKey) throw new Error("TYPERACER_API is missing (read from .env or the environment)");
  if (username !== USERNAME || universe !== UNIVERSE) {
    throw new Error("this sync is configured for the alperhalil play profile");
  }
  if (!isPositiveInteger(pageSize)) throw new Error("pageSize must be a positive integer");

  const existing = await readExisting(outputPath);
  const savedRaces = existing?.races ?? [];
  const savedIds = new Set(savedRaces.map((race) => race.id));
  const calledUrls = [];
  const fetchApi = (url) => {
    calledUrls.push(url);
    return fetchJson(fetchImpl, apiKey, url);
  };

  const statsUrl = `${API_BASE}/v1/racers/${encodeURIComponent(username)}/stats?universe=${universe}`;
  const racesUrl = (query) =>
    `${API_BASE}/v1/racers/${encodeURIComponent(username)}/races?universe=${universe}&n=${pageSize}${query}`;

  const profile = normalizeProfile(await fetchApi(statsUrl), username);

  const fetched = [];
  const firstPage = normalizeRacePage(await fetchApi(racesUrl("")));
  let skipped = firstPage.skipped;
  fetched.push(...firstPage.entries.map((entry) => entry.race));

  let page = firstPage;
  const seenBefore = new Set();
  const isFirstSync = savedIds.size === 0;

  while (page.rawCount === pageSize) {
    if (!isFirstSync && page.entries.some((entry) => savedIds.has(entry.race.id))) break;
    const oldestRawTime = page.oldestRawTime;
    if (!oldestRawTime || seenBefore.has(oldestRawTime)) break;
    seenBefore.add(oldestRawTime);
    const nextPage = normalizeRacePage(
      await fetchApi(racesUrl(`&before=${encodeURIComponent(oldestRawTime)}`)),
    );
    skipped += nextPage.skipped;
    if (nextPage.rawCount === 0) break;
    if (
      !nextPage.newestTime ||
      !page.oldestTime ||
      Date.parse(nextPage.newestTime) >= Date.parse(page.oldestTime)
    ) {
      throw new Error("TypeRacer paging did not move back in time");
    }
    fetched.push(...nextPage.entries.map((entry) => entry.race));
    page = nextPage;
  }

  const races = mergeRaces(savedRaces, fetched);

  // The profile page is best effort: an old saved value stays when this read fails.
  const warnings = [];
  let publicProfile = existing?.profile?.public
    ? validatePublicProfile(existing.profile.public)
    : undefined;
  calledUrls.push(PROFILE_URL);
  try {
    const html = await fetchProfilePage(fetchImpl);
    const parsed = parsePublicProfile(html, warnings);
    if (parsed) publicProfile = { ...parsed, checkedAt: now().toISOString() };
  } catch (error) {
    warnings.push(`profile page: ${error instanceof Error ? error.message : String(error)}`);
  }

  const nextProfile = { ...profile };
  if (publicProfile) nextProfile.public = publicProfile;
  const document = {
    syncedAt: now().toISOString(),
    profile: nextProfile,
    races,
  };

  const temporaryPath = `${outputPath}.tmp-${process.pid}`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");
    await rename(temporaryPath, outputPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => {});
    throw error;
  }

  const added = fetched.filter((race) => !savedIds.has(race.id)).length;
  return {
    document,
    fetched: fetched.length,
    added,
    skipped,
    requests: calledUrls.length,
    warnings,
  };
}

async function main() {
  try {
    const apiKey = await loadApiKey();
    if (!apiKey) {
      throw new Error("TYPERACER_API is missing. Put it in .env or the environment.");
    }
    const result = await syncTyperacer({ apiKey });
    for (const warning of result.warnings) {
      process.stderr.write(`TypeRacer sync warning: ${warning}\n`);
    }
    const { document } = result;
    process.stdout.write(
      `TypeRacer sync: fetched ${result.fetched} races (${result.added} new), ` +
        `${document.races.length} saved, ${result.skipped} skipped without WPM, ` +
        `${result.requests} requests -> ${path.relative(root, OUTPUT_PATH)}\n`,
    );
  } catch (error) {
    process.stderr.write(
      `TypeRacer sync failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) await main();
