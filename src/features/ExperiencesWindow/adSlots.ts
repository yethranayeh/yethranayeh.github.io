import { oldWebGifs, oldWebPinnedContentIds, type OldWebGif, type OldWebGifId } from "./oldWebGifs";

export type AdSlotFormatId = "leaderboard" | "skyscraper" | "tallRectangle" | "badge";

export interface AdSlotFormat {
  width: number;
  height: number;
}

/** The period banner standards an AdSlotBox can reserve. */
export const adSlotFormats: Record<AdSlotFormatId, AdSlotFormat> = {
  leaderboard: { width: 468, height: 60 },
  skyscraper: { width: 120, height: 600 },
  tallRectangle: { width: 160, height: 412 },
  badge: { width: 88, height: 31 },
};

const fitTolerance = 0.15;

/** True when the gif's aspect ratio is within 15% of the format's. */
export function gifFitsFormat(gif: Pick<OldWebGif, "width" | "height">, formatId: AdSlotFormatId) {
  const format = adSlotFormats[formatId];
  const formatRatio = format.width / format.height;
  return Math.abs(gif.width / gif.height - formatRatio) <= fitTolerance * formatRatio;
}

const formatIds: readonly AdSlotFormatId[] = ["leaderboard", "skyscraper", "tallRectangle", "badge"];
const allGifIds = Object.keys(oldWebGifs) as OldWebGifId[];

/** The gifs that can fill each format by shape, never the pinned page content. */
export const slotAdIds = Object.fromEntries(
  formatIds.map((formatId) => [
    formatId,
    allGifIds.filter(
      (id) =>
        !oldWebPinnedContentIds.includes(id) && gifFitsFormat(oldWebGifs[id], formatId),
    ),
  ]),
) as unknown as Record<AdSlotFormatId, readonly OldWebGifId[]>;

/** Picks distinct ads from a format's pool, padding with null when the pool runs short. */
export function pickSlotAds(
  format: AdSlotFormatId,
  count: number,
  random: () => number = Math.random,
): Array<OldWebGifId | null> {
  const pool = [...slotAdIds[format]];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.min(index, Math.floor(random() * (index + 1)));
    const current = pool[index];
    pool[index] = pool[swap];
    pool[swap] = current;
  }
  const wanted = Math.max(0, Math.floor(count));
  const picked: Array<OldWebGifId | null> = pool.slice(0, wanted);
  while (picked.length < wanted) {
    picked.push(null);
  }
  return picked;
}
