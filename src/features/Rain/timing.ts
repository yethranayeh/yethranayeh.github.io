// When the rain gets heavier and lighter, and how loud it is on Clippy's sheet. All times in seconds.

/** The rain starts as a drizzle, so that both the eye and the ear get used to it. */
const DRIZZLE = 0.07;
const DRIZZLE_UNTIL = 4;
const FULL_FROM = 6.5;
const FADES_FROM = 16;

/** Clippy pulls the sheet over his head once it gets heavier. */
export const SHELTER_FROM = 5;
/** No new drops after this. */
export const RAIN_SECONDS = 20;
/** The last drops have landed by then, and he shakes the sheet. */
export const SHELTER_UNTIL = RAIN_SECONDS + 1;
/** With reduced motion there is only a still picture, for this long. */
export const STILL_SECONDS = 15;

const smooth = (t: number, from: number, to: number) => {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

/** How hard it rains after t seconds: 0 is dry, 1 is the full shower. The share of drops that fall. */
export function rainStrength(t: number): number {
  const start = DRIZZLE * smooth(t, 0, 1) + (1 - DRIZZLE) * smooth(t, DRIZZLE_UNTIL, FULL_FROM);
  return start * (1 - smooth(t, FADES_FROM, RAIN_SECONDS));
}

/**
 * Loudness of the drops on the sheet, from the drops that really hit it. It is silent when nothing falls on it,
 * whatever the time is. Sounds of single drops add up by their power, hence the square root.
 */
export function createSheetLoudness(hitsPerSecond: number) {
  const MEMORY = 0.4;
  let recent = 0;
  return {
    hit() {
      recent += 1;
    },
    step(dt: number): number {
      recent *= Math.exp(-dt / MEMORY);
      return recent < 0.05 ? 0 : Math.min(1, Math.sqrt(recent / (hitsPerSecond * MEMORY)));
    },
  };
}
