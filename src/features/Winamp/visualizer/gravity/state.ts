/** The six configuration entries are followed by their six canonical momenta at each site. */
export const fieldCount = 6;
export const stateStride = 2 * fieldCount;
export const seedAmplitude = 0.05;
export const minimumVolume = 0.25;

export type GravityState = Float32Array | Float64Array;

export function createInitialState(size: number, amplitude = seedAmplitude) {
  const state = new Float32Array(size * size * stateStride);
  const middle = Math.floor(size / 2);
  for (let col = 0; col < size; col += 1) {
    const x = ((col - middle) * 2 * Math.PI) / size;
    for (let row = 0; row < size; row += 1) {
      const y = ((row - middle) * 2 * Math.PI) / size;
      const offset = (col * size + row) * stateStride;
      const shear = amplitude * (Math.cos(y) - Math.cos(x));
      // The spatial block: a shear and its inverse, starting with unit lapse (the last entry is 1).
      state[offset] = Math.exp(shear);
      state[offset + 1] = 0.5 * amplitude * Math.sin(x + y);
      state[offset + 2] = Math.exp(-shear);
      state[offset + 3] = 1;
    }
  }
  return state;
}

export function readGeometry(state: GravityState) {
  let volume = Infinity;
  let lapse = Infinity;
  for (let at = 0; at < state.length; at += stateStride) {
    const xx = state[at];
    const yy = state[at + 2];
    const determinant = xx > 0 && yy > 0 ? xx * yy - state[at + 1] ** 2 : -Infinity;
    volume = Math.min(volume, determinant);
    lapse = Math.min(lapse, state[at + 3]);
  }
  return { volume, lapse };
}
