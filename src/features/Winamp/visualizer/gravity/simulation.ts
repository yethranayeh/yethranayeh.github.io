import { smallGrid, snapshotRate, type GravitySnapshot } from "./protocol";
import { createInitialState, minimumVolume, readGeometry, stateStride } from "./state";
import { createStepper, midpointPasses, stepsPerSnapshot } from "./stepper";
import { createTorus } from "./topology";

export const gravityStep = 1 / (snapshotRate * stepsPerSnapshot);

const kickVolumeFloor = 0.35;
const maxShearImpulse = 0.00055;

function resample(state: Float32Array, from: number, to: number) {
  const output = new Float32Array(to * to * stateStride);
  for (let x = 0; x < to; x += 1) {
    const sourceX = (x * from) / to;
    const col = Math.floor(sourceX);
    const fx = sourceX - col;
    const nextCol = (col + 1) % from;
    for (let y = 0; y < to; y += 1) {
      const sourceY = (y * from) / to;
      const row = Math.floor(sourceY);
      const fy = sourceY - row;
      const nextRow = (row + 1) % from;
      const at = (x * to + y) * stateStride;
      for (let field = 0; field < stateStride; field += 1) {
        const a = state[(col * from + row) * stateStride + field];
        const b = state[(nextCol * from + row) * stateStride + field];
        const c = state[(col * from + nextRow) * stateStride + field];
        const d = state[(nextCol * from + nextRow) * stateStride + field];
        const top = a + fx * (b - a);
        const bottom = c + fx * (d - c);
        output[at + field] = top + fy * (bottom - top);
      }
    }
  }
  return output;
}

function injectShear(state: Float32Array, size: number, phase: number, amount: number) {
  for (let x = 0; x < size; x += 1) {
    const waveX = (2 * Math.PI * x) / size;
    for (let y = 0; y < size; y += 1) {
      const waveY = (2 * Math.PI * y) / size;
      const at = (x * size + y) * stateStride;
      // Both polarizations have zero spatial mean. The diagonal kick is trace-free.
      const diagonal = 0.5 * amount * (Math.cos(waveX + phase) - Math.cos(waveY - phase));
      state[at + 6] += diagonal;
      state[at + 7] += amount * Math.sin(waveX + waveY + phase);
      state[at + 8] -= diagonal;
    }
  }
}

export function createGravitySimulation(initialSize: number) {
  let size = initialSize;
  let state = createInitialState(size);
  let driven = new Float32Array(state.length);
  let stepper = createStepper(createTorus(size));
  let passes = midpointPasses;
  let time = 0;
  let volumeFloor = readGeometry(state).volume;
  let pulse = 0;
  let exposure = 0;

  return {
    reduceQuality() {
      if (size > smallGrid) {
        state = resample(state, size, smallGrid);
        size = smallGrid;
        driven = new Float32Array(state.length);
        stepper = createStepper(createTorus(size));
        volumeFloor = readGeometry(state).volume;
        return true;
      }
      if (passes > 4) {
        passes = 4;
        return true;
      }
      return false;
    },
    advance(kick: number, body: number) {
      pulse *= 0.89;
      exposure += (Math.max(0, Math.min(1, body)) - exposure) * 0.12;
      const headroom = Math.min(1, Math.max(0, (volumeFloor - kickVolumeFloor) / 0.45));
      const strength = Math.min(1, kick) * headroom;
      let nextVolume: number | null = null;

      if (strength > 0) {
        driven.set(state);
        injectShear(driven, size, time * 0.73, strength * maxShearImpulse);
        const candidate = stepper.advance(driven, gravityStep, passes);
        if (candidate !== null && candidate > kickVolumeFloor) {
          [state, driven] = [driven, state];
          nextVolume = candidate;
          pulse = Math.max(pulse, strength);
        }
      }
      nextVolume ??= stepper.advance(state, gravityStep, passes);
      if (nextVolume === null || nextVolume <= minimumVolume) {
        // A very long or driven run can leave the stable regime. Re-seed a valid torus.
        state = createInitialState(size);
        volumeFloor = readGeometry(state).volume;
      } else {
        volumeFloor = nextVolume;
      }
      time += 1 / snapshotRate;
    },
    snapshot(): GravitySnapshot {
      const volume = new Float32Array(size * size);
      const shear = new Float32Array(volume.length);
      const lapse = new Float32Array(volume.length);
      for (let index = 0; index < volume.length; index += 1) {
        const at = index * stateStride;
        const xx = state[at];
        const xy = state[at + 1];
        const yy = state[at + 2];
        volume[index] = xx * yy - xy * xy;
        shear[index] = Math.log(xx / yy);
        lapse[index] = state[at + 3];
      }
      return {
        size,
        time,
        volume,
        shear,
        lapse,
        energy: stepper.energy(state),
        minimumVolume: volumeFloor,
        pulse,
        exposure,
      };
    },
  };
}
