import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  PROFILE_URL,
  mergeRaces,
  normalizeRacePage,
  parseEnvValue,
  syncTyperacer,
  validateSavedFile,
} from "../tools/sync-typeracer.mjs";

function race(id, overrides = {}) {
  const number = Number(id);
  return {
    id: String(id),
    date: new Date(Date.UTC(2026, 0, 1, 0, 0, number)).toISOString(),
    wpm: 70 + number,
    accuracy: 95,
    place: 1,
    racers: 5,
    universe: "play",
    number,
    ...overrides,
  };
}

function apiRace(id, overrides = {}) {
  const number = Number(id);
  return {
    rid: `rid-${id}`,
    univ: "play",
    t: `2026-01-01 00:${String(Math.floor(number / 60)).padStart(2, "0")}:${String(number % 60).padStart(2, "0")}.000000`,
    wpm: 70 + number,
    acc: 0.95,
    r: 1,
    nr: 5,
    rn: number,
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function htmlResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/** Builds a profile page whose stat rows follow the live markup, with null to omit a row. */
function profileHtml({ percentile = "95.8%", skill = "Megaracer", experience } = {}) {
  const exp = experience === undefined ? "\n   \n     Typist 1\n   \n" : experience;
  const rows = [];
  // The live page has this unclosed tag before the rows we read.
  rows.push('<span class="Stat__Top">15</span>\n<span class="Stat__Btm">Races<span>');
  if (percentile !== null) {
    rows.push(`<span class="Stat__Top">${percentile}</span>\n<span class="Stat__Btm">WPM %</span>`);
  }
  if (skill !== null) {
    rows.push(
      `<span class="Stat__Top">${skill}</span>\n<span class="Stat__Btm">Skill Level</span>`,
    );
  }
  if (exp !== null) {
    rows.push(`<span class="Stat__Top">${exp}</span>\n<span class="Stat__Btm">Exp Level</span>`);
  }
  return `<html>\n<body>\n${rows.join("\n")}\n</body>\n</html>\n`;
}

function statsPayload(totalRaces = 2, totalWins = 1) {
  return {
    success: true,
    error: null,
    data: [
      {
        username: "alperhalil",
        universe: "play",
        total_races: totalRaces,
        total_wins: totalWins,
        avg_wpm: 80,
        best_wpm: 90,
      },
    ],
  };
}

test("overlap merges into one sorted list without duplicates", () => {
  const existing = Array.from({ length: 100 }, (_, index) => race(index + 1));
  const incoming = Array.from({ length: 20 }, (_, index) => race(index + 91));
  const merged = mergeRaces(existing, incoming);

  assert.equal(merged.length, 110);
  assert.deepEqual(
    merged.map((item) => item.id),
    Array.from({ length: 110 }, (_, index) => String(index + 1)),
  );
  assert.equal(new Set(merged.map((item) => item.id)).size, 110);
});

test("running the merge again changes no race", () => {
  const existing = Array.from({ length: 100 }, (_, index) => race(index + 1));
  const incoming = Array.from({ length: 20 }, (_, index) => race(index + 91));
  const once = mergeRaces(existing, incoming);
  const twice = mergeRaces(once, incoming);

  assert.deepEqual(twice, once);
});

test("a known race is updated in place and the new race is added", () => {
  const existing = [race(1), race(2), race(3)];
  const incoming = [race(3, { wpm: 99, accuracy: 98.5, place: 2, racers: 6 }), race(4)];
  const merged = mergeRaces(existing, incoming);

  assert.deepEqual(
    merged.map((item) => item.id),
    ["1", "2", "3", "4"],
  );
  assert.deepEqual(merged.find((item) => item.id === "3"), {
    id: "3",
    date: existing[2].date,
    wpm: 99,
    accuracy: 98.5,
    place: 2,
    racers: 6,
    universe: "play",
    number: 3,
  });
  assert.deepEqual(merged.find((item) => item.id === "1"), existing[0]);
});

test("an older saved race missing from the response is kept", () => {
  const existing = [race(1), race(2), race(3)];
  const incoming = [race(3), race(4)];
  const merged = mergeRaces(existing, incoming);

  assert.deepEqual(
    merged.map((item) => item.id),
    ["1", "2", "3", "4"],
  );
  assert.deepEqual(merged.find((item) => item.id === "1"), existing[0]);
  assert.deepEqual(merged.find((item) => item.id === "2"), existing[1]);
});

test("sync merges by id over two runs, and a failed run leaves the file byte-identical", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const stats = {
    success: true,
    error: null,
    data: [
      {
        username: "alperhalil",
        universe: "play",
        total_races: 2,
        total_wins: 1,
        avg_wpm: 80,
        best_wpm: 90,
      },
    ],
  };
  let page = [apiRace(2), apiRace(1)];
  const fetchImpl = async (url) => {
    if (url === PROFILE_URL) return htmlResponse(profileHtml());
    if (url.includes("/stats")) return jsonResponse(stats);
    if (url.includes("/races")) return jsonResponse({ success: true, error: null, data: page });
    throw new Error(`unexpected url ${url}`);
  };

  const first = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl,
    now: () => new Date("2026-01-02T00:00:00.000Z"),
  });
  assert.equal(first.document.races.length, 2);
  const firstText = await readFile(outputPath, "utf8");

  const second = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl,
    now: () => new Date("2026-01-03T00:00:00.000Z"),
  });
  assert.deepEqual(second.document.races, first.document.races);
  assert.equal(second.document.races.length, 2);

  page = [apiRace(3, { wpm: 91 }), apiRace(2, { wpm: 81 })];
  const third = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl,
    now: () => new Date("2026-01-04T00:00:00.000Z"),
  });
  assert.deepEqual(
    third.document.races.map((item) => item.id),
    ["rid-1", "rid-2", "rid-3"],
  );
  assert.equal(third.document.races.find((item) => item.id === "rid-2").wpm, 81);

  const beforeFailure = await readFile(outputPath, "utf8");
  await assert.rejects(
    syncTyperacer({
      apiKey: "test-key",
      outputPath,
      fetchImpl: async () => {
        throw new Error("network off");
      },
    }),
    /could not reach TypeRacer/,
  );
  assert.equal(await readFile(outputPath, "utf8"), beforeFailure);

  await assert.rejects(
    syncTyperacer({ apiKey: undefined, outputPath, fetchImpl }),
    /TYPERACER_API is missing/,
  );
  assert.equal(await readFile(outputPath, "utf8"), beforeFailure);

  await assert.rejects(
    syncTyperacer({
      apiKey: "test-key",
      outputPath,
      fetchImpl: async (url) => {
        if (url === PROFILE_URL) return htmlResponse(profileHtml());
        if (url.includes("/stats")) return jsonResponse(stats);
        return jsonResponse({
          success: true,
          error: null,
          data: [{ ...apiRace(4), wpm: "fast" }],
        });
      },
    }),
    /invalid WPM/,
  );
  assert.equal(await readFile(outputPath, "utf8"), beforeFailure);

  // A saved file that is not ours must not be overwritten either.
  const brokenPath = path.join(dir, "broken.json");
  await writeFile(brokenPath, "{not json", "utf8");
  await assert.rejects(
    syncTyperacer({ apiKey: "test-key", outputPath: brokenPath, fetchImpl }),
    /not valid JSON/,
  );
  assert.equal(await readFile(brokenPath, "utf8"), "{not json");
  assert.ok(firstText.includes('"syncedAt"'));
});

test("skips and counts races without a WPM while rejecting malformed ones", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const stats = {
    success: true,
    error: null,
    data: [
      {
        username: "alperhalil",
        universe: "play",
        total_races: 1,
        total_wins: 0,
        avg_wpm: 80,
        best_wpm: 80,
      },
    ],
  };
  const page = [apiRace(2), { ...apiRace(1), wpm: null }];
  const fetchImpl = async (url) => {
    if (url === PROFILE_URL) return htmlResponse(profileHtml());
    if (url.includes("/stats")) return jsonResponse(stats);
    if (url.includes("/races")) return jsonResponse({ success: true, error: null, data: page });
    throw new Error(`unexpected url ${url}`);
  };

  const result = await syncTyperacer({ apiKey: "test-key", outputPath, fetchImpl });
  assert.equal(result.fetched, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(
    result.document.races.map((item) => item.id),
    ["rid-2"],
  );

  const normalized = normalizeRacePage({ success: true, error: null, data: page });
  assert.equal(normalized.rawCount, 2);
  assert.equal(normalized.skipped, 1);
  assert.equal(normalized.oldestRawTime, page[1].t);
  assert.deepEqual(
    normalized.entries.map((entry) => entry.race.id),
    ["rid-2"],
  );
});

test("pages back with an injectable page size, advancing past a skipped race", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const stats = {
    success: true,
    error: null,
    data: [
      {
        username: "alperhalil",
        universe: "play",
        total_races: 3,
        total_wins: 0,
        avg_wpm: 80,
        best_wpm: 90,
      },
    ],
  };
  const skipped = { ...apiRace(3), wpm: null };
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(url);
    if (url === PROFILE_URL) return htmlResponse(profileHtml());
    if (url.includes("/stats")) return jsonResponse(stats);
    if (url.includes(`before=${encodeURIComponent(skipped.t)}`)) {
      return jsonResponse({ success: true, error: null, data: [apiRace(2)] });
    }
    if (url.includes("/races")) {
      return jsonResponse({ success: true, error: null, data: [apiRace(4), skipped] });
    }
    throw new Error(`unexpected url ${url}`);
  };

  const result = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl,
    pageSize: 2,
  });
  assert.equal(result.requests, 4);
  assert.equal(requests.filter((url) => url === PROFILE_URL).length, 1);
  assert.equal(result.fetched, 2);
  assert.equal(result.skipped, 1);
  assert.deepEqual(
    result.document.races.map((item) => item.id),
    ["rid-2", "rid-4"],
  );
  assert.equal(requests.filter((url) => url.includes("n=2")).length, 2);
  assert.ok(requests.some((url) => url.includes(`before=${encodeURIComponent(skipped.t)}`)));
});

test("a failure on a later page leaves the saved file unchanged", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const stats = {
    success: true,
    error: null,
    data: [
      {
        username: "alperhalil",
        universe: "play",
        total_races: 3,
        total_wins: 0,
        avg_wpm: 80,
        best_wpm: 90,
      },
    ],
  };
  const seedFetch = async (url) => {
    if (url === PROFILE_URL) return htmlResponse(profileHtml());
    return url.includes("/stats")
      ? jsonResponse(stats)
      : jsonResponse({ success: true, error: null, data: [apiRace(1)] });
  };
  await syncTyperacer({ apiKey: "test-key", outputPath, fetchImpl: seedFetch, pageSize: 2 });
  const beforeFailure = await readFile(outputPath, "utf8");

  const failingFetch = async (url) => {
    if (url === PROFILE_URL) return htmlResponse(profileHtml());
    if (url.includes("/stats")) return jsonResponse(stats);
    if (url.includes("before=")) {
      return jsonResponse({ success: false, error: { message: "page failed" }, data: null }, 500);
    }
    return jsonResponse({
      success: true,
      error: null,
      data: [apiRace(3), apiRace(2)],
    });
  };
  await assert.rejects(
    syncTyperacer({ apiKey: "test-key", outputPath, fetchImpl: failingFetch, pageSize: 2 }),
    /HTTP 500/,
  );
  assert.equal(await readFile(outputPath, "utf8"), beforeFailure);
});

test("normalizes API fields, keeps a fallback id, and rejects bad pages", () => {
  const normalized = normalizeRacePage({
    success: true,
    error: null,
    data: [apiRace(7, { acc: 0.9469964664, wpm: 80.2778410385 })],
  });
  const [entry] = normalized.entries;
  assert.deepEqual(entry.race, {
    id: "rid-7",
    date: "2026-01-01T00:00:07.000Z",
    wpm: 80.2778410385,
    accuracy: 94.7,
    place: 1,
    racers: 5,
    universe: "play",
    number: 7,
  });

  const { rid: _rid, ...withoutRid } = apiRace(8);
  const fallback = normalizeRacePage({
    success: true,
    error: null,
    data: [withoutRid],
  });
  assert.equal(fallback.entries[0].race.id, `play|${withoutRid.t}|8`);

  assert.throws(
    () => normalizeRacePage({ success: false, error: { message: "Bad" }, data: null }),
    /TypeRacer reported: Bad/,
  );
  assert.throws(
    () => normalizeRacePage({ success: true, error: null, data: [apiRace(9, { r: 9, nr: 5 })] }),
    /invalid racer count/,
  );
});

test("reads TYPERACER_API from masked env text and validates saved files", () => {
  assert.equal(parseEnvValue("# note\nTYPERACER_API=abc123\n", "TYPERACER_API"), "abc123");
  assert.equal(parseEnvValue('TYPERACER_API="quoted"\n', "TYPERACER_API"), "quoted");
  assert.equal(parseEnvValue("OTHER=1\n", "TYPERACER_API"), undefined);

  const saved = validateSavedFile({
    syncedAt: "2026-01-01T00:00:00.000Z",
    profile: {
      username: "alperhalil",
      totalRaces: 1,
      totalWins: 0,
      averageWpm: 80,
      bestWpm: 80,
    },
    races: [race(1)],
  });
  assert.equal(saved.races.length, 1);
});

test("saves the public profile from one page read with the percentile as a number", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const profileCalls = [];
  const fetchImpl = async (url) => {
    if (url === PROFILE_URL) {
      profileCalls.push(url);
      return htmlResponse(profileHtml());
    }
    if (url.includes("/stats")) return jsonResponse(statsPayload());
    if (url.includes("/races")) {
      return jsonResponse({ success: true, error: null, data: [apiRace(2), apiRace(1)] });
    }
    throw new Error(`unexpected url ${url}`);
  };

  const result = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl,
    now: () => new Date("2026-02-01T12:00:00.000Z"),
  });

  assert.equal(profileCalls.length, 1);
  assert.equal(result.requests, 3);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.document.profile.public, {
    wpmPercentile: 95.8,
    skillLevel: "Megaracer",
    experienceLevel: "Typist 1",
    checkedAt: "2026-02-01T12:00:00.000Z",
  });
  assert.equal(typeof result.document.profile.public.wpmPercentile, "number");
  assert.deepEqual(
    result.document.races.map((item) => [item.id, item.number]),
    [
      ["rid-1", 1],
      ["rid-2", 2],
    ],
  );

  const savedFile = JSON.parse(await readFile(outputPath, "utf8"));
  assert.deepEqual(savedFile.profile.public, result.document.profile.public);
});

test("a strange profile page keeps the saved profile.public and still updates races", async () => {
  const variants = [
    { html: profileHtml({ percentile: "150%" }), warning: /profile page: WPM %/ },
    { html: profileHtml({ percentile: null }), warning: /profile page: WPM % is missing/ },
    { html: profileHtml({ skill: null }), warning: /profile page: Skill Level is missing/ },
    { html: profileHtml({ skill: "M".repeat(41) }), warning: /profile page: Skill Level/ },
    { html: profileHtml({ experience: " \n  " }), warning: /profile page: Exp Level is empty/ },
  ];

  for (const variant of variants) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
    const outputPath = path.join(dir, "typeracer.json");
    const syncWith = (html, page, now) =>
      syncTyperacer({
        apiKey: "test-key",
        outputPath,
        now: () => new Date(now),
        fetchImpl: async (url) => {
          if (url === PROFILE_URL) return htmlResponse(html);
          if (url.includes("/stats")) return jsonResponse(statsPayload(2));
          if (url.includes("/races"))
            return jsonResponse({ success: true, error: null, data: page });
          throw new Error(`unexpected url ${url}`);
        },
      });

    const seeded = await syncWith(profileHtml(), [apiRace(1)], "2026-02-01T00:00:00.000Z");
    const goodPublic = seeded.document.profile.public;
    assert.equal(goodPublic.checkedAt, "2026-02-01T00:00:00.000Z");

    const changed = await syncWith(
      variant.html,
      [apiRace(2), apiRace(1)],
      "2026-02-02T00:00:00.000Z",
    );
    assert.deepEqual(changed.document.profile.public, goodPublic);
    assert.equal(changed.document.races.length, 2);
    assert.ok(changed.warnings.length > 0);
    assert.match(changed.warnings[0], variant.warning);

    const savedFile = JSON.parse(await readFile(outputPath, "utf8"));
    assert.deepEqual(savedFile.profile.public, goodPublic);
    assert.equal(savedFile.races.length, 2);
  }
});

test("a profile page that does not answer warns and leaves the races saved", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));

  // No saved profile.public yet and the page fails: public is left out entirely.
  const freshPath = path.join(dir, "fresh.json");
  const first = await syncTyperacer({
    apiKey: "test-key",
    outputPath: freshPath,
    fetchImpl: async (url) => {
      if (url === PROFILE_URL) throw new Error("network off");
      if (url.includes("/stats")) return jsonResponse(statsPayload());
      if (url.includes("/races")) {
        return jsonResponse({ success: true, error: null, data: [apiRace(2), apiRace(1)] });
      }
      throw new Error(`unexpected url ${url}`);
    },
  });
  assert.equal(first.document.races.length, 2);
  assert.equal(first.requests, 3);
  assert.equal("public" in first.document.profile, false);
  assert.ok(first.warnings.length > 0);
  assert.match(first.warnings[0], /profile page: could not reach/);
  const freshFile = JSON.parse(await readFile(freshPath, "utf8"));
  assert.equal("public" in freshFile.profile, false);

  // With a saved profile.public, a page answering HTTP 503 keeps it and its checkedAt.
  const keptPath = path.join(dir, "kept.json");
  const seeded = await syncTyperacer({
    apiKey: "test-key",
    outputPath: keptPath,
    now: () => new Date("2026-02-01T00:00:00.000Z"),
    fetchImpl: async (url) => {
      if (url === PROFILE_URL) return htmlResponse(profileHtml());
      if (url.includes("/stats")) return jsonResponse(statsPayload());
      if (url.includes("/races")) {
        return jsonResponse({ success: true, error: null, data: [apiRace(1)] });
      }
      throw new Error(`unexpected url ${url}`);
    },
  });
  const kept = await syncTyperacer({
    apiKey: "test-key",
    outputPath: keptPath,
    now: () => new Date("2026-02-03T00:00:00.000Z"),
    fetchImpl: async (url) => {
      if (url === PROFILE_URL) return htmlResponse("unavailable", 503);
      if (url.includes("/stats")) return jsonResponse(statsPayload());
      if (url.includes("/races")) {
        return jsonResponse({ success: true, error: null, data: [apiRace(2), apiRace(1)] });
      }
      throw new Error(`unexpected url ${url}`);
    },
  });
  assert.deepEqual(kept.document.profile.public, seeded.document.profile.public);
  assert.equal(kept.document.races.length, 2);
  assert.ok(kept.warnings.length > 0);
  assert.match(kept.warnings[0], /profile page: HTTP 503/);
  const keptFile = JSON.parse(await readFile(keptPath, "utf8"));
  assert.deepEqual(keptFile.profile.public, seeded.document.profile.public);
  assert.equal(keptFile.races.length, 2);
});

test("a race without rn has no number and keeps a saved number on update", async () => {
  const withoutRn = normalizeRacePage({
    success: true,
    error: null,
    data: [apiRace(5, { rn: null })],
  });
  const [entry] = withoutRn.entries;
  assert.equal(entry.race.id, "rid-5");
  assert.equal("number" in entry.race, false);

  assert.throws(
    () => normalizeRacePage({ success: true, error: null, data: [apiRace(6, { rn: 0 })] }),
    /invalid race number/,
  );

  const { number: _wpmNumber, ...bareIncoming } = race(1, { wpm: 99 });
  const merged = mergeRaces([race(1, { number: 7 })], [bareIncoming]);
  assert.equal(merged[0].number, 7);
  assert.equal(merged[0].wpm, 99);

  const { number: _savedNumber, ...bareSaved } = race(2);
  const baseProfile = {
    username: "alperhalil",
    totalRaces: 2,
    totalWins: 0,
    averageWpm: 80,
    bestWpm: 80,
  };
  const validated = validateSavedFile({
    syncedAt: "2026-01-01T00:00:00.000Z",
    profile: baseProfile,
    races: [race(1), bareSaved],
  });
  assert.equal(validated.races[0].number, 1);
  assert.equal("number" in validated.races[1], false);

  const dir = await mkdtemp(path.join(os.tmpdir(), "typeracer-sync-"));
  const outputPath = path.join(dir, "typeracer.json");
  const result = await syncTyperacer({
    apiKey: "test-key",
    outputPath,
    fetchImpl: async (url) => {
      if (url === PROFILE_URL) return htmlResponse(profileHtml());
      if (url.includes("/stats")) return jsonResponse(statsPayload(1, 0));
      if (url.includes("/races")) {
        return jsonResponse({ success: true, error: null, data: [apiRace(4, { rn: null })] });
      }
      throw new Error(`unexpected url ${url}`);
    },
  });
  assert.equal(result.document.races.length, 1);
  assert.equal("number" in result.document.races[0], false);
  const savedFile = validateSavedFile(JSON.parse(await readFile(outputPath, "utf8")));
  assert.equal(savedFile.races.length, 1);
  assert.equal("number" in savedFile.races[0], false);
});

test("validates profile.public when a saved file has it", () => {
  const profile = {
    username: "alperhalil",
    totalRaces: 1,
    totalWins: 0,
    averageWpm: 80,
    bestWpm: 80,
  };
  const goodPublic = {
    wpmPercentile: 95.8,
    skillLevel: "Megaracer",
    experienceLevel: "Typist 1",
    checkedAt: "2026-02-01T00:00:00.000Z",
  };
  const fileWith = (publicProfile) => ({
    syncedAt: "2026-01-01T00:00:00.000Z",
    profile: { ...profile, public: publicProfile },
    races: [race(1)],
  });

  assert.equal(validateSavedFile(fileWith(goodPublic)).races.length, 1);
  assert.throws(
    () => validateSavedFile(fileWith({ ...goodPublic, wpmPercentile: 101 })),
    /wpmPercentile/,
  );
  assert.throws(
    () => validateSavedFile(fileWith({ ...goodPublic, wpmPercentile: "95.8" })),
    /wpmPercentile/,
  );
  assert.throws(
    () => validateSavedFile(fileWith({ ...goodPublic, skillLevel: "" })),
    /profile.public level/,
  );
  assert.throws(
    () => validateSavedFile(fileWith({ ...goodPublic, experienceLevel: "x".repeat(41) })),
    /profile.public level/,
  );
  assert.throws(
    () => validateSavedFile(fileWith({ ...goodPublic, checkedAt: "today" })),
    /checkedAt/,
  );
  assert.equal(
    validateSavedFile({ syncedAt: "2026-01-01T00:00:00.000Z", profile, races: [race(1)] }).races
      .length,
    1,
  );
});
