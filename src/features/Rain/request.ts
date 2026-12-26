import { atom, getDefaultStore } from "jotai";

export const rainRequestAtom = atom(0);

/** Asks a running rain window to start playing; the counter only ever grows. */
export function requestRain(): void {
  getDefaultStore().set(rainRequestAtom, (n) => n + 1);
}
