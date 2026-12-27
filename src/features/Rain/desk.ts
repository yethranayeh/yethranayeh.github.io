// Types the rain and the shelter need from the desktop around them.

export type Rect = { id: string; x: number; y: number; w: number; h: number };

export type RainLines = {
  rain: string[];
  rainRoof: string;
  rainSoak: string;
  rainDry: string;
  back?: string;
};

export type RainGroup = {
  each(fn: (dt: number, now: number) => void): () => void;
  paint: ((now: number, dt: number) => void) | null;
  stop(): void;
};

export type RainDesk = {
  S: number;
  Art: {
    make(w: number, h: number): HTMLCanvasElement;
    box(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void;
  };
  stage: HTMLElement;
  cw: number;
  ch: number;
  still: boolean;
  game: boolean;
  idle: boolean;
  Group: new () => RainGroup;
  clippy: { play(name: string, options?: { cut?: boolean; atMost?: number }): void };
  say(text: string, options?: { buttons?: unknown[] }): void;
  readonly said: string;
  windows: Rect[];
  bar: { y: number; left: number; h: number };
  clippyBox: {
    readonly offsetLeft: number;
    readonly offsetTop: number;
    readonly offsetHeight: number;
    readonly firstElementChild: HTMLElement | null;
  };
  roof: number;
  placeBubble(): void;
  sound: { set(frequency: number, loudness: number): void; stop(): void };
  /** Loudness of the drops on the sheet, 0 to 1. */
  paper(loudness: number): void;
  lines: RainLines;
};
