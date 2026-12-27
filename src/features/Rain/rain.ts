// Rain in front of the desktop for twenty seconds, a drizzle first: small slow drops far off, big quick ones near.
// The near ones burst on the taskbar and on the windows; from a window's top the water drips off at both corners.
// While it lasts Clippy holds his sheet over his head.
import type { RainDesk, Rect } from "./desk";
import { SHELTER_ART } from "./shelterArt";
import {
  createSheetLoudness,
  RAIN_SECONDS,
  rainStrength,
  SHELTER_FROM,
  SHELTER_UNTIL,
  STILL_SECONDS,
} from "./timing";

export const DEFAULT_WIND = 0.12;

export type RainRun = { stopCalm(): void };

type Drop = {
  x: number;
  y: number;
  v: number;
  big?: boolean;
  end: number;
  on: "floor" | "win" | "bar";
  fall?: boolean;
  mayHit?: boolean;
  win?: string;
};

type FarDrop = { x: number; y: number; v: number; end: number };
type Splash = { x: number; y: number; vx: number; vy: number; t: number };
type Run = { x: number; way: number; v: number; win: string };

let raining = false;

export function startRain(desk: RainDesk, options?: { wind?: number; onEnd?: () => void }): RainRun | null {
  if (raining) return null;
  raining = true;
  if (desk.still) return startStill(desk, options);
  const T = desk, { S, Art } = T, G = new T.Group(), c = Art.make(T.cw, T.ch), x = c.getContext("2d")!, W = c.width, H = c.height;
  c.className = "layer"; c.style.cssText = "z-index:12;width:" + W * S + "px;height:" + H * S + "px"; T.stage.append(c);
  const most = Math.min(330, Math.round(W / 2)) * (T.still ? 0.5 : 1), drops: Drop[] = [], far: FarDrop[] = [], splashes: Splash[] = [], runs: Run[] = [], box = Art.box;
  const sound = T.sound;
  const base = options?.wind ?? DEFAULT_WIND;
  let t = 0, owed = 0, owedFar = 0, pool = 0, wind = base, stopping = false;
  const film = new Map<string, [number, number]>(); // water waiting at each window's two upper corners
  const burst = (a: number, y: number, n = 3) => { for (let k = 0; k < n; k++) splashes.push({ x: a, y: y - 1, vx: (k - (n - 1) / 2) * 26 + (Math.random() - 0.5) * 20, vy: -26 - Math.random() * 40, t: 0.26 }); };
  if (!T.game) T.clippy.play("LookUpLeft", { cut: true, atMost: 2200 });
  // The last number: how many drops hit the sheet each second in the full shower.
  const shelter = T.idle ? shelterOf(T, { drops, splashes }, (most * 1.7 * 57 * 0.6) / (W + 70)) : null;
  G.each((dt) => {
    t += dt;
    wind = base + 0.05 * Math.sin(t * 0.7) + 0.03 * Math.sin(t * 1.9);
    if (shelter) shelter.step(dt, t);
    const hard = rainStrength(t), bar = T.bar, rects = T.windows;
    sound.set(2600, 0.3 * Math.sqrt(rainStrength(t - 0.7))); // heard when the drops land, not when they start to fall
    for (owedFar += dt * most * 1.8 * hard; owedFar > 1; owedFar--) far.push({ x: Math.random() * (W + 70), y: -4, v: 170 + Math.random() * 60, end: H * (0.35 + Math.random() * 0.65) });
    for (owed += dt * most * 1.7 * hard; owed > 1; owed--) {
      const d: Drop = { x: Math.random() * (W + 70), y: -8, v: 360 + Math.random() * 150, big: Math.random() < 0.35, end: H - 1 - Math.random() * 7, on: "floor" };
      // Two in three meet something on their way down: the lip of the bar, or a window's upper edge.
      if (Math.random() < 0.66) {
        d.mayHit = true;
        const at = (y: number) => d.x - (y + 8) * wind;
        // The taskbar lies above every window, so four in ten of the drops over a window pass it.
        const overWindow = rects.some((r) => at(r.y / S) > r.x / S && at(r.y / S) < (r.x + r.w) / S);
        if (at(bar.y / S) > bar.left / S && (!overWindow || Math.random() < 0.6 || (bar.y > 0 && rects.some((r) => bar.y < r.y)))) { d.end = bar.y > 0 ? bar.y / S + 1 : 27 - Math.random() * 3; d.on = "bar"; }
      }
      drops.push(d);
    }
    for (let i = far.length; i--;) { const d = far[i], was = d.y; d.y += d.v * dt; d.x -= d.v * wind * dt; if (d.y > d.end || (shelter && shelter.stops(d.x, was, d.y) !== null)) far.splice(i, 1); }
    for (let i = drops.length; i--;) {
      const d = drops[i], was = d.y; d.y += d.v * dt; d.x -= d.v * (d.fall ? 0 : wind) * dt;
      if (d.fall) d.v += 500 * dt;
      const roof = shelter ? shelter.stops(d.x, was, d.y) : null;
      if (roof !== null) { drops.splice(i, 1); burst(d.x, roof, d.big ? 5 : 3); shelter!.hit(d.big); continue; }
      if (d.mayHit && d.on === "floor") {
        let hit: Rect | null = null;
        for (const r of rects) {
          const top = r.y / S;
          if (was <= top && d.y >= top && d.x > r.x / S && d.x < (r.x + r.w) / S && (!hit || top < hit.y / S)) hit = r;
        }
        if (hit) { d.end = hit.y / S; d.on = "win"; d.win = hit.id; }
      }
      if (d.y < d.end) continue;
      drops.splice(i, 1); burst(d.x, d.end, d.big ? 4 : 3);
      if (d.on === "floor") pool = Math.min(1, pool + 0.3 / most);
      if (d.on === "win" && runs.length < 60) {
        const w = rects.find((r) => r.id === d.win);
        if (w) {
          const l = w.x / S, r = (w.x + w.w) / S;
          runs.push({ x: d.x, way: d.x < (l + r) / 2 ? -1 : 1, v: 14 + Math.random() * 22, win: w.id });
        }
      }
    }
    for (let i = runs.length; i--;) { // along the window's edge to the nearer corner
      const r = runs[i], w = rects.find((q) => q.id === r.win);
      if (!w) { runs.splice(i, 1); continue; }
      const left = w.x / S, right = (w.x + w.w) / S;
      r.v += 26 * dt; r.x += r.way * r.v * dt;
      if (r.x < left || r.x > right) {
        runs.splice(i, 1);
        const f = film.get(r.win) ?? [0, 0];
        f[r.way < 0 ? 0 : 1] += 0.5;
        film.set(r.win, f);
      }
    }
    for (const w of rects) {
      const left = w.x / S, right = (w.x + w.w) / S, top = w.y / S;
      const f = film.get(w.id) ?? [0, 0];
      for (const k of [0, 1] as const) if (f[k] >= 1) { f[k] -= 1; film.set(w.id, f); drops.push({ x: k ? right : left - 1, y: top + 4, v: 20, fall: true, big: true, end: H - 1 - Math.random() * 5, on: "floor" }); }
    }
    for (const id of [...film.keys()]) if (!rects.some((w) => w.id === id)) film.delete(id);
    for (let i = runs.length; i--;) if (!rects.some((w) => w.id === runs[i].win)) runs.splice(i, 1);
    for (let i = splashes.length; i--;) { const s = splashes[i]; s.t -= dt; s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.t < 0) splashes.splice(i, 1); }
    if (t > RAIN_SECONDS - 0.5) pool -= dt * 0.28;
    if (t > RAIN_SECONDS && !drops.length && !far.length && !runs.length && !splashes.length && pool <= 0 && !(shelter && shelter.busy)) end();
  });
  G.paint = (now) => {
    x.clearRect(0, 0, W, H);
    for (const d of far) box(x, "#6699cc", d.x, d.y - 3, 1, 3);
    if (pool > 0) {
      const deep = Math.ceil(pool * 4);
      for (let j = 0; j < deep; j++) { const w = W * 0.5 * Math.min(1, pool * 1.5) * (1 - j * 0.07), a = W / 2; for (let i = Math.round(a - w + Math.sin(j * 3) * 5); i < a + w; i++) { const e = Math.min(i - a + w, a + w - i); if (e < 14 && (i + j) & 1) continue; const q = j === deep - 1 ? "#ccffff" : ((i + Math.floor(now * 9)) % 17 < 5 && j === 1) ? "#ffffff" : "#6699cc"; box(x, q, i, H - 1 - j, 1, 1); } }
    }
    const rects = T.windows;
    for (const r of runs) {
      const w = rects.find((q) => q.id === r.win);
      if (!w) continue;
      const top = w.y / S;
      box(x, "#99ccff", r.x - 2, top - 1, 4, 1); box(x, "#ffffff", r.x + r.way, top - 1, 1, 1);
    }
    for (const w of rects) {
      const top = w.y / S, left = w.x / S, right = left + w.w / S;
      const f = film.get(w.id), wet = runs.some((r) => r.win === w.id);
      for (const k of [0, 1] as const) if (wet || (f !== undefined && f[k] >= 0.5)) { const a = k ? right - 1 : left - 1; box(x, "#99ccff", a, top - 1, 2, 3); if (f !== undefined && f[k] >= 0.5) box(x, "#ffffff", a, top + 2, 2, 2); }
    }
    for (const d of drops) {
      if (d.fall) { box(x, "#99ccff", d.x, d.y - 3, 2, 3); box(x, "#ffffff", d.x, d.y - 1, 2, 1); continue; }
      const w = d.big ? 2 : 1, long = d.big ? 9 : 6, lean = Math.round(long * wind);
      box(x, "#99ccff", d.x + lean, d.y - long, w, long - 3); box(x, "#ffffff", d.x, d.y - 3, w, 3);
    }
    for (const s of splashes) box(x, "#ccffff", s.x, s.y, 1, 1);
  };
  function end() { if (shelter) shelter.drop(); T.paper(0); sound.stop(); G.stop(); c.remove(); see.disconnect(); raining = false; options?.onEnd?.(); }
  let first = true;
  const see = new ResizeObserver(() => { if (first) { first = false; return; } end(); });
  see.observe(T.stage);
  return {
    stopCalm() {
      if (stopping) return;
      stopping = true;
      if (shelter) shelter.drop();
      t = Math.max(t, RAIN_SECONDS);
    },
  };
}

// Reduced motion: no rain canvas and no drops, only the picture of Clippy under his sheet with its line.
function startStill(T: RainDesk, options?: { onEnd?: () => void }): RainRun {
  const G = new T.Group();
  const shelter = shelterOf(T, { drops: [], splashes: [] });
  let t = 0, stopping = false;
  G.each((dt) => {
    t += dt;
    const hard = Math.min(1, t / 1.5, Math.max(0, (STILL_SECONDS - t) / 2));
    T.sound.set(2600, 0.3 * hard);
    if (shelter) shelter.step(dt, t);
    if (t > STILL_SECONDS && !(shelter && shelter.busy)) end();
  });
  function end() { if (shelter) shelter.drop(); T.paper(0); T.sound.stop(); G.stop(); see.disconnect(); raining = false; options?.onEnd?.(); }
  let first = true;
  const see = new ResizeObserver(() => { if (first) { first = false; return; } end(); });
  see.observe(T.stage);
  return {
    stopCalm() {
      if (stopping) return;
      stopping = true;
      if (shelter) shelter.drop();
      t = Math.max(t, STILL_SECONDS);
    },
  };
}

// Clippy under his own sheet. He is cut from his original frames (GestureUp), the sheet is the one he stands on,
// and both are drawn at his size on one canvas lying over his place; his own canvas is hidden meanwhile.
// A game starting ends it at once, for this shower.
function shelterOf(T: RainDesk, rain: { drops: Drop[]; splashes: Splash[] }, hitsPerSecond = 1) {
  const { S, Art } = T, L = T.lines, own = T.clippyBox.firstElementChild!;
  // The canvas reaches LEFT and UP beyond his picture. MID is where his wire ends and holds the sheet.
  const W = 124, H = 93, LEFT = 10, UP = 20, MID = 58, HALF = 57, DOWN = 12;
  const c = Art.make(W + 2 * LEFT, H + UP), x = c.getContext("2d")!;
  c.className = "layer"; c.style.zIndex = "4";
  const art = new Image(); art.src = SHELTER_ART;
  const mine = [...L.rain, L.rainRoof, L.rainSoak, L.rainDry];
  const tell = (text: string) => { if (!T.said || mine.includes(T.said)) T.say(text, { buttons: L.back ? [[L.back, null]] : [] }); };
  // cell 0 is the sheet, then GestureUp 1, 2, 3, 4, 5, 6, 7, 9 and the blink, 8
  const him = (cell: number, dy: number) => x.drawImage(art, cell * W, 0, W, H, LEFT, UP + dy, W, H);
  const sheet = (y: number, h: number) => x.drawImage(art, 0, 21, W, 70, LEFT, UP + y, W, h);
  // The pull, one row each: his cell, how far he has sunk, then where the sheet is (null: it is the roof by now).
  const PULL: [number, number, number | null, number][] = [[1, 0, 21, 70], [2, 0, 8, 66], [3, 3, -3, 50], [4, 6, -8, 32], [6, 9, null, 12], [8, DOWN, null, 0]];
  const STEP = 0.13, UNDER = SHELTER_FROM, OFF = SHELTER_UNTIL, SHAKE = 0.9;
  const loudness = createSheetLoudness(hitsPerSecond);
  let t = 0, k = -1, on = false, over = false, wet = 0, jolt = 0, drip = 0.4, said = 0, roof: { low: number; x: number; y: number } | null = null, side = 0;

  // Soaked paper is one step darker, in the colours the sheet has already.
  const SOAKED: Record<string, string> = { "#ffffcc": "#cccc99", "#ffff99": "#cccc99", "#e7e7d6": "#ada990", "#c0dcc0": "#ada990", "#ccff99": "#999966", "#cccc99": "#999966", "#efd6c6": "#cc9999", "#ada990": "#868668", "#b2b2b2": "#868686", "#969696": "#666666", "#999999": "#666666" };
  const noise = (i: number, j: number) => { const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return n - Math.floor(n); };
  // u runs from -1 at the left corner to 1 at the right one. The corners hang lower the wetter it is.
  const top = (u: number, low: number) => low + 9 * u * u + (3 + 17 * wet) * u * u * u * u * u * u + u;
  const thick = (u: number) => 20 - 5 * u * u;
  function arch(low: number, shift: number) {
    for (let i = -HALF; i <= HALF; i++) {
      const u = i / HALF, y = Math.round(top(u, low)), h = Math.round(thick(u)), px = LEFT + MID + i + shift;
      // The margin line runs down the sheet a little aslant, as on the one he stands on.
      for (let j = 0; j < h; j++) {
        const margin = i === -36 - (j >> 1);
        let q = j % 5 === 3 ? (Math.abs(u) < 0.6 ? "#c0dcc0" : "#ada990") : Math.abs(u) + j / 60 > 0.78 ? "#cccc99" : Math.abs(u) > 0.55 && (i + j) & 1 ? "#cccc99" : "#ffffcc";
        if (margin) q = "#cc9999";
        if (j === h - 1) q = "#666666"; else if (j >= h - 4) q = j === h - 4 ? "#999966" : "#ada990"; else if (j === 0) q = "#969696";
        // Dark patches, from the corners inwards.
        if (wet * 1.5 - (1 - Math.abs(u)) * 0.45 > 0.6 * noise(i >> 3, j >> 2) + 0.4 * noise(i, j)) q = SOAKED[q] || q;
        Art.box(x, q, px, UP + y + j, 1, 1);
      }
      if (Math.abs(i) === HALF) Art.box(x, "#666666", px, UP + y, 1, h);
    }
  }
  function paint() {
    if (!on) return;
    c.style.left = T.clippyBox.offsetLeft - LEFT + "px"; c.style.top = T.clippyBox.offsetTop - UP + "px";
    x.clearRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = false;
    const back = k >= 0; // on the way back the same steps run the other way
    const step = T.still ? 5 : back ? Math.max(0, 5 - Math.floor(Math.max(0, k - SHAKE) / STEP)) : Math.min(5, Math.floor((t - UNDER) / STEP));
    let [cell, sunk, y, more] = PULL[step];
    const under = step === 5 && !back && !T.still;
    if (under && t % 3.7 > 3.55) cell = 9;
    const shake = back && k < SHAKE ? [-3, 3, -3, 3, -2, 2, -1, 1, 0][Math.floor((k / SHAKE) * 9)] : 0;
    if (y !== null) sheet(y, more);
    him(cell, sunk);
    roof = y === null ? { low: more + (jolt > 0 ? 1 : 0), x: c.offsetLeft + LEFT + MID + shake, y: c.offsetTop + UP } : null;
    if (roof) arch(roof.low, shake);
  }

  function drop() {
    over = true; roof = null;
    if (!on) return;
    on = false; T.paper(0); c.remove(); own.style.visibility = "";
    T.roof = 0; T.placeBubble();
  }
  return {
    get busy() { return !over; },
    drop,
    step(dt: number, at: number) {
      if (over) return;
      if (!T.idle) { drop(); return; }
      t = at; jolt -= dt;
      if (!on) {
        if (!(T.still || t >= UNDER) || !art.complete || !art.naturalWidth) return;
        on = true; if (T.still) { wet = 0.4; T.paper(0.6); }
        T.stage.append(c); own.style.visibility = "hidden";
        T.roof = 6; T.placeBubble();
      }
      if (T.still) { if (t > STILL_SECONDS) drop(); else paint(); if (on && !said && t > 3) { said = 1; tell(L.rainRoof); } return; }
      T.paper(loudness.step(dt));
      wet = Math.max(0, Math.min(1, (t - UNDER - 1.7) / 10.5));
      if (t > OFF) {
        const was = k;
        k = k < 0 ? 0 : k + dt;
        if (k < SHAKE) {
          wet = Math.max(0, 1 - k / SHAKE);
          // Water flies off both sides as he shakes it.
          if (roof && Math.floor(k * 11) !== Math.floor(was * 11)) for (let n = 0; n < 6; n++) { const way = n % 2 ? 1 : -1; rain.splashes.push({ x: (roof.x + way * (20 + Math.random() * 36)) / S, y: (roof.y + 8 + Math.random() * 14) / S, vx: way * (30 + Math.random() * 50), vy: -20 - Math.random() * 45, t: 0.35 }); }
        } else wet = 0;
        if (k > SHAKE + 6 * STEP) { drop(); tell(L.rainDry); return; }
      } else {
        if (!said && t > UNDER + 1.9) { said = 1; tell(L.rainRoof); }
        if (said === 1 && t > UNDER + 8.7) { said = 2; tell(L.rainSoak); }
        // Heavy drops let go of the two corners, more often the longer it rains.
        drip -= dt;
        if (roof && wet > 0.1 && drip <= 0) {
          drip = 0.5 - 0.35 * wet; side = 1 - side;
          const u = side ? 1 : -1;
          rain.drops.push({ x: (roof.x + u * HALF - (side ? 0 : 2)) / S, y: (roof.y + top(u, roof.low) + thick(u) + 4) / S, v: 20, fall: true, end: (roof.y - UP + T.clippyBox.offsetHeight + 20) / S, on: "floor" });
        }
      }
      paint();
    },
    // The height (in rain pixels) at which a drop that fell from y0 to y1 meets the roof, or null.
    stops(dx: number, y0: number, y1: number) {
      if (!roof) return null;
      const u = (dx * S - roof.x) / HALF;
      if (u < -1 || u > 1) return null;
      const y = (roof.y + top(u, roof.low)) / S;
      return y0 <= y && y1 > y ? y : null;
    },
    hit(big: boolean | undefined) { loudness.hit(); if (big) jolt = 0.07; },
  };
}
