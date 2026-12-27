// Pure geometry and timing for Clippy leaning out of the phone's right edge and the dock panel.
// No DOM and no page code: the phone measures the viewport, the window and the dock and passes
// the numbers in.

// Viewports narrower than this get the phone layout.
export const PHONE_MAX_WIDTH = 768;

// Space kept free below a window above the footer, for the leaning Clippy and the dock.
export const EDGE_FREE_PX = 93;

// How he leans out: the resting angle, the angle while tucked in, how much of him shows while
// tucked (percent of what shows while leaning out), and how far the screen edge sits from the sprite centre.
export const LEAN = { angle: 35, tuckedAngle: 40, visiblePercent: 80, edge: 13 } as const;

// The outline of his drawn pixels in the lean sprite (the looks together), relative to the 46x84
// sprite centre. The sprite holds 31 cells of 46x84 px in one row; cell 0 is the lean drawing.
export const LEAN_OUTLINE: readonly (readonly [number, number])[] = [
  [-17, -16],
  [-16, -18],
  [-13, -23],
  [-6, -34],
  [-5, -35],
  [-1, -37],
  [2, -38],
  [4, -38],
  [8, -36],
  [20, -24],
  [22, -21],
  [23, -16],
  [23, 9],
  [21, 28],
  [15, 36],
  [14, 37],
  [11, 39],
  [7, 41],
  [0, 41],
  [-3, 40],
  [-5, 38],
  [-9, 30],
  [-10, 26],
  [-11, 21],
  [-17, -12],
];

// How far the rotated outline reaches from the sprite centre.
export function leanExtent(angleDeg: number): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const xs = LEAN_OUTLINE.map(([u, v]) => u * cos + v * sin);
  const ys = LEAN_OUTLINE.map(([u, v]) => v * cos - u * sin);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

// The look cycle while he waits at the screen edge: cell of the lean sprite and how long it shows.
export const LEAN_LOOKS: readonly (readonly [number, number])[] = [
  [0, 1600],
  [1, 100],
  [2, 100],
  [3, 1100],
  [4, 100],
  [5, 100],
  [0, 900],
  [11, 100],
  [12, 100],
  [13, 1100],
  [14, 100],
  [15, 100],
  [0, 1200],
  [6, 100],
  [7, 100],
  [8, 1100],
  [9, 100],
  [10, 100],
];

// Pixels of him that show while he leans out at the resting angle.
export const WIDE_PX: number = LEAN.edge - leanExtent(LEAN.angle).left;

// How far right he moves when he is gone.
export const LEAN_AWAY_PX = 52;

export type LeanPose = "out" | "tucked" | "away";

export type Pose = { x: number; y: number; angle: number };

// Where he sits, relative to leaning out at the edge, and his angle.
// Tucked: the same number of px past the edge at any angle, and the same bottom as leaning out.
export function leanPose(lean: LeanPose, tuckedAngleDeg: number = LEAN.tuckedAngle): Pose {
  if (lean === "away") return { x: LEAN_AWAY_PX, y: 0, angle: LEAN.angle };
  if (lean !== "tucked") return { x: 0, y: 0, angle: LEAN.angle };
  const extent = leanExtent(tuckedAngleDeg);
  const rest = leanExtent(LEAN.angle);
  return {
    x: LEAN.edge - extent.left - (WIDE_PX * LEAN.visiblePercent) / 100,
    y: rest.bottom - extent.bottom,
    angle: tuckedAngleDeg,
  };
}

// Timings in ms and gaps in px for the dock: slide in after a duck, a short pause, pop open with
// a small overshoot and gap, settle after scrolling or selection ends, the longest interval
// between resume-scroll reports, and the wait before leaning out again once the dock drops.
export const PHONE_TIMES = {
  duck: 120,
  nothing: 120,
  pop: 250,
  overshoot: 6,
  gap: 4,
  settle: 600,
  scrollReport: 200,
  back: 200,
} as const;

// He leans in at the screen edge while the top window leaves less than EDGE_FREE_PX below it.
export function placeForFreeBelow(freeBelowPx: number): "edge" | "stand" {
  return freeBelowPx < EDGE_FREE_PX ? "edge" : "stand";
}

// Height left for the window. Full windows give up the dock's height and gap; short ones give way
// only by the footer room or the dock, whichever is larger.
export function windowRoom(input: {
  viewportH: number;
  top: number;
  safeBottom: number;
  dockH: number | null;
  full: boolean;
}): number {
  const dock = input.dockH !== null ? input.dockH + PHONE_TIMES.gap : 0;
  if (input.full) return input.viewportH - input.top - dock;
  return input.viewportH - input.top - Math.max(input.safeBottom + EDGE_FREE_PX, dock);
}

// The dock panel: the figure column, the text field beside it, and the gap between them.
export const DOCK = { figureWidth: 94, minField: 86, step: 4, gap: 4 } as const;

// Vertical chrome around the field: 2 px top and bottom padding plus a 2 px top border.
export const DOCK_CHROME_PX = 6;

// Field height for the text: starts at his height and grows in 4 px steps until the text fits.
export function dockFieldHeight(neededPx: number): number {
  if (neededPx <= DOCK.minField) return DOCK.minField;
  return DOCK.minField + Math.ceil((neededPx - DOCK.minField) / DOCK.step) * DOCK.step;
}

// Whole dock panel height: field, vertical chrome, bottom safe area, and any extra height.
export function dockHeight(fieldHeight: number, safeBottom: number, extra = 0): number {
  return fieldHeight + DOCK_CHROME_PX + safeBottom + extra;
}

// Estimate constants for the 360 px wide phone: a narrow dock with buttons leaves about this many
// characters per line, the field text is 20 px per line with 10 px vertical padding, a typical
// bottom safe area is 34 px, and the dock must fit under the 56 px navbar with 16 px to spare.
const DOCK_360_CHARS_PER_LINE = 18;
const DOCK_360_LINE_PX = 20;
const DOCK_360_FIELD_PADDING_PX = 10;
const DOCK_360_SAFE_BOTTOM = 34;
const NAVBAR_PX = 56;
const DOCK_360_MARGIN_PX = 16;
const DOCK_360_SCREEN_H = 640;

// Estimate guard for the 360 px dock; the browser measures the real fit.
export function dockFitsAt360(textLength: number, buttonCount: number): boolean {
  // Each button overlays part of a line, so allow a line per button on top of the text.
  const lines = Math.ceil(textLength / DOCK_360_CHARS_PER_LINE) + buttonCount;
  const needed = lines * DOCK_360_LINE_PX + DOCK_360_FIELD_PADDING_PX;
  const fieldHeight = dockFieldHeight(needed);
  const total = dockHeight(fieldHeight, DOCK_360_SAFE_BOTTOM);
  return total <= DOCK_360_SCREEN_H - NAVBAR_PX - DOCK_360_MARGIN_PX;
}

// Longest interval between resume-scroll reports while a window is scrolling.
export const resumeScrollReportMs = PHONE_TIMES.scrollReport;
