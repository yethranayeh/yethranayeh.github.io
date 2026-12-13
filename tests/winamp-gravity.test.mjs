import assert from "node:assert/strict";
import { build } from "esbuild";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(
      new URL("../src/features/Winamp/visualizer/gravity/", import.meta.url),
    ),
    contents: `
      export { createHamiltonian } from "./hamiltonian";
      export { createGravitySimulation, gravityStep } from "./simulation";
      export { snapshotRate } from "./protocol";
      export { createInitialState, stateStride } from "./state";
      export { createStepper } from "./stepper";
      export { createTorus } from "./topology";
    `,
  },
  bundle: true,
  format: "esm",
  write: false,
});
const code = Buffer.from(bundle.outputFiles[0].contents).toString("base64");
const gravity = await import(`data:text/javascript;base64,${code}`);

test("the 4×4 canonical gradient matches the numga reference and central differences", () => {
  const { createHamiltonian, createTorus, stateStride } = gravity;
  const state = Float64Array.from({ length: 16 * stateStride }, (_, index) => {
    const site = Math.floor(index / stateStride);
    const component = index % stateStride;
    const flat = component === 0 || component === 2 || component === 3 ? 1 : 0;
    return flat + (((site * 7 + component * 11 + 23) % 31) - 15) / 128;
  });
  const energy = createHamiltonian(createTorus(4));
  const gradient = new Float64Array(state.length);
  // numga 748b4fa, gravity-core and hamiltonian cells. Its two p_xy entries each get half our p_xy.
  assert.ok(Math.abs(energy(state, gradient) - 0.02030734611481481) < 1e-12);
  assert.ok(Math.abs(gradient[1] - -0.41774649655315843) < 1e-12);
  assert.ok(Math.abs(gradient[5 * stateStride + 3] - -0.010893194703688068) < 1e-12);
  assert.ok(Math.abs(gradient[15 * stateStride + 11] - 0.7831360241794684) < 1e-12);

  const delta = 1e-6;
  for (let index = 0; index < state.length; index += 1) {
    const original = state[index];
    state[index] = original + delta;
    const plus = energy(state);
    state[index] = original - delta;
    const minus = energy(state);
    state[index] = original;
    assert.ok(
      Math.abs((plus - minus) / (2 * delta) - gradient[index]) < 1e-8,
      `gradient at slot ${index}`,
    );
  }
});

test("the unforced Float32 torus conserves energy and volume for 60 simulation seconds", () => {
  const { createStepper, createTorus, createInitialState, gravityStep, snapshotRate } = gravity;
  const state = createInitialState(16);
  const solver = createStepper(createTorus(16));
  const initialEnergy = solver.energy(state);
  for (let update = 0; update < 60 * snapshotRate; update += 1) {
    const volume = solver.advance(state, gravityStep);
    assert.ok(volume > 0.25, `volume at update ${update}`);
    assert.ok(
      Math.abs(solver.energy(state) - initialEnergy) < 0.05 * Math.abs(initialEnergy),
      `energy at update ${update}`,
    );
  }
});

test("bass changes the coframe while the driven torus stays above the volume floor", () => {
  const { createGravitySimulation, snapshotRate } = gravity;
  const driven = createGravitySimulation(16);
  const quiet = createGravitySimulation(16);
  let observedPulse = false;
  for (let update = 0; update < 20 * snapshotRate; update += 1) {
    driven.advance(update % 6 === 0 ? 1 : 0, 0.7);
    quiet.advance(0, 0);
    const snapshot = driven.snapshot();
    observedPulse ||= snapshot.pulse > 0.1;
    assert.ok(snapshot.minimumVolume > 0.35);
    assert.ok(Number.isFinite(snapshot.energy));
  }
  assert.equal(observedPulse, true);
  assert.notDeepEqual(driven.snapshot().shear, quiet.snapshot().shear);
  assert.notDeepEqual(driven.snapshot().volume, quiet.snapshot().volume);
});
