/**
 * Where a window's top-left corner may go, as pure arithmetic (no React, no DOM).
 * `x`/`y` are the top-left of the window in the same viewport pixel space as `area`.
 */

export type WindowArea = { left: number; top: number; right: number; bottom: number };
export type WindowSize = { width: number; height: number };
export type WindowPoint = { x: number; y: number };
export type WindowBounds = { left: number; top: number; right: number; bottom: number };

export type WindowLimits = {
  area: WindowArea;
  size: WindowSize;
  titleBarHeight: number;
  /** Winamp / chromeless windows: the whole window stays inside `area`, never past an edge. */
  staysInside: boolean;
};

/** Pixels of the title bar kept inside the area sideways when the window may go past the edges. */
export const titleBarReach = 100;

/**
 * Allowed top-left range, ready as react-draggable numeric bounds (left/top = min, right/bottom = max).
 *
 * Normal windows stay at or below `area.top`, leave the title bar on screen at the bottom, and keep
 * `keepX` pixels of the title bar inside the area sideways (so the body may hang off either side).
 * A window narrower than `titleBarReach` has keepX = its width, so it stays fully inside sideways.
 */
export function windowBounds(limits: WindowLimits): WindowBounds {
  const { area, size, titleBarHeight, staysInside } = limits;
  if (staysInside) {
    return {
      left: area.left,
      top: area.top,
      right: area.right - size.width,
      bottom: area.bottom - size.height,
    };
  }
  const keepX = Math.min(titleBarReach, size.width);
  return {
    left: area.left - (size.width - keepX),
    top: area.top,
    right: area.right - keepX,
    bottom: area.bottom - titleBarHeight,
  };
}

/**
 * Allowed place for a wanted top-left place. No rounding.
 *
 * Clamp order is `Math.max(min, Math.min(wanted, max))`: when a limit range inverts (the window is
 * larger than the area, or a tiny area is narrower or shorter than the title bar's allowance), the
 * `max` of `min` collapses to `area.left`/`area.top` deterministically.
 */
export function clampWindowPlace(wanted: WindowPoint, limits: WindowLimits): WindowPoint {
  const bounds = windowBounds(limits);
  return {
    x: Math.max(bounds.left, Math.min(wanted.x, bounds.right)),
    y: Math.max(bounds.top, Math.min(wanted.y, bounds.bottom)),
  };
}
