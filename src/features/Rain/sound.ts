import { getDefaultStore } from "jotai";

import { soundAtom } from "@/stores/soundAtom";
import { getDesktopAudioContext } from "@/utils/desktopAudioContext";
import { weave } from "./weave";

/** Endless rain sound: a stereo bed of two loops, main rain and rain on paper. */
export type RainSound = {
  set(frequency: number, loudness: number): void;
  /** Loudness 0 to 1, and the side it comes from: -1 is left, 1 is right. */
  paper(loudness: number, side?: number): void;
  stop(): void;
};

const LOOP_SECONDS = 10;
// Gain of the main loop at full engine loudness (engine loudness 0.3).
const MAIN_GAIN = 0.22;
const PAPER_GAIN = 0.3;
// How far to the side the sheet can sound; 1 would be one ear only.
const PAPER_SIDE = 0.6;
const LEVEL_TAU = 0.25;
const PAPER_TAU = 0.12;
const STOP_TAU = 0.05;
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
  let paperLoudness = 0;
  let paperPan: StereoPannerNode | undefined;
  let paperSide = 0;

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
    ramp(paperVoice.gain, enabled ? paperLoudness * PAPER_GAIN : 0, PAPER_TAU);
    if (paperPan) paperPan.pan.value = paperSide * PAPER_SIDE;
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
      paperPan = context.createStereoPanner();
      paperPan.connect(context.destination);
      paperVoice = startVoice(context, weave(context, paperBuffer, LOOP_SECONDS, 2), paperPan);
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
    paper(value: number, side = 0) {
      paperLoudness = value;
      paperSide = Math.max(-1, Math.min(1, side));
      applyPaper();
    },
    stop() {
      if (stopped) return;
      stopped = true;
      unsubscribe();
      for (const voice of [main, paperVoice]) {
        if (!voice) continue;
        ramp(voice.gain, 0, STOP_TAU);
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
