export type AudioBeatMapResult = {
  onsets: number[];
  bpm: number | null;
};

const FFT_SIZE = 1024;
const HOP_SIZE = 256;
const MIN_ONSET_GAP_SECONDS = 0.18;

/** Worker-side analysis function, exported so synthetic PCM can exercise the algorithm. */
export function analyzePcmBeatMap(pcm: Float32Array, sampleRate: number): AudioBeatMapResult {
  if (pcm.length < FFT_SIZE || sampleRate <= 0) {
    return { onsets: [], bpm: null };
  }

  const flux = calculateSpectralFlux(pcm);
  const candidates = findOnsetPeaks(flux, sampleRate);
  const onsets = candidates.map((frame) => (frame * HOP_SIZE + FFT_SIZE / 2) / sampleRate);

  return { onsets, bpm: estimateBpm(candidates, flux.length, sampleRate) };
}

function downsampleToMono(channels: Float32Array[], sampleRate: number, targetRate: number) {
  const ratio = sampleRate / targetRate;
  const inputLength = channels[0]?.length ?? 0;
  const output = new Float32Array(Math.ceil(inputLength / ratio));

  for (let outputIndex = 0; outputIndex < output.length; outputIndex += 1) {
    const start = Math.floor(outputIndex * ratio);
    const end = Math.min(inputLength, Math.max(start + 1, Math.floor((outputIndex + 1) * ratio)));
    let sum = 0;
    for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
      for (const channel of channels) {
        sum += channel[sampleIndex] ?? 0;
      }
    }
    output[outputIndex] = sum / ((end - start) * channels.length);
  }

  return output;
}

function calculateSpectralFlux(pcm: Float32Array): Float32Array {
  const window = Float64Array.from(
    { length: FFT_SIZE },
    (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (FFT_SIZE - 1)),
  );
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const previous = new Float64Array(FFT_SIZE / 2);
  const flux = new Float32Array(Math.max(0, Math.floor((pcm.length - FFT_SIZE) / HOP_SIZE) + 1));

  for (let frame = 0; frame < flux.length; frame += 1) {
    const offset = frame * HOP_SIZE;
    for (let index = 0; index < FFT_SIZE; index += 1) {
      real[index] = (pcm[offset + index] ?? 0) * window[index]!;
      imaginary[index] = 0;
    }
    fft(real, imaginary);

    let positiveDifference = 0;
    for (let bin = 0; bin < previous.length; bin += 1) {
      const magnitude = Math.log1p(Math.hypot(real[bin]!, imaginary[bin]!));
      positiveDifference += Math.max(0, magnitude - previous[bin]!);
      previous[bin] = magnitude;
    }
    flux[frame] = positiveDifference / previous.length;
  }

  return flux;
}

function fft(real: Float64Array, imaginary: Float64Array): void {
  const size = real.length;
  let reversed = 0;

  for (let index = 1; index < size; index += 1) {
    let bit = size >> 1;
    while ((reversed & bit) !== 0) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed]!, real[index]!];
      [imaginary[index], imaginary[reversed]] = [imaginary[reversed]!, imaginary[index]!];
    }
  }

  for (let length = 2; length <= size; length *= 2) {
    const angle = (-2 * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    const halfLength = length / 2;

    for (let start = 0; start < size; start += length) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      for (let offset = 0; offset < halfLength; offset += 1) {
        const even = start + offset;
        const odd = even + halfLength;
        const oddReal = real[odd]! * twiddleReal - imaginary[odd]! * twiddleImaginary;
        const oddImaginary = real[odd]! * twiddleImaginary + imaginary[odd]! * twiddleReal;
        const evenReal = real[even]!;
        const evenImaginary = imaginary[even]!;

        real[even] = evenReal + oddReal;
        imaginary[even] = evenImaginary + oddImaginary;
        real[odd] = evenReal - oddReal;
        imaginary[odd] = evenImaginary - oddImaginary;
        const nextReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextReal;
      }
    }
  }
}

function findOnsetPeaks(flux: Float32Array, sampleRate: number): number[] {
  if (flux.length < 3) {
    return [];
  }

  const baselineWindow = Math.max(3, Math.round(sampleRate / HOP_SIZE));
  const halfWindow = Math.floor(baselineWindow / 2);
  const sortedWindow = new Float32Array(baselineWindow);
  const globalValues = [...flux].sort((first, second) => first - second);
  const globalMedian = globalValues[Math.floor(globalValues.length / 2)] ?? 0;
  const minimumGap = Math.ceil((MIN_ONSET_GAP_SECONDS * sampleRate) / HOP_SIZE);
  const peaks: number[] = [];

  for (let frame = 1; frame < flux.length - 1; frame += 1) {
    const level = flux[frame]!;
    if (level < flux[frame - 1]! || level <= flux[frame + 1]!) {
      continue;
    }

    const first = Math.max(0, frame - halfWindow);
    const last = Math.min(flux.length, first + baselineWindow);
    const sampleCount = last - first;
    for (let index = 0; index < sampleCount; index += 1) {
      sortedWindow[index] = flux[first + index]!;
    }
    const localMedian =
      sortedWindow.subarray(0, sampleCount).sort()[Math.floor(sampleCount / 2)] ?? 0;
    const threshold = Math.max(globalMedian * 1.8, localMedian * 2.5, 0.0002);

    if (level < threshold) {
      continue;
    }

    const previousIndex = peaks.at(-1);
    if (previousIndex === undefined || frame - previousIndex >= minimumGap) {
      peaks.push(frame);
    } else if (level > flux[previousIndex]!) {
      peaks[peaks.length - 1] = frame;
    }
  }

  return peaks;
}

function estimateBpm(onsetFrames: number[], frameCount: number, sampleRate: number): number | null {
  if (onsetFrames.length < 3) {
    return null;
  }

  const onsetMask = new Uint8Array(frameCount);
  for (const frame of onsetFrames) {
    onsetMask[frame] = 1;
  }

  const minimumLag = Math.floor((sampleRate * 60) / (180 * HOP_SIZE));
  const maximumLag = Math.ceil((sampleRate * 60) / (60 * HOP_SIZE));
  let bestLag = 0;
  let bestScore = 0;

  for (let lag = minimumLag; lag <= maximumLag; lag += 1) {
    let matches = 0;
    for (const frame of onsetFrames) {
      const expectedFrame = frame + lag;
      const hasMatch =
        (expectedFrame < frameCount && onsetMask[expectedFrame] === 1) ||
        (expectedFrame - 1 < frameCount && onsetMask[expectedFrame - 1] === 1) ||
        (expectedFrame + 1 < frameCount && onsetMask[expectedFrame + 1] === 1);
      if (hasMatch) {
        matches += 1;
      }
    }
    const score = matches / Math.max(1, onsetFrames.length);
    if (score > bestScore || (score === bestScore && lag < bestLag)) {
      bestScore = score;
      bestLag = lag;
    }
  }

  if (bestScore < 0.6 || bestLag === 0) {
    return null;
  }

  for (let lag = minimumLag; lag < bestLag; lag += 1) {
    let matches = 0;
    for (const frame of onsetFrames) {
      const expectedFrame = frame + lag;
      if (
        (expectedFrame < frameCount && onsetMask[expectedFrame] === 1) ||
        (expectedFrame - 1 < frameCount && onsetMask[expectedFrame - 1] === 1) ||
        (expectedFrame + 1 < frameCount && onsetMask[expectedFrame + 1] === 1)
      ) {
        matches += 1;
      }
    }
    if (matches / onsetFrames.length >= Math.max(0.5, bestScore * 0.7)) {
      bestLag = lag;
      break;
    }
  }

  return Math.round((60 * sampleRate) / (bestLag * HOP_SIZE));
}

type AnalysisRequest = {
  channels: ArrayBuffer[];
  sampleRate: number;
  targetRate: number;
};

self.onmessage = (event: MessageEvent<AnalysisRequest>) => {
  const { channels: buffers, sampleRate, targetRate } = event.data;
  const channels = buffers.map((buffer) => new Float32Array(buffer));
  const mono = downsampleToMono(channels, sampleRate, targetRate);
  const result = analyzePcmBeatMap(mono, targetRate);
  self.postMessage(result);
};
