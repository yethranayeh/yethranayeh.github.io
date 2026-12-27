import type { Hand } from "./hand";
import type { Rect } from "./idle";

export interface MainBox {
  stage: Rect;
  left: number;
  top: number;
}

// The stage is the desktop area below the navbar ([data-desktop-icons]) in main-local
// coordinates. Clippy is positioned inside <main>, and window rects are converted to the same
// main-local coordinates by subtracting main's top-left corner.
export function mainBox(): MainBox {
  const main = document.querySelector("main");
  if (!main) {
    return {
      stage: { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight },
      left: 0,
      top: 0,
    };
  }
  const r = main.getBoundingClientRect();
  const grid = document.querySelector<HTMLElement>("[data-desktop-icons]");
  if (!grid) {
    return { stage: { x: 0, y: 0, w: r.width, h: r.height }, left: r.left, top: r.top };
  }
  const g = grid.getBoundingClientRect();
  return {
    stage: { x: g.left - r.left, y: g.top - r.top, w: g.width, h: g.height },
    left: r.left,
    top: r.top,
  };
}

export function stageOf(): Rect {
  return mainBox().stage;
}

export function windowsOnStage(box: MainBox): Rect[] {
  const rects: Rect[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-desktop-window]")) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    rects.push({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
  }
  return rects;
}

export const OFF_HAND: Hand = {
  on: false,
  done: true,
  since: 0,
  x: 0,
  y: 0,
  way: 0,
  dir: 0,
  turns: 0,
};
