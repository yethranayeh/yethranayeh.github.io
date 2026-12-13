export const reactiveModes = ["spectrum", "oscilloscope", "peakMeter", "feedback"] as const;
export const ambientModes = ["starfield", "plasma", "maze", "gravity"] as const;

export type ReactiveMode = (typeof reactiveModes)[number];
export type AmbientMode = (typeof ambientModes)[number];
export type VisualizerMode = ReactiveMode | AmbientMode;
export type GpuMode = "feedback" | "plasma" | "maze";

export function isReactive(mode: VisualizerMode): mode is ReactiveMode {
  return reactiveModes.some((candidate) => candidate === mode);
}

export function usesWebGL(mode: VisualizerMode): mode is GpuMode {
  return mode === "feedback" || mode === "plasma" || mode === "maze";
}

export function resolveMode(mode: VisualizerMode, ambientOnly: boolean): VisualizerMode {
  if (ambientModes.some((candidate) => candidate === mode)) {
    return mode;
  }
  return ambientOnly ? "starfield" : isReactive(mode) ? mode : "spectrum";
}
