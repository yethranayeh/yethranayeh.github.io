// Lays short overlapping pieces of a steady recording over each other in random order and wraps the end into the
// start, so the result loops without a seam. Two channels get different orders: stereo from a mono file.

type AudioContextLike<T extends AudioBufferLike = AudioBufferLike> = {
  readonly sampleRate: number;
  createBuffer(channels: number, length: number, sampleRate: number): T;
};

type AudioBufferLike = {
  getChannelData(channel: number): Float32Array;
};

export function weave<T extends AudioBufferLike = AudioBufferLike>(
  ac: AudioContextLike<T>,
  source: AudioBufferLike,
  seconds = 10,
  channels = 1,
  piece = 0.8,
): T {
  const rate = ac.sampleRate,
    from = source.getChannelData(0),
    n = Math.round(seconds * rate),
    size = Math.min(Math.round(piece * rate), from.length - 1);
  const out = ac.createBuffer(channels, n, rate),
    bell = new Float32Array(size);
  for (let i = 0; i < size; i++) bell[i] = Math.sin((Math.PI * (i + 0.5)) / size);
  const count = Math.round((n / size) * 2),
    step = n / count;
  for (let c = 0; c < channels; c++) {
    const to = out.getChannelData(c);
    let last = -size;
    for (let k = 0; k < count; k++) {
      let p: number;
      const room = from.length - size,
        apart = Math.min(size * 0.4, room * 0.3);
      do p = Math.floor(Math.random() * room);
      while (Math.abs(p - last) < apart);
      last = p;
      let sum = 0;
      for (let i = 0; i < size; i++) sum += from[p + i] ** 2;
      const level = 0.12 / (Math.sqrt(sum / size) || 1),
        at = Math.floor(k * step);
      for (let i = 0; i < size; i++) to[(at + i) % n] += from[p + i] * bell[i] * level;
    }
    for (let i = 0; i < n; i++) to[i] = 0.6 * Math.tanh(to[i] / 0.6); // rounds off single loud splashes
  }
  return out;
}
