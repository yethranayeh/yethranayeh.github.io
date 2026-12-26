// Where he stands. Numbers only, no page code.
import type { Rect } from "./idle";

// lookAt already lives in idle.ts.
export { lookAt } from "./idle";

export type Place = { right: number; bottom: number };
export type BubbleSide = "above" | "below" | "left" | "right";

export const HIM_SIZE = { w: 124, h: 93 } as const;
// Home corner: 16 px from the stage's right and bottom edges (spacing-4 in the CSS).
export const HOME: Place = { right: 16, bottom: 16 };
export const NEAR_HOME_PX = 24;
export const BUBBLE_GAP = 12;
export const BUBBLE_MARGIN = 4;
export const SMALL_STAGE_WIDTH = 600;

export const clampNumber = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

const covers = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// The place nearest to "home" that no window covers. Home if it is free, or if nothing is.
//   home { x, y, w, h }, windows the same, stage { x, y, w, h }
export function freePlace(home: Rect, windows: readonly Rect[], stage: Rect): Rect {
  const free = (p: Rect) => !windows.some((w) => covers(p, w));
  if (free(home)) return home;
  // Only places that touch an edge of a window or of the stage can be the nearest ones.
  const xs = [home.x, stage.x, stage.x + stage.w - home.w],
    ys = [home.y, stage.y, stage.y + stage.h - home.h];
  for (const w of windows) {
    xs.push(w.x - home.w, w.x + w.w);
    ys.push(w.y - home.h, w.y + w.h);
  }
  let best = home,
    way = Infinity;
  for (const x of xs)
    for (const y of ys) {
      const p = { ...home, x, y },
        d = Math.hypot(x - home.x, y - home.y);
      if (
        x < stage.x ||
        y < stage.y ||
        x + home.w > stage.x + stage.w ||
        y + home.h > stage.y + stage.h
      )
        continue;
      if (d < way && free(p)) {
        best = p;
        way = d;
      }
    }
  return best;
}

// Keep him inside the stage. The right and bottom distances grow as he moves left/down.
export function clampPlace(
  place: Place,
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): Place {
  return {
    right: clampNumber(place.right, 0, Math.max(0, stage.w - him.w)),
    bottom: clampNumber(place.bottom, 0, Math.max(0, stage.h - him.h)),
  };
}

// His box on the stage from a right/bottom distance pair.
export function rectOfPlace(
  place: Place,
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): Rect {
  return {
    x: stage.x + stage.w - place.right - him.w,
    y: stage.y + stage.h - place.bottom - him.h,
    w: him.w,
    h: him.h,
  };
}

export function placeOfRect(
  rect: Rect,
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): Place {
  return {
    right: stage.x + stage.w - rect.x - him.w,
    bottom: stage.y + stage.h - rect.y - him.h,
  };
}

export const nearHome = (place: Place): boolean =>
  Math.hypot(place.right - HOME.right, place.bottom - HOME.bottom) <= NEAR_HOME_PX;

// The pointer moved dx/dy from where he was picked up.
export function dragPlace(
  from: Place,
  dx: number,
  dy: number,
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): Place {
  return clampPlace({ right: from.right - dx, bottom: from.bottom - dy }, stage, him);
}

export const droppedPlace = (spot: Place): Place | null =>
  nearHome(spot) ? null : { ...spot };

// He was put back in his corner only if the visitor carried him there.
export const dropIsHome = (spot: Place, wasHome: boolean): boolean =>
  !wasHome && nearHome(spot);

// A window opened or moved over him: he steps aside only from his own corner. A place the
// visitor chose is kept, clamped to the stage, even when a window covers it.
export function asidePlace(
  place: Place | null,
  windows: readonly Rect[],
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): Place {
  if (place !== null) return clampPlace(place, stage, him);
  const home = rectOfPlace(clampPlace(HOME, stage, him), stage, him);
  const to = freePlace(home, windows, { x: stage.x, y: stage.y, w: stage.w, h: stage.h });
  return placeOfRect(to, stage, him);
}

// The edge he peeks around: the left edge when his centre is in the left half.
export function peekSide(
  spot: Place,
  stage: Rect,
  him: { w: number; h: number } = HIM_SIZE,
): "left" | "right" {
  const himRect = rectOfPlace(spot, stage, him);
  return himRect.x + himRect.w / 2 < stage.x + stage.w / 2 ? "left" : "right";
}

// Above if it fits, then below, else beside him toward the middle of the stage.
export function chooseBubbleSide(
  spot: Place,
  stage: Rect,
  bubbleHeight: number,
  him: { w: number; h: number } = HIM_SIZE,
): BubbleSide {
  const himRect = rectOfPlace(spot, stage, him);
  if (himRect.y - BUBBLE_GAP - bubbleHeight >= stage.y + 2) return "above";
  if (
    himRect.y + himRect.h + BUBBLE_GAP + bubbleHeight <=
    stage.y + stage.h - 2
  )
    return "below";
  const right = himRect.x + himRect.w / 2 > stage.x + stage.w / 2;
  return right ? "left" : "right";
}

// Beside him, the bubble shrinks to the room on that side of the stage.
export function besideBubbleWidth(
  spot: Place,
  stage: Rect,
  side: "left" | "right",
  naturalWidth: number,
  him: { w: number; h: number } = HIM_SIZE,
): number {
  const himRect = rectOfPlace(spot, stage, him);
  const room =
    (side === "left" ? himRect.x : stage.x + stage.w - himRect.x - himRect.w) -
    BUBBLE_GAP -
    BUBBLE_MARGIN;
  return Math.min(naturalWidth, room);
}

export interface BubbleBox {
  side: BubbleSide;
  left: number;
  top: number;
  width: number;
  tail: number;
}

// Where the bubble box goes and where its tail points along that edge.
export function bubbleBox({
  spot,
  stage,
  side,
  width,
  height,
  him = HIM_SIZE,
}: {
  spot: Place;
  stage: Rect;
  side: BubbleSide;
  width: number;
  height: number;
  him?: { w: number; h: number };
}): BubbleBox {
  const himRect = rectOfPlace(spot, stage, him);
  const centreX = himRect.x + himRect.w / 2;
  const centreY = himRect.y + himRect.h / 2;
  if (side === "left" || side === "right") {
    const left =
      side === "left"
        ? himRect.x - BUBBLE_GAP - width
        : himRect.x + himRect.w + BUBBLE_GAP;
    const top = clampNumber(
      centreY - height / 2,
      stage.y + 2,
      stage.y + stage.h - height - 2,
    );
    const tail = clampNumber(centreY - top - 10, 4, height - 28);
    return { side, left, top, width, tail };
  }
  const right = centreX > stage.x + stage.w / 2;
  const left = clampNumber(
    right ? himRect.x + himRect.w - BUBBLE_MARGIN - width : himRect.x + BUBBLE_MARGIN,
    stage.x + BUBBLE_MARGIN,
    stage.x + stage.w - width - BUBBLE_MARGIN,
  );
  const top =
    side === "above"
      ? himRect.y - BUBBLE_GAP - height
      : himRect.y + himRect.h + BUBBLE_GAP;
  const tail = clampNumber(centreX - left - 10, 6, width - 30);
  return { side, left, top, width, tail };
}

export const smallBubble = (stage: { w: number }): boolean =>
  stage.w < SMALL_STAGE_WIDTH;
export const smallBubbleWidth = (stage: { w: number }): number => stage.w - BUBBLE_GAP;
export const smallBubbleMaxHeight = (stage: { h: number }): number =>
  Math.floor(stage.h / 3);
