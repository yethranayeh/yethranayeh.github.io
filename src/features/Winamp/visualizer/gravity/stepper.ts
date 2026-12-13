import { createHamiltonian } from "./hamiltonian";
import { fieldCount, minimumVolume, readGeometry, stateStride } from "./state";
import type { Torus } from "./topology";

export const stepsPerSnapshot = 4;
export const midpointPasses = 6;
const minimumLapse = 0.25;

export function createStepper(torus: Torus) {
  const energy = createHamiltonian(torus);
  const candidate = new Float32Array(torus.count * stateStride);
  const midpoint = new Float64Array(candidate.length);
  const gradient = new Float64Array(candidate.length);

  return {
    energy,
    /** `midpoint-stepper`: solve m = q₀ + (dt/2) J∇H(m), then q₁ = 2m − q₀. */
    advance(state: Float32Array, step: number, passes = midpointPasses, stride = stepsPerSnapshot) {
      candidate.set(state);
      const stepScale = step / (2 * torus.cellArea);
      let minimum = Infinity;
      for (let substep = 0; substep < stride; substep += 1) {
        midpoint.set(candidate);
        for (let pass = 0; pass < passes; pass += 1) {
          energy(midpoint, gradient);
          for (let at = 0; at < candidate.length; at += stateStride) {
            for (let component = 0; component < fieldCount; component += 1) {
              const q = at + component;
              const p = q + fieldCount;
              midpoint[q] = candidate[q] + stepScale * gradient[p];
              midpoint[p] = candidate[p] - stepScale * gradient[q];
            }
          }
        }
        for (let index = 0; index < candidate.length; index += 1) {
          candidate[index] = 2 * midpoint[index] - candidate[index];
          if (!Number.isFinite(candidate[index])) {
            return null;
          }
        }
        const { volume, lapse } = readGeometry(candidate);
        if (volume <= minimumVolume || lapse <= minimumLapse) {
          return null;
        }
        minimum = Math.min(minimum, volume);
      }
      state.set(candidate);
      return minimum;
    },
  };
}
