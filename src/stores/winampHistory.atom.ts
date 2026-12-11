import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

import type { WinampTrack } from "./winamp.atom";

const historyLimit = 30;
const storedHistoryAtom = atomWithStorage<WinampTrack[]>(
  "portfolio-winamp-recently-played",
  [],
  undefined,
  { getOnInit: true },
);

export const winampRecentTracksAtom = atom((get) => {
  const history = get(storedHistoryAtom);
  return Array.isArray(history)
    ? history.filter(
        (track) => track && typeof track.id === "string" && typeof track.title === "string",
      )
    : [];
});

export const recordWinampPlaybackAtom = atom(null, (get, set, track: WinampTrack) => {
  const history = get(winampRecentTracksAtom);
  if (history[0]?.id === track.id) {
    return;
  }

  const recent = [track, ...history.filter(({ id }) => id !== track.id)].slice(0, historyLimit);
  try {
    set(storedHistoryAtom, recent);
  } catch {
    // History stays available for this visit when the browser can't write localStorage.
  }
});
