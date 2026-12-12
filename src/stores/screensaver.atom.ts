import { atom } from "jotai";

import { winampPlaybackStatusAtom, winampPreventsScreensaverAtom } from "./winamp.atom";

export const isScreensaverActiveAtom = atom(false);

export const screensaverTypeAtom = atom<"idle" | "manual">("idle");

export const automaticScreensaverInhibitedAtom = atom(
  (get) => get(winampPreventsScreensaverAtom) && get(winampPlaybackStatusAtom) === "playing",
);

export const startAutomaticScreensaverAtom = atom(null, (get, set) => {
  if (!get(automaticScreensaverInhibitedAtom)) {
    set(screensaverTypeAtom, "idle");
    set(isScreensaverActiveAtom, true);
  }
});
