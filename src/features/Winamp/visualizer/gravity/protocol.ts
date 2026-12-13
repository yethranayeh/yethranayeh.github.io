export const snapshotRate = 30;
export const snapshotInterval = 1000 / snapshotRate;
export const largeGrid = 24;
export const smallGrid = 16;

export type GravitySnapshot = {
  size: number;
  time: number;
  volume: Float32Array<ArrayBuffer>;
  shear: Float32Array<ArrayBuffer>;
  lapse: Float32Array<ArrayBuffer>;
  energy: number;
  minimumVolume: number;
  pulse: number;
  exposure: number;
};

export type GravityCommand =
  | { type: "configure"; size: typeof largeGrid | typeof smallGrid }
  | { type: "running"; value: boolean }
  | { type: "audio"; kick: number; body: number };
