import { atom } from "jotai";

// How many video players are playing right now. Kept in its own store so the video player does not
// pull in the Winamp store.
export const playingVideoCountAtom = atom(0);

export const setVideoPlayingAtom = atom(null, (_get, set, playing: boolean) => {
  set(playingVideoCountAtom, (count) => (playing ? count + 1 : Math.max(0, count - 1)));
});
