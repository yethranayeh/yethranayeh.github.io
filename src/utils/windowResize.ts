/**
 * New place and size from a resize pull on a window frame, as pure arithmetic (no React, no DOM).
 * `start` is the window's rect when the pull began; `area` is the desktop area in the same
 * viewport pixel space.
 */
import { titleBarReach } from "./windowBounds";
import type { WindowArea, WindowPoint } from "./windowBounds";

export type ResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export type WindowRect = { x: number; y: number; width: number; height: number };

export type WindowResizeLimits = {
  area: WindowArea;
  minWidth: number;
  minHeight: number;
  titleBarHeight: number;
  /** Maximum width; defaults to the area width. */
  maxWidth?: number;
  /** Maximum height; defaults to the area height. */
  maxHeight?: number;
};

/**
 * Clamp order is `Math.max(low, Math.min(value, high))`: when a range inverts, `low` wins
 * deterministically (same convention as `clampWindowPlace`).
 */
function clampRange(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high));
}

/**
 * Width range for a pull of the east side, with the west edge `x` fixed.
 *
 * The returned range is exactly the set of widths for which `(x, width)` satisfies `windowBounds`
 * (with `staysInside: false`), inside `[0, area.right - area.left]`. For widths at or above
 * `titleBarReach` this is `width >= area.left - x + titleBarReach` when the west edge is left of
 * the area; narrower widths use `keepX = min(titleBarReach, width)`.
 */
function eastWidthRange(x: number, area: WindowArea, maxWidth: number): { low: number; high: number } {
  if (x < area.left) {
    return { low: area.left - x + titleBarReach, high: maxWidth };
  }
  if (x <= area.right - titleBarReach) {
    return { low: 0, high: maxWidth };
  }
  return { low: 0, high: area.right - x };
}

/**
 * Width range for a pull of the west side, with the east edge `right` fixed.
 * The mirror of `eastWidthRange`.
 */
function westWidthRange(right: number, area: WindowArea, maxWidth: number): { low: number; high: number } {
  if (right > area.right) {
    return { low: right - area.right + titleBarReach, high: maxWidth };
  }
  if (right >= area.left + titleBarReach) {
    return { low: 0, high: maxWidth };
  }
  return { low: 0, high: right - area.left };
}

/**
 * The rect after pulling `handle` from `pointer.start` to `pointer.current`.
 *
 * The opposite side stays put; each axis is clamped on its moving edge so that at a limit the
 * window does not slide. Values are not rounded.
 */
export function resizeWindowRect(
  start: WindowRect,
  handle: ResizeHandle,
  pointer: { start: WindowPoint; current: WindowPoint },
  limits: WindowResizeLimits,
): WindowRect {
  const dx = pointer.current.x - pointer.start.x;
  const dy = pointer.current.y - pointer.start.y;
  if (dx === 0 && dy === 0) {
    return { ...start };
  }

  const { area, minWidth, minHeight, titleBarHeight } = limits;
  const maxWidth = Math.min(area.right - area.left, limits.maxWidth ?? Infinity);
  const maxHeight = Math.min(area.bottom - area.top, limits.maxHeight ?? Infinity);

  let x = start.x;
  let y = start.y;
  let width = start.width;
  let height = start.height;

  if (handle.includes("e")) {
    const range = eastWidthRange(start.x, area, maxWidth);
    width = clampRange(start.width + dx, Math.max(minWidth, range.low), Math.min(maxWidth, range.high));
  }
  if (handle.includes("w")) {
    const right = start.x + start.width;
    const range = westWidthRange(right, area, maxWidth);
    width = clampRange(start.width - dx, Math.max(minWidth, range.low), Math.min(maxWidth, range.high));
    x = right - width;
  }
  if (handle.includes("s")) {
    height = clampRange(start.height + dy, minHeight, maxHeight);
  }
  if (handle.includes("n")) {
    const bottom = start.y + start.height;
    const low = Math.max(minHeight, bottom - (area.bottom - titleBarHeight));
    const high = Math.min(maxHeight, bottom - area.top);
    height = clampRange(start.height - dy, low, high);
    y = bottom - height;
  }

  return { x, y, width, height };
}
