// Component reduction of numga's dynamical-gravity notebook by Eelco Hoogendoorn (MIT).
// https://github.com/EelcoHoogendoorn/numga/blob/748b4fa1a776fbefb7a3f0c23283fbcace3a70b3/examples/relativity/dynamical_gravity/dynamical_gravity.ipynb
import { finishGradient, geometryStride, scatterDifference } from "./gradient";
import { stateStride, type GravityState } from "./state";
import type { Torus } from "./topology";

function prepareGeometry(state: GravityState, geometry: Float64Array) {
  for (let at = 0, index = 0; at < state.length; at += stateStride, index += geometryStride) {
    const xx = state[at];
    const xy = state[at + 1];
    const yy = state[at + 2];
    const lapse = state[at + 3];
    const volume = xx * yy - xy * xy;
    const invVolume = 1 / volume;
    const rxx = yy * invVolume;
    const rxy = -xy * invVolume;
    const ryy = xx * invVolume;
    const weight = lapse * volume;
    // `gravity-core`: C = diag(S, N), g = Cᵀ diag(1,1,−1) C. S is symmetric.
    geometry[index] = volume;
    geometry[index + 1] = rxx;
    geometry[index + 2] = rxy;
    geometry[index + 3] = ryy;
    geometry[index + 4] = (volume / lapse) * state[at + 4];
    geometry[index + 5] = (volume / lapse) * state[at + 5];
    geometry[index + 6] = weight * (rxx * rxx + rxy * rxy);
    geometry[index + 7] = weight * rxy * (rxx + ryy);
    geometry[index + 8] = weight * (ryy * ryy + rxy * rxy);
  }
}

/** The two Levi-Civita contractions from `gravity-core`, reduced in the orthonormal frame. */
function curvature(
  state: GravityState,
  geometry: Float64Array,
  at: number,
  index: number,
  across: number,
  up: number,
  derivative: number,
  gradient: Float64Array | undefined,
  dGeometry: Float64Array,
) {
  const curlX = (state[across + 1] - state[at + 1] - state[up] + state[at]) * derivative;
  const curlY = (state[across + 2] - state[at + 2] - state[up + 1] + state[at + 1]) * derivative;
  const lapseX = (state[across + 3] - state[at + 3]) * derivative;
  const lapseY = (state[up + 3] - state[at + 3]) * derivative;
  const rxx = geometry[index + 1];
  const rxy = geometry[index + 2];
  const ryy = geometry[index + 3];
  const frameLapseX = rxx * lapseX + rxy * lapseY;
  const frameLapseY = rxy * lapseX + ryy * lapseY;
  // The purely spatial terms cancel in two dimensions, leaving the two coframe curl–lapse terms.
  if (gradient) {
    dGeometry[index + 1] -= 0.5 * curlY * lapseX;
    dGeometry[index + 2] += 0.5 * (curlX * lapseX - curlY * lapseY);
    dGeometry[index + 3] += 0.5 * curlX * lapseY;
    const curlXWeight = 0.5 * frameLapseY * derivative;
    const curlYWeight = -0.5 * frameLapseX * derivative;
    scatterDifference(gradient, across + 1, at + 1, curlXWeight);
    scatterDifference(gradient, at, up, curlXWeight);
    scatterDifference(gradient, across + 2, at + 2, curlYWeight);
    scatterDifference(gradient, at + 1, up + 1, curlYWeight);
    scatterDifference(gradient, across + 3, at + 3, 0.5 * (curlX * rxy - curlY * rxx) * derivative);
    scatterDifference(gradient, up + 3, at + 3, 0.5 * (curlX * ryy - curlY * rxy) * derivative);
  }
  return 0.5 * (curlX * frameLapseY - curlY * frameLapseX);
}

export function createHamiltonian({
  count,
  east,
  west,
  north,
  south,
  cellArea,
  inverseSpacing,
}: Torus) {
  const geometry = new Float64Array(count * geometryStride);
  const dGeometry = new Float64Array(geometry.length);
  const centered = 0.5 * inverseSpacing;

  /** Integrated Hamiltonian. For canonical (Sxy, pxy), pxy pairs with both off-diagonal entries. */
  return (state: GravityState, gradient?: Float64Array) => {
    prepareGeometry(state, geometry);
    if (gradient) {
      gradient.fill(0);
      dGeometry.fill(0);
    }
    let total = 0;
    for (let site = 0; site < count; site += 1) {
      const at = site * stateStride;
      const index = site * geometryStride;
      const e = east[site] * stateStride;
      const w = west[site] * stateStride;
      const n = north[site] * stateStride;
      const s = south[site] * stateStride;
      const ge = east[site] * geometryStride;
      const gw = west[site] * geometryStride;
      const gn = north[site] * geometryStride;
      const gs = south[site] * geometryStride;

      const xx = state[at];
      const xy = state[at + 1];
      const yy = state[at + 2];
      const lapse = state[at + 3];
      const shiftX = state[at + 4];
      const shiftY = state[at + 5];
      const pXX = state[at + 6];
      const pXY = state[at + 7];
      const pYY = state[at + 8];
      const pLapse = state[at + 9];
      const pShiftX = state[at + 10];
      const pShiftY = state[at + 11];
      const volume = geometry[index];
      const rxx = geometry[index + 1];
      const rxy = geometry[index + 2];
      const ryy = geometry[index + 3];
      const ratio = lapse / volume;

      // `hamiltonian`: shifted symmetric momentum M = sym(P S) + N p_N I.
      // The 2D DeWitt contraction is (tr M² − (tr M)²)/2 = Mxy² − Mxx Myy.
      const clockMomentum = lapse * pLapse;
      const mXX = pXX * xx + 0.5 * pXY * xy + clockMomentum;
      const mXY = 0.5 * (pXX + pYY) * xy + 0.25 * (xx + yy) * pXY;
      const mYY = pYY * yy + 0.5 * pXY * xy + clockMomentum;
      const metricKinetic = mXY * mXY - mXX * mYY;
      total += ratio * metricKinetic;
      total += curvature(state, geometry, at, index, e, n, inverseSpacing, gradient, dGeometry);
      total += curvature(state, geometry, at, index, w, s, -inverseSpacing, gradient, dGeometry);

      const xxX = (state[e] - state[w]) * centered;
      const xxY = (state[n] - state[s]) * centered;
      const xyX = (state[e + 1] - state[w + 1]) * centered;
      const xyY = (state[n + 1] - state[s + 1]) * centered;
      const yyX = (state[e + 2] - state[w + 2]) * centered;
      const yyY = (state[n + 2] - state[s + 2]) * centered;
      const shiftXX = (state[e + 4] - state[w + 4]) * centered;
      const shiftXY = (state[n + 4] - state[s + 4]) * centered;
      const shiftYX = (state[e + 5] - state[w + 5]) * centered;
      const shiftYY = (state[n + 5] - state[s + 5]) * centered;

      // `hamiltonian`: tr(M S⁻¹ Lie_β S), where Lie_β S = β · ∂S + S ∂β.
      const advXX = shiftX * xxX + shiftY * xxY;
      const advXY = shiftX * xyX + shiftY * xyY;
      const advYY = shiftX * yyX + shiftY * yyY;
      const advXXAdj = mXX * rxx + mXY * rxy;
      const advXYAdj = mXY * (rxx + ryy) + rxy * (mXX + mYY);
      const advYYAdj = mXY * rxy + mYY * ryy;
      total += advXX * advXXAdj + advXY * advXYAdj + advYY * advYYAdj;
      total += mXX * shiftXX + mXY * (shiftXY + shiftYX) + mYY * shiftYY;

      // `hamiltonian`: harmonic gauge. The timelike inverse metric gives p_N² the opposite sign.
      const framePX = rxx * pShiftX + rxy * pShiftY;
      const framePY = rxy * pShiftX + ryy * pShiftY;
      const gaugeFactor = lapse * lapse * ratio;
      const gaugeKinetic = pLapse * pLapse - framePX * framePX - framePY * framePY;
      total += gaugeFactor * gaugeKinetic;
      const fluxDiv =
        (geometry[ge + 4] - geometry[gw + 4] + geometry[gn + 5] - geometry[gs + 5]) * centered;
      total -= ratio * clockMomentum * fluxDiv;

      const divX =
        (geometry[ge + 6] - geometry[gw + 6] + geometry[gn + 7] - geometry[gs + 7]) * centered;
      const divY =
        (geometry[ge + 7] - geometry[gw + 7] + geometry[gn + 8] - geometry[gs + 8]) * centered;
      const shiftAdvX = shiftX * shiftXX + shiftY * shiftXY - ratio * divX;
      const shiftAdvY = shiftX * shiftYX + shiftY * shiftYY - ratio * divY;
      total += pShiftX * shiftAdvX + pShiftY * shiftAdvY;

      // `hamiltonian`: the forward/backward divergence difference restores the Nyquist mode.
      const waveX =
        (geometry[ge + 6] +
          geometry[gw + 6] -
          2 * geometry[index + 6] +
          (geometry[gn + 7] + geometry[gs + 7] - 2 * geometry[index + 7])) *
        inverseSpacing;
      const waveY =
        (geometry[ge + 7] +
          geometry[gw + 7] -
          2 * geometry[index + 7] +
          (geometry[gn + 8] + geometry[gs + 8] - 2 * geometry[index + 8])) *
        inverseSpacing;
      const frameWaveX = xx * waveX + xy * waveY;
      const frameWaveY = xy * waveX + yy * waveY;
      const nyquistWeight = 0.0625 / (lapse * volume);
      const nyquist = nyquistWeight * (frameWaveX * frameWaveX + frameWaveY * frameWaveY);
      total += nyquist;

      if (!gradient) {
        continue;
      }

      // Reverse derivatives of the local expressions above. Stencils scatter to both incident sites.
      const ratioAdj =
        metricKinetic +
        lapse * lapse * gaugeKinetic -
        clockMomentum * fluxDiv -
        pShiftX * divX -
        pShiftY * divY;
      const mXXAdj = -ratio * mYY + rxx * advXX + rxy * advXY + shiftXX;
      const mXYAdj =
        2 * ratio * mXY + rxy * (advXX + advYY) + (rxx + ryy) * advXY + shiftXY + shiftYX;
      const mYYAdj = -ratio * mXX + rxy * advXY + ryy * advYY + shiftYY;
      const framePXAdj = -2 * gaugeFactor * framePX;
      const framePYAdj = -2 * gaugeFactor * framePY;
      const frameWaveXAdj = 2 * nyquistWeight * frameWaveX;
      const frameWaveYAdj = 2 * nyquistWeight * frameWaveY;
      const waveXAdj = (frameWaveXAdj * xx + frameWaveYAdj * xy) * inverseSpacing;
      const waveYAdj = (frameWaveXAdj * xy + frameWaveYAdj * yy) * inverseSpacing;
      const divXAdj = -pShiftX * ratio * centered;
      const divYAdj = -pShiftY * ratio * centered;
      const fluxDivAdj = -ratio * clockMomentum * centered;

      gradient[at] += mXXAdj * pXX + 0.25 * mXYAdj * pXY + frameWaveXAdj * waveX;
      gradient[at + 1] +=
        0.5 * ((mXXAdj + mYYAdj) * pXY + mXYAdj * (pXX + pYY)) +
        frameWaveXAdj * waveY +
        frameWaveYAdj * waveX;
      gradient[at + 2] += mYYAdj * pYY + 0.25 * mXYAdj * pXY + frameWaveYAdj * waveY;
      gradient[at + 3] +=
        (mXXAdj + mYYAdj - ratio * fluxDiv) * pLapse +
        2 * lapse * ratio * gaugeKinetic +
        ratioAdj / volume -
        nyquist / lapse;
      gradient[at + 4] +=
        advXXAdj * xxX + advXYAdj * xyX + advYYAdj * yyX + pShiftX * shiftXX + pShiftY * shiftYX;
      gradient[at + 5] +=
        advXXAdj * xxY + advXYAdj * xyY + advYYAdj * yyY + pShiftX * shiftXY + pShiftY * shiftYY;
      gradient[at + 6] += mXXAdj * xx + 0.5 * mXYAdj * xy;
      gradient[at + 7] += 0.5 * (mXXAdj + mYYAdj) * xy + 0.25 * mXYAdj * (xx + yy);
      gradient[at + 8] += mYYAdj * yy + 0.5 * mXYAdj * xy;
      gradient[at + 9] += lapse * (mXXAdj + mYYAdj - ratio * fluxDiv) + 2 * gaugeFactor * pLapse;
      gradient[at + 10] += shiftAdvX + framePXAdj * rxx + framePYAdj * rxy;
      gradient[at + 11] += shiftAdvY + framePXAdj * rxy + framePYAdj * ryy;

      scatterDifference(gradient, e, w, advXXAdj * shiftX * centered);
      scatterDifference(gradient, n, s, advXXAdj * shiftY * centered);
      scatterDifference(gradient, e + 1, w + 1, advXYAdj * shiftX * centered);
      scatterDifference(gradient, n + 1, s + 1, advXYAdj * shiftY * centered);
      scatterDifference(gradient, e + 2, w + 2, advYYAdj * shiftX * centered);
      scatterDifference(gradient, n + 2, s + 2, advYYAdj * shiftY * centered);
      scatterDifference(gradient, e + 4, w + 4, (mXX + pShiftX * shiftX) * centered);
      scatterDifference(gradient, n + 4, s + 4, (mXY + pShiftX * shiftY) * centered);
      scatterDifference(gradient, e + 5, w + 5, (mXY + pShiftY * shiftX) * centered);
      scatterDifference(gradient, n + 5, s + 5, (mYY + pShiftY * shiftY) * centered);

      dGeometry[index] -= (ratioAdj * ratio + nyquist) / volume;
      dGeometry[index + 1] += advXX * mXX + advXY * mXY + framePXAdj * pShiftX;
      dGeometry[index + 2] +=
        (advXX + advYY) * mXY + advXY * (mXX + mYY) + framePXAdj * pShiftY + framePYAdj * pShiftX;
      dGeometry[index + 3] += advXY * mXY + advYY * mYY + framePYAdj * pShiftY;
      scatterDifference(dGeometry, ge + 4, gw + 4, fluxDivAdj);
      scatterDifference(dGeometry, gn + 5, gs + 5, fluxDivAdj);
      scatterDifference(dGeometry, ge + 6, index + 6, divXAdj + waveXAdj);
      scatterDifference(dGeometry, gw + 6, index + 6, waveXAdj - divXAdj);
      scatterDifference(dGeometry, gn + 7, index + 7, divXAdj + waveXAdj);
      scatterDifference(dGeometry, gs + 7, index + 7, waveXAdj - divXAdj);
      scatterDifference(dGeometry, ge + 7, index + 7, divYAdj + waveYAdj);
      scatterDifference(dGeometry, gw + 7, index + 7, waveYAdj - divYAdj);
      scatterDifference(dGeometry, gn + 8, index + 8, divYAdj + waveYAdj);
      scatterDifference(dGeometry, gs + 8, index + 8, waveYAdj - divYAdj);
    }

    if (gradient) {
      finishGradient(state, geometry, dGeometry, gradient, cellArea);
    }
    return total * cellArea;
  };
}
