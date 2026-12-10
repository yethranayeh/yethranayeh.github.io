// Adapted from the MIT-licensed Winamp UI SDK signal meter at eba07e2.
export function createSignalReader(analyser: AnalyserNode) {
  const frequencies = new Uint8Array(analyser.frequencyBinCount);
  const waveform = new Uint8Array(analyser.fftSize);
  const bars = new Array<number>(18).fill(0);
  const ranges = bars.map((_, index) => {
    const start = Math.floor((index / 18) ** 1.55 * 76) + 1;
    const end = Math.max(start + 1, Math.floor(((index + 1) / 18) ** 1.55 * 76) + 2);
    return { start, end };
  });

  return () => {
    analyser.getByteFrequencyData(frequencies);
    analyser.getByteTimeDomainData(waveform);
    ranges.forEach(({ start, end }, index) => {
      let sum = 0;
      for (let bin = start; bin < end && bin < frequencies.length; bin++) {
        sum += frequencies[bin];
      }
      bars[index] = Math.min(6, (sum / (end - start) / 255) * 6.8);
    });
    return { bars, waveform };
  };
}
