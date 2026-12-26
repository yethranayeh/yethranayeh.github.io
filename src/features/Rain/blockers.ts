// What keeps the rain from starting, or stops it calmly when it appears.
import type { MalwarePhase } from "@/features/Malware/state";

export type RainBlockState = {
  screensaver: boolean;
  malwarePhase: MalwarePhase;
  keyboardOpen: boolean;
  fullscreenOpen: boolean;
  videoPlaying: boolean;
};

export function isRainBlocked(state: RainBlockState): boolean {
  return (
    state.screensaver ||
    (state.malwarePhase !== "idle" && state.malwarePhase !== "unsupported") ||
    state.keyboardOpen ||
    state.fullscreenOpen ||
    state.videoPlaying
  );
}
