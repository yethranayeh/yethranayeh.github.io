import { MAX_ICON_SLOTS } from "./cellMap";
import type { StageCaptureSource } from "./stageCapture";

const gutter = 2;

/** Each capture tile contains the icon and its caption over transparent pixels. */
export function packIconAtlas(icons: readonly StageCaptureSource[]) {
  const entries = icons.slice(0, MAX_ICON_SLOTS);
  const columns = Math.max(1, Math.ceil(Math.sqrt(entries.length)));
  const rows = Math.max(1, Math.ceil(entries.length / columns));
  const cellWidth = Math.ceil(Math.max(1, ...entries.map(({ width }) => width))) + 2 * gutter;
  const cellHeight = Math.ceil(Math.max(1, ...entries.map(({ height }) => height))) + 2 * gutter;
  const tiles = entries.map((bounds, index) => ({
    bounds,
    source: {
      ...bounds,
      x: (index % columns) * cellWidth + gutter,
      y: Math.floor(index / columns) * cellHeight + gutter,
    },
  }));
  return { width: columns * cellWidth, height: rows * cellHeight, tiles };
}

export type IconAtlas = ReturnType<typeof packIconAtlas>;
