// Timing settings and choices for Clippy's small signs of life. Pure TypeScript:
// no DOM, no React, so the behaviour is testable without a page.

// All times are milliseconds.
export const IDLE_TIMES = {
  // First small sign (brow or glance) 3-6 s after the Greeting ride ends.
  firstSmallMin: 3000,
  firstSmallMax: 6000,
  // Small signs: 3-6 s from one start to the next.
  smallMin: 3000,
  smallMax: 6000,
  // Big movements: 20-35 s from one start to the next.
  bigMin: 20000,
  bigMax: 35000,
  // The prototype's atMost for a big movement: leave politely after this long.
  bigAtMost: 14000,
  // Some big movements have frames that branch to themselves with high weight (IdleFingerTap,
  // IdleSideToSide, Idle1_1, IdleRopePile), so one unmoving picture stays until atMost. End those
  // after this long so he is never completely still for longer than 7 s. The others keep bigAtMost:
  // IdleHeadScratch and IdleAtom loop through different pictures and IdleSnooze keeps its sleep.
  stillHoldAtMost: 6000,
  // No activity for 2 min (quiet) means only small signs, spaced quietFactor times as far apart.
  quietAfter: 120000,
  quietFactor: 2,
  // The pointer must have moved 150 px since the last glance before it draws one.
  pointerMovePx: 150,
  // Share of small signs that are glances, with a reason (a new window or the pointer) and without.
  // The brow stays the most frequent small sign in both cases.
  glanceWithReason: 0.35,
  glanceWithoutReason: 0.12,
  // Night hours: from 22:00 until 06:00, big movements prefer sleepy ones.
  nightFromHour: 22,
  nightUntilHour: 6,
} as const;

// A 1800 ms look would run longer than a brow raise: IdleEyeBrowRaise lasts 1500 ms and a look 1800 ms in frameData.

export type Rect = { x: number; y: number; w: number; h: number };

export const LOOKS = [
  "LookRight",
  "LookDownRight",
  "LookDown",
  "LookDownLeft",
  "LookLeft",
  "LookUpLeft",
  "LookUp",
  "LookUpRight",
] as const;
export type LookName = (typeof LOOKS)[number];

// Big movements whose self-branching frames hold one unmoving picture until atMost.
export const STILL_HOLD_BIG = ["IdleFingerTap", "IdleSideToSide", "Idle1_1", "IdleRopePile"];

export function bigAtMost(name: string): number {
  return STILL_HOLD_BIG.includes(name) ? IDLE_TIMES.stillHoldAtMost : IDLE_TIMES.bigAtMost;
}

// The look animation from him to the middle of a thing, as in the prototype's place.js.
export function lookAt(him: Rect, thing: Rect): LookName {
  const dx = thing.x + thing.w / 2 - him.x - him.w / 2;
  const dy = thing.y + thing.h / 2 - him.y - him.h / 2;
  return LOOKS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

export type SmallSign =
  | { kind: "brow"; animation: "IdleEyeBrowRaise" }
  | { kind: "glance"; animation: LookName; reason: "window" | "pointer" | "random" };

// Choose the next small sign. A window wins over the pointer as the reason to look.
export function chooseSmallSign({
  random,
  him,
  pointer = null,
  window = null,
}: {
  random: () => number;
  him: Rect;
  pointer?: { x: number; y: number } | null;
  window?: Rect | null;
}): SmallSign {
  const reason = window ? "window" : pointer ? "pointer" : null;
  if (random() >= (reason ? IDLE_TIMES.glanceWithReason : IDLE_TIMES.glanceWithoutReason)) {
    return { kind: "brow", animation: "IdleEyeBrowRaise" };
  }
  if (window) {
    return { kind: "glance", animation: lookAt(him, window), reason: "window" };
  }
  if (pointer) {
    return {
      kind: "glance",
      animation: lookAt(him, { x: pointer.x, y: pointer.y, w: 0, h: 0 }),
      reason: "pointer",
    };
  }
  return {
    kind: "glance",
    animation: LOOKS[Math.floor(random() * LOOKS.length)],
    reason: "random",
  };
}

export function smallDelay(random: () => number, quiet: boolean, first = false): number {
  const min = first ? IDLE_TIMES.firstSmallMin : IDLE_TIMES.smallMin;
  const max = first ? IDLE_TIMES.firstSmallMax : IDLE_TIMES.smallMax;
  const delay = min + random() * (max - min);
  return quiet ? delay * IDLE_TIMES.quietFactor : delay;
}

export function bigDelay(random: () => number): number {
  return IDLE_TIMES.bigMin + random() * (IDLE_TIMES.bigMax - IDLE_TIMES.bigMin);
}

export function movedEnough(distancePx: number): boolean {
  return distancePx >= IDLE_TIMES.pointerMovePx;
}

// The prototype's movement lists minus the looks and IdleEyeBrowRaise. The duplicate
// IdleSnooze stays on purpose: it gives the night snooze twice the weight.
export const BIG_DAY = [
  "IdleFingerTap",
  "IdleHeadScratch",
  "IdleSideToSide",
  "Idle1_1",
  "IdleAtom",
  "IdleRopePile",
];
export const BIG_NIGHT = ["IdleSnooze", "IdleSnooze", "IdleSideToSide", "IdleHeadScratch"];

export function chooseBigMovement({
  random,
  night,
  last = null,
}: {
  random: () => number;
  night: boolean;
  last?: string | null;
}): string {
  const list = (night ? BIG_NIGHT : BIG_DAY).filter((name) => name !== last);
  return list[Math.floor(random() * list.length)];
}
