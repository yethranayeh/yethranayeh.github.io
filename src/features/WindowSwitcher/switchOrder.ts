/**
 * Pure ordering and cycling rules for the window switcher (no React, no DOM).
 * A switcher window is anything with an id and a minimized flag.
 */

export type SwitchDirection = 1 | -1;

export type SwitcherWindow = {
  id: string;
  minimized: boolean;
};

export type SwitchChord = {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  code: string;
  /** Some macOS browsers report Option as AltGraph; Option is still the Alt key, so this is ignored. */
  altGraph?: boolean;
};

/**
 * The shortcut is Alt+Q (Shift is allowed for reverse). Ctrl+Q and Cmd+Q are not shortcuts. Do not
 * reject AltGraph: Safari/WebKit on macOS can report Option as AltGraph, while AltGr on Windows/Linux
 * already holds Ctrl and is excluded by `ctrlKey`.
 */
export function isSwitchChord(event: SwitchChord): boolean {
  return event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyQ";
}

/**
 * The frozen order shown while the switcher is open.
 *
 * Top of the Z-order comes first, with always-on-top windows ahead of ordinary ones (the same order
 * they render in). Minimized windows stay in the list, after the open windows. Stacking ids that are
 * not open windows are ignored.
 */
export function switcherOrder(
  windows: readonly SwitcherWindow[],
  stackingOrder: readonly string[],
  pinnedIds: ReadonlySet<string>,
): string[] {
  const present = new Set(windows.map((win) => win.id));
  const minimized = new Set(windows.filter((win) => win.minimized).map((win) => win.id));
  const orderedIds = [
    ...stackingOrder.filter((id) => present.has(id) && !pinnedIds.has(id)),
    ...stackingOrder.filter((id) => present.has(id) && pinnedIds.has(id)),
  ].reverse();
  return [
    ...orderedIds.filter((id) => !minimized.has(id)),
    ...orderedIds.filter((id) => minimized.has(id)),
  ];
}

/**
 * The first selected index when the switcher opens: the window after the active one for a forward
 * chord, or before it when going backward, wrapping at the ends. Without an active window, start at
 * the first item forward or the last item backward. Returns -1 for an empty list.
 */
export function initialSwitchIndex(
  order: readonly string[],
  activeId: string | null,
  direction: SwitchDirection,
): number {
  if (order.length === 0) return -1;
  const activeIndex = activeId === null ? -1 : order.indexOf(activeId);
  if (activeIndex === -1) return direction === 1 ? 0 : order.length - 1;
  return (activeIndex + direction + order.length) % order.length;
}

/** Move the selection one step, wrapping at either end. Returns -1 for an empty list. */
export function cycleSwitchIndex(index: number, count: number, direction: SwitchDirection): number {
  if (count <= 0) return -1;
  return (index + direction + count) % count;
}

/** Most icon cells the grid uses at a given viewport width. */
export function maxSwitchColumns(viewportWidth: number): 4 | 6 | 7 {
  if (viewportWidth < 420) return 4;
  if (viewportWidth < 700) return 6;
  return 7;
}
