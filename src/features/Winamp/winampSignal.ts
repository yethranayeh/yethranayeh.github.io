export type WinampSignalFrame = {
  now: number;
  bars: readonly number[];
  waveform: Uint8Array;
  reactions: Readonly<{ kick: number; wave: number; color: number; body: number }>;
};

type Listener = (frame: WinampSignalFrame) => void;

// The display bars are adapted from the MIT-licensed Winamp UI SDK at eba07e2.
export function createWinampSignal(analyser: AnalyserNode, getPosition: () => number) {
  const frequencies = new Float32Array(analyser.frequencyBinCount);
  const waveform = new Uint8Array(analyser.fftSize);
  const bars = new Array<number>(18).fill(0);
  const listeners = new Set<Listener>();
  const ranges = bars.map((_, index) => {
    const start = Math.floor((index / 18) ** 1.55 * 76) + 1;
    const end = Math.max(start + 1, Math.floor(((index + 1) / 18) ** 1.55 * 76) + 2);
    return { start, end };
  });
  const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
  const bassEnd = Math.ceil(250 / hzPerBin);
  const lowMidEnd = Math.ceil(500 / hzPerBin);
  const midEnd = Math.ceil(2000 / hzPerBin);
  const floor = analyser.minDecibels;
  const displayRange = analyser.maxDecibels - floor;
  // Keep the display's familiar byte scale and leave room for loud attacks in the detector.
  const reactionRange = Math.max(analyser.maxDecibels, -15) - floor;
  const reactionBands = [
    { start: 1, end: bassEnd, gate: 0.038, refractory: 0.19 },
    { start: bassEnd, end: midEnd, gate: 0.03, refractory: 0.16 },
    {
      start: midEnd,
      end: Math.min(frequencies.length, Math.ceil(10000 / hzPerBin)),
      gate: 0.033,
      refractory: 0.12,
    },
  ];
  const reactionBaselines = [0, 0, 0];
  const reactionLast = [-Infinity, -Infinity, -Infinity];
  let lastReactionPosition: number | undefined;
  let animation = 0;

  function displayAverage(start: number, end: number) {
    let sum = 0;
    const limit = Math.min(end, frequencies.length);
    for (let bin = start; bin < limit; bin++) {
      const byte = Math.floor(((frequencies[bin] - floor) / displayRange) * 255);
      sum += Math.max(0, Math.min(255, byte));
    }
    return sum / Math.max(1, limit - start) / 255;
  }

  function detectReactions(position: number) {
    const energies = reactionBands.map(({ start, end }) => {
      let sum = 0;
      const limit = Math.min(end, frequencies.length);
      for (let bin = start; bin < limit; bin++) {
        const level = Math.max(0, (frequencies[bin] - floor) / reactionRange);
        sum += level ** 2;
      }
      return Math.sqrt(sum / Math.max(1, limit - start));
    });
    const reactions = [0, 0, 0];
    if (lastReactionPosition !== undefined) {
      const elapsed = Math.min(0.1, Math.max(0, position - lastReactionPosition));
      for (let index = 0; index < energies.length; index++) {
        const energy = energies[index];
        const baseline = reactionBaselines[index];
        const rise = energy - baseline;
        const gate = reactionBands[index].gate;
        if (rise > gate && position - reactionLast[index] >= reactionBands[index].refractory) {
          reactions[index] = Math.min(1, (rise - gate) / Math.max(gate * 2.5, 0.08));
          reactionLast[index] = position;
          reactionBaselines[index] = energy;
          continue;
        }
        const response = rise > 0 ? 0.47 : 0.13;
        reactionBaselines[index] += rise * (1 - Math.exp(-elapsed / response));
      }
    } else {
      for (let index = 0; index < energies.length; index++) {
        reactionBaselines[index] = energies[index];
      }
    }
    lastReactionPosition = position;
    const bodyEnergy =
      displayAverage(bassEnd, lowMidEnd) * 0.58 + displayAverage(lowMidEnd, midEnd) * 0.42;
    const body = Math.max(0, Math.min(1, (bodyEnergy - 0.012) / 0.52));
    return { kick: reactions[0], wave: reactions[1], color: reactions[2], body };
  }

  function sample(now: number) {
    animation = requestAnimationFrame(sample);
    analyser.getFloatFrequencyData(frequencies);
    analyser.getByteTimeDomainData(waveform);
    ranges.forEach(({ start, end }, index) => {
      bars[index] = Math.min(6, displayAverage(start, end) * 6.8);
    });
    const frame: WinampSignalFrame = {
      now,
      bars,
      waveform,
      reactions: detectReactions(getPosition()),
    };
    for (const listener of listeners) {
      listener(frame);
    }
  }

  return {
    // The sample arrays are reused after each callback.
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (!animation) {
        animation = requestAnimationFrame(sample);
      }
    },
    stop() {
      cancelAnimationFrame(animation);
      animation = 0;
    },
    reset() {
      lastReactionPosition = undefined;
      reactionLast.fill(-Infinity);
    },
  };
}

export type WinampSignal = ReturnType<typeof createWinampSignal>;
