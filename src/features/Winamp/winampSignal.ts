export type WinampSignalFrame = {
  now: number;
  position: number;
  bars: readonly number[];
  waveform: Uint8Array;
  levels: Readonly<{ bass: number; lowMid: number; mid: number; high: number }>;
  onset: boolean;
  bpm: number | null;
};

type Listener = (frame: WinampSignalFrame) => void;

// The display bars are adapted from the MIT-licensed Winamp UI SDK at eba07e2.
export function createWinampSignal(analyser: AnalyserNode, getPosition: () => number) {
  const frequencies = new Uint8Array(analyser.frequencyBinCount);
  const previous = new Uint8Array(frequencies.length);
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
  const intervals: number[] = [];
  let animation = 0;
  let sequenceStarted = false;
  let meanFlux = 0;
  let fluxDeviation = 0;
  let lastOnset = -Infinity;
  let bpm: number | null = null;

  function average(start: number, end: number) {
    let sum = 0;
    const limit = Math.min(end, frequencies.length);
    for (let bin = start; bin < limit; bin++) {
      sum += frequencies[bin];
    }
    return sum / Math.max(1, limit - start) / 255;
  }

  function detectOnset(position: number) {
    let flux = 0;
    for (let bin = 1; bin < midEnd; bin++) {
      flux += Math.max(0, frequencies[bin] - previous[bin]);
    }
    previous.set(frequencies);
    flux /= (midEnd - 1) * 255;

    const gap = position - lastOnset;
    const threshold = Math.max(0.012, meanFlux + Math.max(0.009, fluxDeviation * 2.2));
    const onset = sequenceStarted && gap >= 0.21 && flux > threshold;
    sequenceStarted = true;
    fluxDeviation += 0.08 * (Math.abs(flux - meanFlux) - fluxDeviation);
    meanFlux += 0.08 * (flux - meanFlux);
    if (onset) {
      lastOnset = position;
      if (gap > 1.5) {
        intervals.length = 0;
        bpm = null;
      } else {
        intervals.push(gap);
        if (intervals.length > 8) {
          intervals.shift();
        }
        if (intervals.length >= 3) {
          const sorted = [...intervals].sort((a, b) => a - b);
          let beat = sorted[Math.floor(sorted.length / 2)];
          if (beat < 1 / 3) {
            beat *= 2;
          } else if (beat > 1) {
            beat /= 2;
          }
          bpm = Math.round(60 / beat);
        }
      }
    }
    return onset;
  }

  function sample(now: number) {
    animation = requestAnimationFrame(sample);
    analyser.getByteFrequencyData(frequencies);
    analyser.getByteTimeDomainData(waveform);
    ranges.forEach(({ start, end }, index) => {
      bars[index] = Math.min(6, average(start, end) * 6.8);
    });
    const position = getPosition();
    const frame: WinampSignalFrame = {
      now,
      position,
      bars,
      waveform,
      levels: {
        bass: average(1, bassEnd),
        lowMid: average(bassEnd, lowMidEnd),
        mid: average(lowMidEnd, midEnd),
        high: average(midEnd, frequencies.length),
      },
      onset: detectOnset(position),
      bpm,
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
      sequenceStarted = false;
      meanFlux = 0;
      fluxDeviation = 0;
      lastOnset = -Infinity;
      bpm = null;
      intervals.length = 0;
    },
  };
}

export type WinampSignal = ReturnType<typeof createWinampSignal>;
