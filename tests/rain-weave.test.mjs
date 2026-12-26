import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `export { weave } from "./src/features/Rain/weave.ts";`,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { weave } = await import(moduleUrl);

const RATE = 1000;

function fakeContext() {
  return {
    sampleRate: RATE,
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        length,
        numberOfChannels: channels,
        sampleRate,
        getChannelData: (channel) => data[channel],
      };
    },
  };
}

function fakeSource(seconds, rate = RATE) {
  const length = Math.round(seconds * rate);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = Math.sin(i / 7) * 0.5 + Math.sin(i / 31) * 0.2;
  return { getChannelData: () => samples };
}

test("weave returns seconds * rate samples on one channel by default", () => {
  const out = weave(fakeContext(), fakeSource(4), 3);
  assert.equal(out.length, 3 * RATE);
  assert.equal(out.numberOfChannels, 1);
  assert.equal(out.sampleRate, RATE);
});

test("weave makes two differing channels from a mono source", () => {
  const out = weave(fakeContext(), fakeSource(4), 2, 2);
  assert.equal(out.length, 2 * RATE);
  assert.equal(out.numberOfChannels, 2);
  const left = out.getChannelData(0);
  const right = out.getChannelData(1);
  assert.equal(left.length, 2 * RATE);
  assert.equal(right.length, 2 * RATE);
  assert.notDeepEqual(left, right);
});

test("weave samples are finite and stay inside the soft clip", () => {
  const out = weave(fakeContext(), fakeSource(4), 2, 2);
  for (let c = 0; c < 2; c++) {
    const data = out.getChannelData(c);
    let audible = false;
    for (const value of data) {
      assert.ok(Number.isFinite(value), `non-finite sample ${value}`);
      assert.ok(Math.abs(value) <= 0.6, `sample ${value} exceeds the soft clip bound 0.6`);
      if (value !== 0) audible = true;
    }
    assert.ok(audible, "channel is silent");
  }
});
