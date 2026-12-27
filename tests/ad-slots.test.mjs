import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/features/ExperiencesWindow/adSlots.ts";
      export * from "./src/features/ExperiencesWindow/oldWebGifs.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  adSlotFormats,
  slotAdIds,
  gifFitsFormat,
  pickSlotAds,
  oldWebGifs,
  oldWebPinnedContentIds,
} = await import(moduleUrl);

const manifestIds = Object.keys(oldWebGifs);
const pageFiles = [
  "StartPage.tsx",
  "ProjectPage.tsx",
  "IQTesterPage.tsx",
  "WebSurferTestPage.tsx",
];
const pinnedAllowed = new Map([
  ["StartPage.tsx", new Set(["like-this-page-contact-me", "under-construction"])],
]);

test("adSlotFormats defines exactly the four period banner formats at their standard sizes", () => {
  assert.deepEqual(adSlotFormats, {
    leaderboard: { width: 468, height: 60 },
    skyscraper: { width: 120, height: 600 },
    tallRectangle: { width: 160, height: 412 },
    badge: { width: 88, height: 31 },
  });
});

test("slotAdIds pools follow the 15% shape rule and exclude pinned content", () => {
  assert.deepEqual(slotAdIds.leaderboard, [
    "imac-ad",
    "cow-icons",
    "nokia-usa-official",
    "nokia-personal-screens",
    "tum-nokia-oyunlari",
    "office-97-comdex",
    "cnet-modems",
    "y2k-banner",
  ]);
  assert.deepEqual(slotAdIds.skyscraper, ["ibm-lotus-elearning"]);
  assert.deepEqual(slotAdIds.tallRectangle, ["petersons-test-prep"]);
  assert.deepEqual(slotAdIds.badge, [
    "internet-explorer-4",
    "netscape-now",
    "bookmark-this-page",
    "amiga",
    "amiga-1200",
    "adobe-photoshop",
    "crescendo-midi",
    "anti-aol",
    "rsac-rated",
    "sign-guestbook",
  ]);
  assert.equal(slotAdIds.leaderboard.length, 8);
  assert.equal(slotAdIds.skyscraper.length, 1);
  assert.equal(slotAdIds.tallRectangle.length, 1);
  assert.equal(slotAdIds.badge.length, 10);

  const memberships = new Map();
  for (const [formatId, ids] of Object.entries(slotAdIds)) {
    for (const id of ids) {
      assert.ok(manifestIds.includes(id), `${id} exists in oldWebGifs`);
      assert.ok(gifFitsFormat(oldWebGifs[id], formatId), `${id} fits ${formatId}`);
      assert.ok(!oldWebPinnedContentIds.includes(id), `${id} is not pinned content`);
      memberships.set(id, (memberships.get(id) ?? 0) + 1);
    }
  }
  for (const id of memberships.keys()) {
    assert.equal(memberships.get(id), 1, `${id} is in exactly one pool`);
  }
  for (const id of oldWebPinnedContentIds) {
    assert.ok(!memberships.has(id), `${id} is in no pool`);
  }
  for (const id of [
    "advertise-here",
    "advertise-target-your-market",
    "about-com",
    "free-nokia",
    "ucretsiz-kisa-mesaj",
  ]) {
    assert.ok(!memberships.has(id), `${id} fits no format`);
  }
  assert.equal(manifestIds.length, 27);
  for (const id of manifestIds) {
    const fitsAny = Object.keys(adSlotFormats).some((formatId) =>
      gifFitsFormat(oldWebGifs[id], formatId),
    );
    const accounted =
      memberships.has(id) || oldWebPinnedContentIds.includes(id) || !fitsAny;
    assert.ok(accounted, `${id} is either in one pool, pinned or unfit for every format`);
  }
});

test("pickSlotAds returns distinct entries from the pool and pads short pools with null", () => {
  const pool = slotAdIds.leaderboard;
  for (let seed = 0; seed < 20; seed += 1) {
    const picked = pickSlotAds("leaderboard", 5, () => (seed + 0.5) / 20);
    assert.equal(picked.length, 5);
    assert.equal(new Set(picked).size, 5);
    for (const id of picked) {
      assert.ok(pool.includes(id), `${id} comes from the leaderboard pool`);
    }
  }

  const sequence = [0.9, 0.1, 0.7, 0.3, 0.5, 0.2, 0.8, 0.4];
  const seeded = () => {
    let index = 0;
    return () => sequence[index++ % sequence.length];
  };
  const first = pickSlotAds("leaderboard", 4, seeded());
  const second = pickSlotAds("leaderboard", 4, seeded());
  assert.deepEqual(first, second);

  assert.deepEqual(pickSlotAds("skyscraper", 3), ["ibm-lotus-elearning", null, null]);
  assert.deepEqual(pickSlotAds("badge", 10, () => 0).slice().sort(), [...slotAdIds.badge].sort());
});

test("page source files name no old-web gif ids except pinned content on the start page", () => {
  for (const file of pageFiles) {
    const source = readFileSync(path.join(root, "src/features/ExperiencesWindow", file), "utf8");
    const allowed = pinnedAllowed.get(file) ?? new Set();
    for (const id of manifestIds) {
      if (allowed.has(id)) continue;
      const quoted = new RegExp(`["'\`]${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`);
      assert.ok(!quoted.test(source), `${file} does not name ${id}`);
    }
  }
});

test("every manifest gif has an explorer.oldWeb key in each language file", () => {
  const find = (node, keys) => {
    let current = node;
    for (const key of keys) {
      if (!current || typeof current !== "object") return undefined;
      current = current[key];
    }
    return current;
  };
  for (const language of ["en", "de", "tr"]) {
    const content = JSON.parse(
      readFileSync(path.join(root, `src/i18n/${language}/content.json`), "utf8"),
    );
    const oldWeb = find(content, ["explorer", "oldWeb"]);
    assert.ok(oldWeb && typeof oldWeb === "object", `${language} has explorer.oldWeb`);
    for (const id of manifestIds) {
      assert.equal(
        typeof oldWeb[id],
        "string",
        `${language} has explorer.oldWeb.${id}`,
      );
      assert.ok(oldWeb[id].length > 0, `${language} explorer.oldWeb.${id} is not empty`);
    }
  }
});

test("every manifest gif and still image exists under public/old-web", () => {
  for (const id of manifestIds) {
    for (const file of [`${id}.gif`, `${id}-still.png`]) {
      assert.ok(
        existsSync(path.join(root, "public/old-web", file)),
        `public/old-web/${file} exists`,
      );
    }
  }
});
