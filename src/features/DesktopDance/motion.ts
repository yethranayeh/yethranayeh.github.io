import { regionSeed, type DanceMode } from "./cellMap";

type SurfaceKind = "icons" | "window";

export type DanceFrame = {
  bands: readonly [number, number, number];
  /** Seconds since the latest two actual onsets. */
  beats: readonly [number, number];
  intensity: number;
};

export const attack = 0.065;
export const release = 0.38;
export const stagger = 0.07;

export function motionRange(mode: DanceMode) {
  return mode === "subtle"
    ? { iconLift: 8, windowLift: 4, iconBend: 2, windowBend: 2.5 }
    : { iconLift: 14, windowLift: 9, iconBend: 4, windowBend: 5 };
}

function smoothstep(start: number, end: number, value: number) {
  const progress = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

function pulse(beat: number, delay: number) {
  const age = beat - delay;
  return smoothstep(0, attack, age) * (1 - smoothstep(attack, release, age));
}

function motionAmount(frame: DanceFrame, kind: SurfaceKind, seed: number) {
  const [bass, mid, high] = frame.bands;
  const body = kind === "window" ? bass * 0.72 + mid * 0.28 : bass * 0.45 + mid * 0.4 + high * 0.15;
  const delay = seed * stagger;
  const lift = Math.max(pulse(frame.beats[0], delay), pulse(frame.beats[1], delay));
  return frame.intensity * Math.min(1, smoothstep(0.08, 0.75, body) * 0.32 + lift * 0.82);
}

export type LiveSurface = { element: HTMLElement; id: string; kind: SurfaceKind };

export function animateLiveSurfaces(surfaces: readonly LiveSurface[], mode: DanceMode) {
  const range = motionRange(mode);
  const animations = surfaces
    .filter(({ kind }) => mode !== "windows" || kind === "window")
    .map(({ element, id, kind }) => {
      const seed = regionSeed(id);
      const isWindow = kind === "window";
      const rise = isWindow ? range.windowLift : range.iconLift;
      const stretch = isWindow ? range.windowBend / 270 : range.iconBend / 105;
      // Individual transforms compose with the window's existing drag transform.
      const animation = element.animate(
        [
          { translate: "0px 0px", scale: "1 1" },
          { translate: `${(seed - 0.5) * 2}px ${-rise}px`, scale: `1 ${1 + stretch}` },
        ],
        { duration: 1000, fill: "both" },
      );
      animation.pause();
      animation.currentTime = 0;
      return { animation, kind, seed };
    });

  return {
    draw(frame: DanceFrame) {
      for (const { animation, kind, seed } of animations) {
        const amount = motionAmount(frame, kind, seed);
        animation.currentTime = amount < 0.008 ? 0 : amount * 1000;
      }
    },
    dispose() {
      for (const { animation } of animations) {
        animation.cancel();
      }
    },
  };
}
