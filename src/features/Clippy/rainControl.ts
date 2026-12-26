import { atom } from "jotai";

export type RainMoment = "start" | "startAgain" | "roof" | "soak" | "dry";

// CSS px the bubble is lifted while he holds the sheet up.
export const clippyRoofAtom = atom(0);

export type RainClippyControl = {
  play(name: string, options?: { cut?: boolean; atMost?: number }): void;
  say(moment: RainMoment): void;
  said(): string;
};

let current: RainClippyControl | null = null;

export function setRainClippyControl(control: RainClippyControl | null): void {
  current = control;
}

export function getRainClippyControl(): RainClippyControl | null {
  return current;
}
