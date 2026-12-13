import { atom } from "jotai";
import { atomWithStorage, createJSONStorage, RESET } from "jotai/utils";

import { brakhageTrack, yshwaTrack } from "@/config/winampMusic";
import type { AudioBeatMap } from "@/features/Winamp/audioBeatMap";
import type { VisualizerMode } from "@/features/Winamp/visualizer/modes";
import type { WinampSignal } from "@/features/Winamp/winampSignal";

export interface WinampTrack {
  id: string;
  title: string;
  assetUrl?: string;
  youtube?: { videoId: string; startSeconds: number };
  attribution?: {
    sourceName: string;
    sourceUrl: string;
    licenseName: string;
    licenseUrl: string;
    encodedBitrate?: number;
  };
  artist?: string;
  album?: string;
  addedAt?: number;
  duration?: number;
  kbps?: number;
  khz?: number;
  stereo?: boolean;
}

export interface SavedWinampTrack {
  track: WinampTrack;
  blob: Blob | null;
}

export type PlaybackStatus = "playing" | "paused" | "stopped";

export const demoWinampTrack: WinampTrack = {
  id: "winamp-demo",
  title: "Llama Whippin' Intro",
  assetUrl: "/audio/winamp.mp3",
  artist: "DJ Mike Llama",
  album: "Beats of Burdon",
  duration: 5.355102,
  kbps: 64,
  khz: 22.05,
  stereo: true,
};

export const winampBuiltInTracks: WinampTrack[] = [demoWinampTrack, brakhageTrack, yshwaTrack];
export const winampTracksAtom = atom<WinampTrack[]>(winampBuiltInTracks);
export const winampTrackIdAtom = atom<string | null>(null);
export const winampCurrentTrackAtom = atom((get) => {
  const trackId = get(winampTrackIdAtom);
  return get(winampTracksAtom).find(({ id }) => id === trackId);
});
export const winampPlaybackStatusAtom = atom<PlaybackStatus | "buffering">("stopped");
export const winampSignalAtom = atom<WinampSignal | null>(null);
export const winampBeatMapAtom = atom<(AudioBeatMap & { trackId: string }) | null>(null);
const winampPreferenceStorage = {
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Preferences remain usable for this visit when the browser can't write localStorage.
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // The preference still resets for this visit.
    }
  },
};

function winampPreferenceAtom<Value>(key: string, initialValue: Value) {
  return atomWithStorage(
    key,
    initialValue,
    createJSONStorage<Value>(() => winampPreferenceStorage),
    {
      getOnInit: true,
    },
  );
}

export const winampVolumeAtom = winampPreferenceAtom("portfolio-winamp-volume", 80);
export const winampMutedAtom = winampPreferenceAtom("portfolio-winamp-muted", false);
export const winampPreventsScreensaverAtom = winampPreferenceAtom(
  "portfolio-winamp-prevent-screensaver",
  true,
);
export const winampBalanceAtom = winampPreferenceAtom("portfolio-winamp-balance", 0);
export const winampRepeatAtom = winampPreferenceAtom("portfolio-winamp-repeat", false);
export const winampShuffleAtom = winampPreferenceAtom("portfolio-winamp-shuffle", false);
export const winampEqEnabledAtom = winampPreferenceAtom("portfolio-winamp-eq-enabled", false);
export const winampBandsAtom = winampPreferenceAtom<readonly number[]>(
  "portfolio-winamp-eq-bands",
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
);
export const winampPreampAtom = winampPreferenceAtom("portfolio-winamp-eq-preamp", 0);
export const winampVisualizerModeAtom = winampPreferenceAtom<VisualizerMode>(
  "portfolio-winamp-visualizer-mode",
  "spectrum",
);

export const resetWinampPlaybackPreferencesAtom = atom(null, (_get, set) => {
  set(winampVolumeAtom, RESET);
  set(winampMutedAtom, RESET);
  set(winampPreventsScreensaverAtom, RESET);
  set(winampBalanceAtom, RESET);
  set(winampRepeatAtom, RESET);
  set(winampShuffleAtom, RESET);
  set(winampEqEnabledAtom, RESET);
  set(winampBandsAtom, RESET);
  set(winampPreampAtom, RESET);
  set(winampVisualizerModeAtom, RESET);
});

const databaseName = "portfolio-winamp-playlist-v2";
const storeName = "playlist";
let pendingWrite = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Winamp storage is busy in another tab."));
  });
}

export async function loadWinampPlaylist(): Promise<SavedWinampTrack[] | undefined> {
  await pendingWrite.catch(() => undefined);
  if (typeof indexedDB === "undefined") {
    throw new Error("Browser storage is unavailable.");
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).get("tracks");
    transaction.oncomplete = () => {
      database.close();
      resolve(request.result as SavedWinampTrack[] | undefined);
    };
    transaction.onabort = transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Couldn't read the saved Winamp playlist."));
    };
  });
}

export function saveWinampPlaylist(tracks: SavedWinampTrack[]): Promise<void> {
  pendingWrite = pendingWrite.catch(() => undefined).then(() => writePlaylist(tracks));
  return pendingWrite;
}

async function writePlaylist(tracks: SavedWinampTrack[]): Promise<void> {
  if (typeof indexedDB === "undefined") {
    throw new Error("Browser storage is unavailable.");
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(tracks, "tracks");
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onabort = transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Couldn't save the Winamp playlist."));
    };
  });
}
