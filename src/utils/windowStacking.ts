/** Lowest z-index for a window; regular overlays and the taskbar sit above the whole stack. */
export const WINDOW_Z_BASE = 1;

/** Z-index for a window at a zero-based rank in the bottom-to-top stacking order. */
export function windowZIndex(rank: number): number {
  return WINDOW_Z_BASE + Math.max(0, rank);
}

/** Z-index just above a stack of the given number of windows. */
export function aboveWindowsZIndex(windowCount: number): number {
  return WINDOW_Z_BASE + Math.max(0, windowCount);
}
