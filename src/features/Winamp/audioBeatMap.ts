export type AudioBeatMap = {
  /** Estimated onset positions in seconds, relative to the start of the track. */
  onsets: number[];
  /** Approximate tempo, or null when the recording has no reliable pulse. */
  bpm: number | null;
};

const ANALYSIS_SAMPLE_RATE = 11_025;

/** Decode a local audio file and derive an approximate beat map without uploading it. */
export async function analyzeAudioBeatMap(
  context: AudioContext,
  data: ArrayBuffer,
  signal: AbortSignal,
): Promise<AudioBeatMap> {
  throwIfAborted(signal);

  const decoded = await context.decodeAudioData(data);
  throwIfAborted(signal);

  return analyzeAudioBufferInWorker(decoded, ANALYSIS_SAMPLE_RATE, signal);
}

function analyzeAudioBufferInWorker(buffer: AudioBuffer, targetRate: number, signal: AbortSignal) {
  return new Promise<AudioBeatMap>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }

    const worker = new Worker(new URL("./audioBeatMap.worker.ts", import.meta.url), {
      type: "module",
    });
    let settled = false;

    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const finish = (callback: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      callback();
    };
    const onAbort = () => finish(() => reject(abortError()));
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
      buffer.getChannelData(index),
    );
    const channelBuffers = channels.map((channel) => channel.buffer as ArrayBuffer);

    signal.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<AudioBeatMap>) => finish(() => resolve(event.data));
    worker.onerror = (event) =>
      finish(() => reject(new Error(event.message || "Audio beat analysis failed")));
    try {
      worker.postMessage(
        { channels: channelBuffers, sampleRate: buffer.sampleRate, targetRate },
        channelBuffers,
      );
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw abortError();
  }
}

function abortError(): DOMException {
  return new DOMException("Audio beat analysis was aborted", "AbortError");
}
