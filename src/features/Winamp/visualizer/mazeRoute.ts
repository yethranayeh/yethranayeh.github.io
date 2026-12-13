type Point = readonly [number, number];

export const mazeSize = 15;
export const walls = new Uint8Array(mazeSize ** 2).fill(255);
const corners: Point[] = [
  [1, 1],
  [9, 1],
  [9, 4],
  [13, 4],
  [13, 11],
  [9, 11],
  [9, 13],
  [2, 13],
  [2, 9],
  [5, 9],
  [5, 5],
  [1, 5],
  [1, 1],
];

function carve(points: Point[]) {
  const cells: Point[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = points[index - 1];
    const [endX, endY] = points[index];
    const stepX = Math.sign(endX - x);
    const stepY = Math.sign(endY - y);
    const length = Math.abs(endX - x) + Math.abs(endY - y);
    for (let step = 0; step < length; step += 1) {
      const col = x + step * stepX;
      const row = y + step * stepY;
      walls[row * mazeSize + col] = 0;
      cells.push([col + 0.5, row + 0.5]);
    }
    walls[endY * mazeSize + endX] = 0;
  }
  return cells;
}

const route = carve(corners);
carve([
  [6, 1],
  [6, 3],
]);
carve([
  [11, 4],
  [11, 8],
  [9, 8],
  [9, 6],
]);
carve([
  [2, 11],
  [7, 11],
  [7, 9],
]);
carve([
  [13, 9],
  [11, 9],
]);

function pointAt(distance: number): Point {
  const offset = (distance + route.length) % route.length;
  const index = Math.floor(offset);
  const weight = offset - index;
  const a = route[index];
  const b = route[(index + 1) % route.length];
  return [a[0] + (b[0] - a[0]) * weight, a[1] + (b[1] - a[1]) * weight];
}

export function mazeCamera(seconds: number) {
  const distance = 0.35 + seconds * 1.15;
  const center = pointAt(distance);
  const before = pointAt(distance - 0.28);
  const after = pointAt(distance + 0.28);
  const destination = pointAt(distance + 0.74);
  const x = (before[0] + 2 * center[0] + after[0]) * 0.25;
  const y = (before[1] + 2 * center[1] + after[1]) * 0.25;
  const dx = destination[0] - x;
  const dy = destination[1] - y;
  const length = Math.hypot(dx, dy);
  return { x, y, forwardX: dx / length, forwardY: dy / length };
}
