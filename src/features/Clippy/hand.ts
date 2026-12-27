// The pointer on him, as pure numbers: resting and stroking with a mouse, carrying, peeking.
// No DOM: the page feeds pointer positions and timestamps in and acts on the answers.

export const HAND = {
  restMs: 5000,
  restSeconds: 5,
  hoverMs: 3000,
  hoverSeconds: 3,
  strokeStepPx: 3,
  petWayPx: 400,
  petTurns: 5,
  dragThresholdPx: 5,
  // A finger rolls while it taps: it has to go further, and further still in a quick tap.
  touchDragThresholdPx: 14,
  quickTapMs: 200,
  quickTapPx: 28,
  longCarryMs: 8000,
} as const;

export type Hand = {
  on: boolean;
  done: boolean;
  since: number;
  x: number;
  y: number;
  way: number;
  dir: number;
  turns: number;
};

export const newHand = (now: number, x: number, y: number): Hand => ({
  on: true,
  done: false,
  since: now,
  x,
  y,
  way: 0,
  dir: 0,
  turns: 0,
});

// A mouse stroke. Steps under 3 px are ignored. Petting comes after 400 px of strokes and at
// least 5 direction changes, and only when no bubble is standing.
export function strokeHand(
  hand: Hand,
  now: number,
  x: number,
  y: number,
  bubbleOpen = false,
): { hand: Hand; pet: boolean } {
  if (!hand.on || hand.done) return { hand, pet: false };
  const dx = x - hand.x;
  const dy = y - hand.y;
  const step = Math.hypot(dx, dy);
  if (step < HAND.strokeStepPx) return { hand, pet: false };
  const dir = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
  const turns = dir !== hand.dir ? hand.turns + 1 : hand.turns;
  const way = hand.way + step;
  const pet = !bubbleOpen && way > HAND.petWayPx && turns >= HAND.petTurns;
  return {
    hand: {
      ...hand,
      x,
      y,
      since: now,
      way,
      dir,
      turns,
      done: hand.done || pet,
    },
    pet,
  };
}

// The mouse rested on him for 5 seconds without pressing, a bubble, or him being away.
export function resting(
  hand: Hand,
  now: number,
  {
    pressing,
    bubbleOpen,
    away,
  }: { pressing: boolean; bubbleOpen: boolean; away: boolean },
): boolean {
  return (
    hand.on &&
    !hand.done &&
    !pressing &&
    !bubbleOpen &&
    !away &&
    now - hand.since >= HAND.restMs
  );
}

export const isMousePointer = (pointerType: string): boolean => pointerType === "mouse";

// Whether a press has become a drag. Until then it is a click or a tap.
export function isDrag(pointerType: string, distancePx: number, heldMs: number): boolean {
  if (pointerType !== "touch") return distancePx > HAND.dragThresholdPx;
  const slack = heldMs < HAND.quickTapMs ? HAND.quickTapPx : HAND.touchDragThresholdPx;
  return distancePx > slack;
}

export const hoverSeconds = (fromMs: number, nowMs: number): number =>
  Math.round((nowMs - fromMs) / 1000);

// An icon was looked at long enough to notice: at least 3 seconds.
export function iconHoverReport(fromMs: number, nowMs: number): number | null {
  const seconds = hoverSeconds(fromMs, nowMs);
  return seconds >= HAND.hoverSeconds ? seconds : null;
}

// He cannot be picked up while he is away or riding.
const UNLIFTABLE = ["GoodBye", "Greeting", "Hide", "Show"];

export const canLift = (
  away: boolean,
  currentName: string | null | undefined,
): boolean => !away && !(currentName && UNLIFTABLE.includes(currentName));

// He has been carried for 8 seconds without having asked about it yet.
export const longCarryDue = (
  sinceMs: number,
  nowMs: number,
  asked: boolean,
  bubbleOpen: boolean,
): boolean => !asked && !bubbleOpen && nowMs - sinceMs >= HAND.longCarryMs;
