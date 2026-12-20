// The shutdown sequence (PORT-82) as a timeline: which moment of the stand-up shows, and how the screen looks.
// Timings and the screen's traits come from the shutdown test page the owner approved (review/shutdown/ in
// ../white-room): morph option 2, bloom 0.30, the screen on for good.

/** How the screen looks; each trait runs from 0 (the flat page) to its full value. */
export type Look = {
  bow: number;
  glow: number;
  glowRadius: number;
  scan: number;
  vignette: number;
  lift: number;
  raster: number;
  /** Where the one roll of the vertical hold is, 0 to 1; 0 and 1 show none. */
  roll: number;
  /** How much of the room shows: its reflection in the glass before the stand-up, all of it after. */
  room: number;
};

export const FLAT: Look = {
  bow: 0,
  glow: 0,
  glowRadius: 1,
  scan: 0,
  vignette: 0,
  lift: 0,
  raster: 0,
  roll: 0,
  room: 0,
};
const BLOOM = 0.3;
const LIT = { bow: 0.09, glow: BLOOM, scan: 1, vignette: 1, lift: 1, raster: 1 };
type Trait = keyof typeof LIT;
const TRAITS = Object.keys(LIT) as Trait[];

const FPS = 24;
const STAND_UP_FRAMES = 180;
/** Length of the stand-up in seconds. */
export const STAND_UP = STAND_UP_FRAMES / FPS;
/** The shutdown text holds at least this long before the screen wakes. */
export const TEXT_HOLD = 2.5;
/** Before the text: the dot-matrix atom spins on black, fades out, and the text fades in (seconds). */
export const ATOM_SPIN = 1.2;
export const ATOM_FADE = 0.3;

/**
 * On a phone the screen is taller than the glass, so the first moments start with a narrower view that the glass
 * fills, and widen to the phone's 70 degrees over the stand-up's first second. `top` and `bottom` are where the
 * glass's outline falls at the normal view, from the screen's centre in screen heights (top negative). The zoom
 * leaves a 2% margin, so no bezel shows at either edge.
 */
export function startZoom(top: number, bottom: number) {
  const reach = Math.min(-top, bottom);
  return reach > 0 ? Math.max(1, 0.51 / reach) : 1;
}

/** The zoom at a moment of the stand-up, from the start zoom down to none after its first second. */
export function zoomAt(standUp: number, start: number) {
  const away = 1 - ease(Math.min(1, Math.max(0, standUp)));
  return 1 + (start - 1) * away;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const scaled = (v: number) =>
  Object.fromEntries(TRAITS.map((k) => [k, LIT[k] * v])) as Pick<Look, Trait>;

/** The flat page realising it is a tube, u from 0 to 1. */
function waking(u: number): Partial<Look> {
  const a = ease(span(u, 0, 0.7));
  const s = span(u, 0.05, 1);
  const settle = 1 - Math.exp(-5 * s) * Math.cos(9 * s); // a small overshoot
  return {
    lift: a,
    raster: a,
    vignette: a,
    glow: BLOOM * ease(span(u, 0.1, 0.8)),
    scan: ease(span(u, 0.3, 1)),
    bow: LIT.bow * settle,
    roll: span(u, 0.15, 0.85),
  };
}

/** During the stand-up the screen-wide traits let go over the first half second; the bloom stays with the letters. */
function standingUp(standUp: number): Look {
  const frame = standUp * FPS;
  const r = 1 - ease(span(frame, 0, 12));
  return {
    ...FLAT,
    ...scaled(r),
    glow: BLOOM,
    glowRadius: 1 - 0.7 * ease(span(frame, 0, 70)),
    room: 1,
  };
}

export type Moment = {
  /** Seconds into the stand-up. */
  standUp: number;
  look: Look;
  /** With reduced motion the stand-up is a cross-fade: this much of `fadeTo` shows over `standUp`. */
  fade?: { to: number; amount: number };
};

type Segment = { dur: number; at: (u: number) => Moment };

const still = (look: Look, standUp = 0): Moment => ({ standUp, look });

function forward(calm: boolean): Segment[] {
  return [
    calm
      ? { dur: 1, at: (u) => still({ ...FLAT, ...scaled(ease(u)) }) }
      : { dur: 1.8, at: (u) => still({ ...FLAT, ...waking(u) }) },
    { dur: 0.5, at: () => still({ ...FLAT, ...scaled(1) }) },
    { dur: 2.6, at: (u) => still({ ...FLAT, ...scaled(1), room: ease(u) }) },
    { dur: 1.2, at: () => still({ ...FLAT, ...scaled(1), room: 1 }) },
    calm
      ? {
          dur: 2,
          at: (u) => ({
            ...still({ ...FLAT, ...scaled(1), room: 1 }),
            fade: { to: STAND_UP, amount: ease(u) },
          }),
        }
      : { dur: STAND_UP, at: (u) => ({ standUp: u * STAND_UP, look: standingUp(u * STAND_UP) }) },
  ];
}

function back(calm: boolean): Segment[] {
  return [
    calm
      ? {
          dur: 2,
          at: (u) => ({
            ...still({ ...FLAT, ...scaled(1), room: 1 }),
            fade: { to: STAND_UP, amount: 1 - ease(u) },
          }),
        }
      : {
          dur: STAND_UP,
          at: (u) => ({ standUp: (1 - u) * STAND_UP, look: standingUp((1 - u) * STAND_UP) }),
        },
    { dur: 2, at: (u) => still({ ...FLAT, ...scaled(1), room: 1 - ease(u) }) },
    { dur: 1.2, at: (u) => still({ ...FLAT, ...scaled(1 - ease(u)) }) },
    { dur: 0.9, at: () => still(FLAT) },
  ];
}

export type Timeline = { duration: number; at: (t: number) => Moment };

function timeline(segments: Segment[]): Timeline {
  const duration = segments.reduce((sum, s) => sum + s.dur, 0);
  return {
    duration,
    at(t) {
      let start = 0;
      for (const s of segments) {
        if (t < start + s.dur) return s.at(Math.max(0, (t - start) / s.dur));
        start += s.dur;
      }
      const last = segments[segments.length - 1];
      return last.at(1);
    },
  };
}

/** From the flat shutdown text to the desk view. */
export const wakeAndStand = (calm: boolean) => timeline(forward(calm));
/** From the desk view back into the flat shutdown text. */
export const sitAndSettle = (calm: boolean) => timeline(back(calm));
/** The desk view, where the forward timeline stops. */
export const atDesk = (calm: boolean): Moment =>
  calm ? { standUp: STAND_UP, look: standingUp(STAND_UP) } : wakeAndStand(false).at(Infinity);
