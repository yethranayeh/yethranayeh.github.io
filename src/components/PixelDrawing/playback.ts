// Frame clock for an animated drawing: elapsed time of the active stretch, and when it started.

export interface Playback {
  elapsedMs: number;
  startedAt: number | null;
}

export function pausedPlayback(): Playback {
  return { elapsedMs: 0, startedAt: null };
}

export function play(playback: Playback, now: number): Playback {
  if (playback.startedAt !== null) return playback;
  return { elapsedMs: playback.elapsedMs, startedAt: now };
}

export function pause(playback: Playback, now: number): Playback {
  if (playback.startedAt === null) return playback;
  return {
    elapsedMs: playback.elapsedMs + Math.max(0, now - playback.startedAt),
    startedAt: null,
  };
}

export function frameAt(elapsedMs: number, delayMs: number, frames: number): number {
  if (frames <= 1 || delayMs <= 0 || elapsedMs < 0) return 0;
  return Math.floor(elapsedMs / delayMs) % frames;
}

export function playbackFrame(
  playback: Playback,
  now: number,
  delayMs: number,
  frames: number,
): number {
  const elapsedMs =
    playback.startedAt === null
      ? playback.elapsedMs
      : playback.elapsedMs + Math.max(0, now - playback.startedAt);
  return frameAt(elapsedMs, delayMs, frames);
}
