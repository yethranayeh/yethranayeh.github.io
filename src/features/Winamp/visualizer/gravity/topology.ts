export const torusLength = 8;

/** Forward and backward incidences from numga's `waves-2d-setup`, with unit coordinate axes. */
export function createTorus(size: number) {
  const count = size * size;
  const east = new Uint16Array(count);
  const west = new Uint16Array(count);
  const north = new Uint16Array(count);
  const south = new Uint16Array(count);
  for (let x = 0; x < size; x += 1) {
    for (let y = 0; y < size; y += 1) {
      const site = x * size + y;
      east[site] = ((x + 1) % size) * size + y;
      west[site] = ((x + size - 1) % size) * size + y;
      north[site] = x * size + ((y + 1) % size);
      south[site] = x * size + ((y + size - 1) % size);
    }
  }
  const spacing = torusLength / size;
  return {
    size,
    count,
    east,
    west,
    north,
    south,
    inverseSpacing: 1 / spacing,
    cellArea: spacing ** 2,
  };
}

export type Torus = ReturnType<typeof createTorus>;
