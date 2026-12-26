import { getDefaultStore } from "jotai";

import { soundAtom } from "@/stores/soundAtom";
import { getDesktopAudioContext } from "@/utils/desktopAudioContext";
import { weave } from "./weave";

/** Endless rain sound: a stereo bed of two loops, main rain and rain on paper. */
export type RainSound = {
  set(frequency: number, loudness: number): void;
  paper(on: boolean): void;
  stop(): void;
};

const LOOP_SECONDS = 10;
// Gain of the main loop at full engine loudness (engine loudness 0.3).
const MAIN_GAIN = 0.22;
const PAPER_GAIN = 0.22;
const LEVEL_TAU = 0.05;
const PAPER_TAU = 0.1;
const STOP_DELAY = 0.6;

type Voice = { source: AudioBufferSourceNode; gain: GainNode };

function startVoice(
  context: AudioContext,
  buffer: AudioBuffer,
  destination: AudioNode,
): Voice {
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  gain.gain.value = 0;
  source.connect(gain).connect(destination);
  source.start();
  return { source, gain };
}

/** Creates the rain sound bed; call only when the rain starts. */
export function createRainSound(): RainSound {
  const store = getDefaultStore();
  const context = getDesktopAudioContext();
  let enabled = store.get(soundAtom).enabled;
  let stopped = false;
  let loading = false;
  let main: Voice | undefined;
  let paperVoice: Voice | undefined;
  let loudness = 0;
  let paperOn = false;

  function ramp(gain: GainNode, value: number, tau: number) {
    try {
      gain.gain.setTargetAtTime(value, context.currentTime, tau);
    } catch {
      // The audio graph can be gone while the rain keeps running.
    }
  }

  function applyMain() {
    if (!main) return;
    ramp(main.gain, enabled ? (loudness / 0.3) * MAIN_GAIN : 0, LEVEL_TAU);
  }

  function applyPaper() {
    if (!paperVoice) return;
    ramp(paperVoice.gain, enabled && paperOn ? PAPER_GAIN : 0, PAPER_TAU);
  }

  async function decode(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
  }

  async function load() {
    if (loading || main) return;
    loading = true;
    try {
      const resume = context.state === "running" ? undefined : context.resume();
      const [rainBuffer, paperBuffer] = await Promise.all([
        decode("/audio/rain/rain.mp3"),
        decode("/audio/rain/rain-on-paper.mp3"),
        resume,
      ]);
      loading = false;
      if (stopped) return;
      main = startVoice(context, weave(context, rainBuffer, LOOP_SECONDS, 2), context.destination);
      paperVoice = startVoice(
        context,
        weave(context, paperBuffer, LOOP_SECONDS, 2),
        context.destination,
      );
      applyMain();
      applyPaper();
    } catch {
      loading = false;
      // Rain keeps running without sound when loading or decoding fails.
    }
  }

  function onSoundChange() {
    const next = store.get(soundAtom).enabled;
    if (next === enabled) return;
    enabled = next;
    if (enabled && !stopped) void load();
    applyMain();
    applyPaper();
  }

  const unsubscribe = store.sub(soundAtom, onSoundChange);
  if (enabled) void load();

  return {
    set(_frequency: number, value: number) {
      loudness = value;
      applyMain();
    },
    paper(on: boolean) {
      paperOn = on;
      applyPaper();
    },
    stop() {
      if (stopped) return;
      stopped = true;
      unsubscribe();
      for (const voice of [main, paperVoice]) {
        if (!voice) continue;
        ramp(voice.gain, 0, LEVEL_TAU);
        voice.source.onended = () => voice.gain.disconnect();
        try {
          voice.source.stop(context.currentTime + STOP_DELAY);
        } catch {
          // A source that never started can throw on stop.
        }
      }
      main = undefined;
      paperVoice = undefined;
    },
  };
}
