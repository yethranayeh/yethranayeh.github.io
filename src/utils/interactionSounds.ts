import { getDefaultStore } from "jotai";

import { soundAtom } from "@/stores/soundAtom";
import { getDesktopAudioContext } from "@/utils/desktopAudioContext";
import { getRandomIntRange } from "@/utils/getRandomIntRange";

const clips = {
  "rival-3": { samples: 7, volume: 1.12 },
  "hi75-soft": { samples: 7, volume: 0.32 },
  "hi75-space": { samples: 6, volume: 0.36 },
};

type Clip = keyof typeof clips;

const store = getDefaultStore();
const buffers = new Map<Clip, Promise<AudioBuffer>>();
const lastSamples = new Map<Clip, number>();

function loadClip(clip: Clip, context: AudioContext) {
  const cached = buffers.get(clip);
  if (cached) {
    return cached;
  }

  const pending = fetch(`/audio/button-sounds/${clip}.mp3`)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Could not load ${clip}: ${response.status}`);
      }
      return context.decodeAudioData(await response.arrayBuffer());
    })
    .catch((error: unknown) => {
      buffers.delete(clip);
      throw error;
    });
  buffers.set(clip, pending);
  return pending;
}

async function playClip(clip: Clip) {
  if (!store.get(soundAtom).enabled) {
    return;
  }

  try {
    const context = getDesktopAudioContext();
    const resume = context.state === "running" ? undefined : context.resume();
    const [buffer] = await Promise.all([loadClip(clip, context), resume]);
    if (!store.get(soundAtom).enabled || context.state !== "running") {
      return;
    }

    const previous = lastSamples.get(clip);
    const count = clips[clip].samples;
    const index = getRandomIntRange(1, previous === undefined ? count : count - 1);
    const sample = previous !== undefined && index >= previous ? index + 1 : index;
    lastSamples.set(clip, sample);

    const now = context.currentTime;
    // Each press starts on a whole second. Its matching release follows after 200 ms.
    playSlice(context, buffer, clips[clip].volume, now, sample, 0.2);
    if (clip === "rival-3") {
      playSlice(context, buffer, clips[clip].volume, now + 0.08, sample + 0.2, 0.8);
    }
  } catch {
    // Feedback can be unavailable while the desktop or login action still works.
  }
}

function playSlice(
  context: AudioContext,
  buffer: AudioBuffer,
  volume: number,
  when: number,
  offset: number,
  duration: number,
) {
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.value = volume;
  source.connect(gain).connect(context.destination);
  source.onended = () => gain.disconnect();
  source.start(when, offset, duration);
}

export function playButtonSound() {
  void playClip("rival-3");
}

/** Spread on a root whose click-capture handlers already play the button sound for the controls inside. */
export const clickSoundCaptureRoot = { "data-click-sound-capture": "" } as const;

/** Plays the button sound unless the element sits inside a click-sound capture root. */
export function playButtonSoundFor(element: Element | null): void {
  // The root's capture handler already plays for its controls, so skip a second sound.
  if (element?.closest("[data-click-sound-capture]")) return;
  playButtonSound();
}

/** Library MessageBox button clicks have no event; guard by the open box, which has role="alertdialog". */
export function playMessageBoxButtonSound(): void {
  playButtonSoundFor(document.querySelector("[role='alertdialog']"));
}

export async function prepareTypingSound() {
  if (!store.get(soundAtom).enabled) {
    return;
  }

  try {
    // Tapping the field can grant activation before the software keyboard sends input events.
    const context = getDesktopAudioContext();
    const resume = context.state === "running" ? undefined : context.resume();
    await Promise.all([resume, loadClip("hi75-soft", context), loadClip("hi75-space", context)]);
  } catch {
    // The next input can retry loading its clip.
  }
}

export function playTypingSound(isSpace: boolean) {
  void playClip(isSpace ? "hi75-space" : "hi75-soft");
}

export function playTypingEdit(event: Event) {
  if (!(event instanceof InputEvent) || event.isComposing) {
    return;
  }

  switch (event.inputType) {
    case "insertText":
    case "insertLineBreak":
    case "insertParagraph":
    case "deleteContentBackward":
    case "deleteContentForward":
    case "deleteWordBackward":
    case "deleteWordForward":
      playTypingSound(event.data === " ");
  }
}
