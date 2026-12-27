export interface Drawing<T = unknown> {
  width: number;
  height: number;
  frames: number;
  delayMs: number;
  stillFrame: number;
  draw(context: CanvasRenderingContext2D, frame: number, data: T): void;
}
