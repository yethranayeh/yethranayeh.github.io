export type DanceMode = "off" | "subtle" | "full" | "depth" | "windows";

export type StageRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type StageRegion = {
  id: string;
  kind: "icons" | "window";
  rect: StageRect;
};

const MAX_EDGE = 1024;
export const MAX_ICON_SLOTS = 127;

function hashString(value: string): number {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

/** Stable normalized identity value shared by canvas and DOM motion paths. */
export function regionSeed(id: string): number {
  return hashString(id) / 0xffffffff;
}

export function regionSeedCode(id: string): number {
  return Math.min(126, Math.floor(regionSeed(id) * 127));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function validRect(rect: StageRect): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Creates a deterministic low-resolution motion field for actual stage regions.
 * R/G encode clamped local coordinates, B carries an icon slot or window seed,
 * and A feathers coverage around its bounds. Regions are composited in back-to-front order,
 * with an icon's bounds taking priority over another icon's padding.
 */
export function createCellMap(
  width: number,
  height: number,
  regions: readonly StageRegion[],
  mode: DanceMode,
) {
  const cssWidth = Math.max(0, Number.isFinite(width) ? width : 0);
  const cssHeight = Math.max(0, Number.isFinite(height) ? height : 0);
  const scale = Math.max(1, Math.max(cssWidth, cssHeight) / MAX_EDGE);
  const mapWidth = Math.ceil(cssWidth / scale);
  const mapHeight = Math.ceil(cssHeight / scale);
  const pixels = new Uint8Array(mapWidth * mapHeight * 4);
  const iconIds: string[] = [];

  if (mapWidth === 0 || mapHeight === 0 || mode === "off") {
    return { width: mapWidth, height: mapHeight, pixels, iconIds };
  }

  const iconBounds = new Uint8Array(mapWidth * mapHeight);
  const stepX = cssWidth / mapWidth;
  const stepY = cssHeight / mapHeight;
  for (const region of regions) {
    const rect = region.rect;
    const isIcon = region.kind === "icons";
    if (!validRect(rect) || (mode === "windows" && isIcon)) {
      continue;
    }
    // Keep room for simultaneous lift, refraction, and the color samples at an edge.
    const fullCoveragePadding = mode === "subtle" ? (isIcon ? 12 : 9) : isIcon ? 22 : 20;
    const padding = fullCoveragePadding + 8;
    const left = clamp(Math.floor((rect.x - padding) / stepX), 0, mapWidth);
    const top = clamp(Math.floor((rect.y - padding) / stepY), 0, mapHeight);
    const right = clamp(Math.ceil((rect.x + rect.width + padding) / stepX), 0, mapWidth);
    const bottom = clamp(Math.ceil((rect.y + rect.height + padding) / stepY), 0, mapHeight);
    if (isIcon && iconIds.length === MAX_ICON_SLOTS) {
      continue;
    }
    const regionCode = isIcon ? iconIds.length + 1 : 128 + regionSeedCode(region.id);
    if (isIcon) {
      iconIds.push(region.id);
    }

    for (let y = top; y < bottom; y += 1) {
      const sampleY = (y + 0.5) * stepY;
      const localY = clamp((sampleY - rect.y) / rect.height, 0, 1);
      const outsideY = Math.max(rect.y - sampleY, sampleY - (rect.y + rect.height), 0);

      for (let x = left; x < right; x += 1) {
        const sampleX = (x + 0.5) * stepX;
        const outsideX = Math.max(rect.x - sampleX, sampleX - (rect.x + rect.width), 0);
        const distance = Math.hypot(outsideX, outsideY);
        const inside = distance === 0;
        const pixel = y * mapWidth + x;
        if (distance > padding || (isIcon && !inside && iconBounds[pixel])) {
          continue;
        }

        const coverage =
          distance <= fullCoveragePadding
            ? 1
            : 1 - smoothstep(fullCoveragePadding, padding, distance);
        if (coverage <= 0) {
          continue;
        }

        const localX = clamp((sampleX - rect.x) / rect.width, 0, 1);
        const offset = pixel * 4;
        pixels[offset] = Math.round(localX * 255);
        pixels[offset + 1] = Math.round(localY * 255);
        pixels[offset + 2] = regionCode;
        pixels[offset + 3] = Math.round(coverage * 255);
        iconBounds[pixel] = isIcon && inside ? 1 : 0;
      }
    }
  }

  return { width: mapWidth, height: mapHeight, pixels, iconIds };
}
