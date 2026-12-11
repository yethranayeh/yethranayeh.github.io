import { atom } from "jotai";

import type { AudioBeatMap } from "@/features/Winamp/audioBeatMap";
import type { WinampSignal } from "@/features/Winamp/winampSignal";

export interface WinampTrack {
  id: string;
  title: string;
  assetUrl?: string;
  youtube?: { videoId: string; startSeconds: number };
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

export const demoWinampTrack: WinampTrack = {
  id: "winamp-demo",
  title: "DJ Mike Llama – Llama Whippin' Intro",
  assetUrl: "/audio/winamp.mp3",
  artist: "DJ Mike Llama",
  album: "Beats of Burdon",
  duration: 5.355102,
  kbps: 64,
  khz: 22.05,
  stereo: true,
};

export const winampTracksAtom = atom<WinampTrack[]>([demoWinampTrack]);
export const winampSignalAtom = atom<WinampSignal | null>(null);
export const winampBeatMapAtom = atom<(AudioBeatMap & { trackId: string }) | null>(null);
export const winampVolumeAtom = atom(80);
export const winampMutedAtom = atom(false);
export const winampBalanceAtom = atom(0);
export const winampRepeatAtom = atom(false);
export const winampShuffleAtom = atom(false);
export const winampEqEnabledAtom = atom(false);
export const winampBandsAtom = atom<readonly number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
export const winampPreampAtom = atom(0);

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
