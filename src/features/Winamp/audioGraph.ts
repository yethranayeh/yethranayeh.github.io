export const EQ_FREQUENCIES = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;

export function createAudioGraph(media: HTMLAudioElement) {
  const context = new AudioContext();
  const source = context.createMediaElementSource(media);
  const filters = EQ_FREQUENCIES.map((frequency, index) => {
    const filter = context.createBiquadFilter();
    filter.type =
      index === 0 ? "lowshelf" : index === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    return filter;
  });
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.72;
  const balance = context.createStereoPanner();
  const volume = context.createGain();

  let upstream: AudioNode = source;
  for (const filter of filters) {
    upstream = upstream.connect(filter);
  }
  upstream.connect(analyser).connect(balance).connect(volume).connect(context.destination);

  return { context, filters, analyser, balance, volume };
}
