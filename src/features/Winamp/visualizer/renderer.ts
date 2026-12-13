import type { WinampSignalFrame } from "../winampSignal";

export type VisualizerRenderer = {
  resize(): void;
  draw(seconds: number, elapsed: number, frame?: WinampSignalFrame): void;
  dispose?(): void;
};
