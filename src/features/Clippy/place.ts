// Where he stands. Numbers only, no page code.
import type { Rect } from "./idle";

// lookAt already lives in idle.ts.
export { lookAt } from "./idle";

const covers = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// The place nearest to "home" that no window covers. Home if it is free, or if nothing is.
//   home { x, y, w, h }, windows the same, stage { x, y, w, h }
export function freePlace(home: Rect, windows: readonly Rect[], stage: Rect): Rect {
  const free = (p: Rect) => !windows.some((w) => covers(p, w));
  if (free(home)) return home;
  // Only places that touch an edge of a window or of the stage can be the nearest ones.
  const xs = [home.x, stage.x, stage.x + stage.w - home.w],
    ys = [home.y, stage.y, stage.y + stage.h - home.h];
  for (const w of windows) {
    xs.push(w.x - home.w, w.x + w.w);
    ys.push(w.y - home.h, w.y + w.h);
  }
  let best = home,
    way = Infinity;
  for (const x of xs)
    for (const y of ys) {
      const p = { ...home, x, y },
        d = Math.hypot(x - home.x, y - home.y);
      if (
        x < stage.x ||
        y < stage.y ||
        x + home.w > stage.x + stage.w ||
        y + home.h > stage.y + stage.h
      )
        continue;
      if (d < way && free(p)) {
        best = p;
        way = d;
      }
    }
  return best;
}
