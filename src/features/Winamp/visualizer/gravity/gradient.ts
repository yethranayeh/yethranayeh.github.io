import { stateStride, type GravityState } from "./state";

// Derived site layout: det(S), S⁻¹ (xx, xy, yy), det(S) β/N, N det(S) g⁻¹.
export const geometryStride = 9;

export function scatterDifference(out: Float64Array, head: number, tail: number, weight: number) {
  out[head] += weight;
  out[tail] -= weight;
}

/** Push derivatives of the inverse coframe and both gauge fluxes back to the canonical slots. */
export function finishGradient(
  state: GravityState,
  geometry: Float64Array,
  geometryGradient: Float64Array,
  gradient: Float64Array,
  area: number,
) {
  for (let at = 0, index = 0; at < state.length; at += stateStride, index += geometryStride) {
    const volume = geometry[index];
    const rxx = geometry[index + 1];
    const rxy = geometry[index + 2];
    const ryy = geometry[index + 3];
    const lapse = state[at + 3];
    const fluxXAdj = geometryGradient[index + 4];
    const fluxYAdj = geometryGradient[index + 5];
    const metricXXAdj = geometryGradient[index + 6];
    const metricXYAdj = geometryGradient[index + 7];
    const metricYYAdj = geometryGradient[index + 8];
    const weight = lapse * volume;
    const rxxAdj =
      geometryGradient[index + 1] + weight * (2 * rxx * metricXXAdj + rxy * metricXYAdj);
    const rxyAdj =
      geometryGradient[index + 2] +
      weight * (2 * rxy * (metricXXAdj + metricYYAdj) + (rxx + ryy) * metricXYAdj);
    const ryyAdj =
      geometryGradient[index + 3] + weight * (2 * ryy * metricYYAdj + rxy * metricXYAdj);
    const weightAdj =
      (rxx * rxx + rxy * rxy) * metricXXAdj +
      rxy * (rxx + ryy) * metricXYAdj +
      (rxy * rxy + ryy * ryy) * metricYYAdj;

    // d(S⁻¹) = d(adj S)/det(S) − S⁻¹ d(det S)/det(S).
    const invVolume = 1 / volume;
    const lapseFluxAdj = state[at + 4] * fluxXAdj + state[at + 5] * fluxYAdj;
    const volumeAdj =
      geometryGradient[index] +
      lapse * weightAdj +
      lapseFluxAdj / lapse -
      (rxx * rxxAdj + rxy * rxyAdj + ryy * ryyAdj) * invVolume;
    gradient[at] += state[at + 2] * volumeAdj + ryyAdj * invVolume;
    gradient[at + 1] -= 2 * state[at + 1] * volumeAdj + rxyAdj * invVolume;
    gradient[at + 2] += state[at] * volumeAdj + rxxAdj * invVolume;
    gradient[at + 3] += volume * weightAdj - (volume * lapseFluxAdj) / (lapse * lapse);
    gradient[at + 4] += (volume / lapse) * fluxXAdj;
    gradient[at + 5] += (volume / lapse) * fluxYAdj;
    for (let component = 0; component < stateStride; component += 1) {
      gradient[at + component] *= area;
    }
  }
}
