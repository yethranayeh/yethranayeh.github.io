export type DanceMode = "off" | "subtle" | "full" | "windows";

export type StageRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type StageRegion = {
  id: string;
  kind: "icons" | "window" | "protected";
  rect: StageRect;
};

type Effect = 1 | 2 | 3 | 4 | 5 | 6;

const MAX_EDGE = 1024;
const GUARD_PX = 2;

function hashString(value: string): number {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function randomUnit(seed: number): number {
  let value = seed >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  return (value >>> 0) / 0x100000000;
}

function cellSeed(sectionId: string, column: number, row: number): number {
  return hashString(`${sectionId}:${column}:${row}`);
}

function pickEffect(
  seed: number,
  kind: StageRegion["kind"] | "wallpaper",
  mode: DanceMode,
): Effect | 0 {
  const choice = randomUnit(seed ^ 0x9e3779b9);

  if (mode === "off" || kind === "protected") {
    return 0;
  }

  if (mode === "subtle") {
    return kind === "wallpaper" || kind === "window" ? 4 : 0;
  }

  if (mode === "windows") {
    if (kind !== "window") {
      return 0;
    }

    return choice < 0.6 ? 1 : choice < 0.9 ? 2 : 4;
  }

  if (kind === "wallpaper" && choice < 0.7) {
    return 4;
  }

  if (choice < 0.37) {
    return 1;
  }
  if (choice < 0.64) {
    return 2;
  }
  if (choice < 0.79) {
    return 3;
  }
  if (choice < 0.91) {
    return 4;
  }
  if (choice < 0.985) {
    return 5;
  }
  return 6;
}

function bandFor(seed: number, mode: DanceMode, effect: Effect | 0): number {
  if (effect === 0) {
    return 0;
  }

  const choice = randomUnit(seed ^ 0x85ebca6b);

  if (mode === "subtle") {
    return choice < 0.72 ? 1 : 2;
  }

  return choice < 0.42 ? 1 : choice < 0.78 ? 2 : 3;
}

function gainFor(seed: number, mode: DanceMode, effect: Effect | 0): number {
  if (effect === 0) {
    return 0;
  }

  const choice = randomUnit(seed ^ 0xc2b2ae35);

  if (mode === "subtle") {
    return 18 + Math.floor(choice * 30);
  }
  if (effect === 6) {
    return 8 + Math.floor(choice * 18);
  }
  return 48 + Math.floor(choice * 112);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cellCount(value: number, preferred: number): number {
  return Math.max(1, Math.min(preferred, Math.ceil(value / 24)));
}

/**
 * Creates a deterministic low-resolution RGBA effect map for the desktop stage.
 * Coordinates and region rectangles use viewport-local CSS pixels.
 */
export function createCellMap(
  width: number,
  height: number,
  regions: readonly StageRegion[],
  mode: DanceMode,
): { width: number; height: number; pixels: Uint8Array } {
  const cssWidth = Math.max(0, Number.isFinite(width) ? width : 0);
  const cssHeight = Math.max(0, Number.isFinite(height) ? height : 0);
  const scale = Math.max(1, Math.max(cssWidth, cssHeight) / MAX_EDGE);
  const mapWidth = Math.ceil(cssWidth / scale);
  const mapHeight = Math.ceil(cssHeight / scale);
  const pixels = new Uint8Array(mapWidth * mapHeight * 4);

  if (mapWidth === 0 || mapHeight === 0 || mode === "off") {
    return { width: mapWidth, height: mapHeight, pixels };
  }

  const writeCell = (
    sectionId: string,
    kind: StageRegion["kind"] | "wallpaper",
    left: number,
    top: number,
    right: number,
    bottom: number,
    gridColumn: number,
    gridRow: number,
  ) => {
    const seed = cellSeed(sectionId, gridColumn, gridRow);
    const effect = pickEffect(seed, kind, mode);
    const band = bandFor(seed, mode, effect);
    const gain = gainFor(seed, mode, effect);
    const alpha = seed & 0xff;

    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const offset = (y * mapWidth + x) * 4;
        pixels[offset] = band;
        pixels[offset + 1] = gain;
        pixels[offset + 2] = effect;
        pixels[offset + 3] = alpha;
      }
    }
  };

  // Wallpaper is the base section, divided into four stable quadrants.
  const halfWidth = cssWidth / 2;
  const halfHeight = cssHeight / 2;
  for (let quadrantY = 0; quadrantY < 2; quadrantY += 1) {
    for (let quadrantX = 0; quadrantX < 2; quadrantX += 1) {
      const rect = {
        x: quadrantX * halfWidth,
        y: quadrantY * halfHeight,
        width: halfWidth,
        height: halfHeight,
      };
      const left = clamp(Math.floor(rect.x / scale), 0, mapWidth);
      const top = clamp(Math.floor(rect.y / scale), 0, mapHeight);
      const right = clamp(Math.ceil((rect.x + rect.width) / scale), 0, mapWidth);
      const bottom = clamp(Math.ceil((rect.y + rect.height) / scale), 0, mapHeight);
      const columns = cellCount(rect.width, 8);
      const rows = cellCount(rect.height, 6);
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const cellLeft = Math.floor(left + ((right - left) * column) / columns);
          const cellRight = Math.floor(left + ((right - left) * (column + 1)) / columns);
          const cellTop = Math.floor(top + ((bottom - top) * row) / rows);
          const cellBottom = Math.floor(top + ((bottom - top) * (row + 1)) / rows);
          writeCell(
            `wallpaper-${quadrantX}-${quadrantY}`,
            "wallpaper",
            cellLeft,
            cellTop,
            cellRight,
            cellBottom,
            column,
            row,
          );
        }
      }
    }
  }

  for (const region of regions) {
    const rect = region.rect;
    if (
      ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      continue;
    }

    const isProtected = region.kind === "protected";
    const guard = isProtected ? GUARD_PX : 0;
    const x = rect.x - guard;
    const y = rect.y - guard;
    const regionWidth = rect.width + guard * 2;
    const regionHeight = rect.height + guard * 2;
    const left = clamp(Math.floor(x / scale), 0, mapWidth);
    const top = clamp(Math.floor(y / scale), 0, mapHeight);
    const right = clamp(Math.ceil((x + regionWidth) / scale), 0, mapWidth);
    const bottom = clamp(Math.ceil((y + regionHeight) / scale), 0, mapHeight);

    if (isProtected) {
      for (let row = top; row < bottom; row += 1) {
        for (let column = left; column < right; column += 1) {
          const offset = (row * mapWidth + column) * 4;
          pixels.fill(0, offset, offset + 4);
        }
      }
      continue;
    }

    const columns = cellCount(rect.width, 8);
    const rows = cellCount(rect.height, 6);
    const isSubtleWindow = mode === "subtle" && region.kind === "window";

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const cellLeft = Math.floor(left + ((right - left) * column) / columns);
        const cellRight = Math.floor(left + ((right - left) * (column + 1)) / columns);
        const cellTop = Math.floor(top + ((bottom - top) * row) / rows);
        const cellBottom = Math.floor(top + ((bottom - top) * (row + 1)) / rows);
        const cellRegion =
          isSubtleWindow && row !== 0 && row !== rows - 1 && column !== 0 && column !== columns - 1
            ? { ...region, kind: "protected" as const }
            : region;
        writeCell(
          region.id,
          cellRegion.kind,
          cellLeft,
          cellTop,
          cellRight,
          cellBottom,
          column,
          row,
        );
      }
    }
  }

  return { width: mapWidth, height: mapHeight, pixels };
}
