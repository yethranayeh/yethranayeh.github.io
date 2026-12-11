import { useAtom, useAtomValue, useStore } from "jotai";
import { useCallback, useEffect, useRef, useState } from "react";

import { soundAtom } from "@/stores/soundAtom";
import {
  demoWinampTrack,
  loadWinampPlaylist,
  saveWinampPlaylist,
  winampBalanceAtom,
  winampBandsAtom,
  winampEqEnabledAtom,
  winampMutedAtom,
  winampPreampAtom,
  winampRepeatAtom,
  winampShuffleAtom,
  winampTracksAtom,
  winampVolumeAtom,
  type WinampTrack,
} from "@/stores/winamp.atom";
import { recordWinampPlaybackAtom, winampRecentTracksAtom } from "@/stores/winampHistory.atom";
import { createAudioGraph } from "./audioGraph";

export type PlaybackStatus = "playing" | "paused" | "stopped";
export type WinampAssetRequest = { requestId: string; url: string; title: string };
type PlaybackError = "playback" | "activation" | false;

type LocalTrack = { file: Blob; url: string };
type Session = {
  media: HTMLAudioElement;
  graph: ReturnType<typeof createAudioGraph> | null;
  trackId: string | null;
  files: Map<string, LocalTrack>;
  ready: Promise<void>;
  stopping: boolean;
  requestId?: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function seekMedia(media: HTMLAudioElement, seconds: number) {
  media.currentTime = clamp(seconds, 0, media.duration);
  return media.currentTime;
}

function getAssetSource(track: WinampTrack | undefined) {
  const url = track?.assetUrl;
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : undefined;
}

export function useWinampPlayer() {
  const store = useStore();
  const tracks = useAtomValue(winampTracksAtom);
  const history = useAtomValue(winampRecentTracksAtom);
  const recentTracks = history.flatMap((entry) => {
    const track = tracks.find(({ id }) => id === entry.id);
    return track || getAssetSource(entry) ? [track ?? entry] : [];
  });
  const [volume, setVolume] = useAtom(winampVolumeAtom);
  const [muted, setMuted] = useAtom(winampMutedAtom);
  const [balance, setBalance] = useAtom(winampBalanceAtom);
  const [repeat, setRepeat] = useAtom(winampRepeatAtom);
  const [shuffle, setShuffle] = useAtom(winampShuffleAtom);
  const [eqEnabled, setEqEnabled] = useAtom(winampEqEnabledAtom);
  const [bands, setBands] = useAtom(winampBandsAtom);
  const [preamp, setPreamp] = useAtom(winampPreampAtom);
  const { enabled: desktopSoundEnabled } = useAtomValue(soundAtom);
  const sessionRef = useRef<Session | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [status, setStatus] = useState<PlaybackStatus>("stopped");
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [error, setError] = useState<PlaybackError>(false);
  const [playlistError, setPlaylistError] = useState(false);

  const updatePlaylist = useCallback(
    (session: Session, playlist: WinampTrack[]) => {
      store.set(winampTracksAtom, playlist);
      void saveWinampPlaylist(
        playlist.map((track) => ({
          track,
          blob: session.files.get(track.id)?.file ?? null,
        })),
      ).then(
        () => {
          if (sessionRef.current === session) {
            setPlaylistError(false);
          }
        },
        () => {
          if (sessionRef.current === session) {
            setPlaylistError(true);
          }
        },
      );
    },
    [store],
  );

  const applyGraphSettings = useCallback(() => {
    const graph = sessionRef.current?.graph;
    if (!graph) {
      return;
    }
    const eqOn = store.get(winampEqEnabledAtom);
    const preampGain = eqOn ? 10 ** (store.get(winampPreampAtom) / 20) : 1;
    const gainEnabled = store.get(soundAtom).enabled && !store.get(winampMutedAtom);
    const now = graph.context.currentTime;
    graph.volume.gain.setValueAtTime(
      gainEnabled ? (store.get(winampVolumeAtom) / 100) * preampGain : 0,
      now,
    );
    graph.balance.pan.setValueAtTime(store.get(winampBalanceAtom) / 100, now);
    const gains = store.get(winampBandsAtom);
    graph.filters.forEach((filter, index) => {
      filter.gain.setValueAtTime(eqOn ? gains[index] : 0, now);
    });
  }, [store]);

  useEffect(() => {
    applyGraphSettings();
  }, [volume, muted, balance, eqEnabled, bands, preamp, desktopSoundEnabled, applyGraphSettings]);

  const selectTrack = useCallback((session: Session, track: WinampTrack | undefined) => {
    const id = track?.id ?? null;
    if (session.trackId === id) {
      return;
    }
    const { media } = session;
    session.stopping = true;
    session.trackId = id;
    media.pause();
    const src = getAssetSource(track) ?? (id && session.files.get(id)?.url);
    if (src) {
      media.src = src;
    } else {
      media.removeAttribute("src");
    }
    media.load();
    setTrackId(id);
    setPosition(0);
    setDuration(track?.duration ?? 0);
    setStatus("stopped");
    setError(false);
  }, []);

  const playTrack = useCallback(
    (id: string) => {
      const session = sessionRef.current;
      if (!session) {
        return;
      }

      const playlist = store.get(winampTracksAtom);
      let track = playlist.find((item) => item.id === id);
      if (!track) {
        const recent = store.get(winampRecentTracksAtom).find((item) => item.id === id);
        if (!recent || !getAssetSource(recent)) {
          return;
        }
        track = recent;
        updatePlaylist(session, [...playlist, track]);
      }

      selectTrack(session, track);
      session.stopping = false;
      setError(false);
      const { media } = session;
      try {
        if (!session.graph) {
          session.graph = createAudioGraph(media);
          applyGraphSettings();
          setAnalyser(session.graph.analyser);
        }
        if (media.ended) {
          media.currentTime = 0;
        }
        const { context } = session.graph;
        const resume = context.state === "running" ? Promise.resolve() : context.resume();
        void Promise.all([resume, media.play()]).catch((reason: unknown) => {
          if (sessionRef.current !== session || session.trackId !== id) {
            return;
          }
          if (reason instanceof DOMException && reason.name === "AbortError") {
            return;
          }
          setError(
            reason instanceof DOMException && reason.name === "NotAllowedError"
              ? "activation"
              : "playback",
          );
        });
      } catch {
        setError("playback");
      }
    },
    [applyGraphSettings, selectTrack, store, updatePlaylist],
  );

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session) {
      return;
    }
    session.stopping = true;
    session.media.pause();
    session.media.currentTime = 0;
    setPosition(0);
    setStatus("stopped");
  }, []);

  const openAssetTrack = useCallback(
    ({ requestId, url, title }: WinampAssetRequest) => {
      const session = sessionRef.current;
      if (!session || session.requestId === requestId) {
        return;
      }
      session.requestId = requestId;

      const assetUrl = url.split("/").map(encodeURIComponent).join("/");
      const assetTrack: WinampTrack =
        assetUrl === demoWinampTrack.assetUrl
          ? demoWinampTrack
          : { id: `asset:${assetUrl}`, title, assetUrl, addedAt: Date.now() };
      void session.ready.then(() => {
        if (sessionRef.current !== session || session.requestId !== requestId) {
          return;
        }
        const playlist = store.get(winampTracksAtom);
        if (!playlist.some(({ id }) => id === assetTrack.id)) {
          updatePlaylist(session, [...playlist, assetTrack]);
        }
        if (session.trackId === assetTrack.id) {
          stop();
        }
        playTrack(assetTrack.id);
      });
    },
    [playTrack, stop, store, updatePlaylist],
  );

  const next = useCallback(
    (ended = false) => {
      const playlist = store.get(winampTracksAtom);
      const index = playlist.findIndex(({ id }) => id === sessionRef.current?.trackId);
      if (index < 0) {
        return;
      }
      let nextTrack = playlist[index + 1];
      if (playlist.length > 1 && store.get(winampShuffleAtom)) {
        const pick = Math.floor(Math.random() * (playlist.length - 1));
        nextTrack = playlist[pick >= index ? pick + 1 : pick];
      } else if (!nextTrack && store.get(winampRepeatAtom)) {
        nextTrack = playlist[0];
      }
      if (nextTrack) {
        playTrack(nextTrack.id);
      } else if (ended) {
        stop();
      }
    },
    [playTrack, stop, store],
  );

  useEffect(() => {
    const media = new Audio();
    media.preload = "metadata";
    const session: Session = {
      media,
      graph: null,
      trackId: null,
      files: new Map(),
      ready: Promise.resolve(),
      stopping: true,
    };
    sessionRef.current = session;

    const onMetadata = () => {
      const seconds = Number.isFinite(media.duration) ? media.duration : 0;
      setDuration(seconds);
      const current = store.get(winampTracksAtom);
      const track = current.find(({ id }) => id === session.trackId);
      if (track && seconds > 0 && seconds !== track.duration) {
        const updated = current.map((item) =>
          item.id === track.id ? { ...item, duration: seconds } : item,
        );
        if (track.id !== demoWinampTrack.id) {
          updatePlaylist(session, updated);
        } else {
          store.set(winampTracksAtom, updated);
        }
      }
    };
    const onTime = () => setPosition(media.currentTime);
    const onPlaying = () => {
      setStatus("playing");
      const track = store.get(winampTracksAtom).find(({ id }) => id === session.trackId);
      if (track) {
        store.set(recordWinampPlaybackAtom, track);
      }
    };
    const onPause = () => {
      if (media.paused) {
        setStatus(session.stopping ? "stopped" : "paused");
      }
    };
    const onEnded = () => next(true);
    const onError = () => setError("playback");
    const listeners = {
      loadedmetadata: onMetadata,
      timeupdate: onTime,
      playing: onPlaying,
      pause: onPause,
      ended: onEnded,
      error: onError,
    };
    for (const [event, listener] of Object.entries(listeners)) {
      media.addEventListener(event, listener);
    }
    session.ready = loadWinampPlaylist()
      .catch(() => {
        if (sessionRef.current === session) {
          setPlaylistError(true);
        }
        return undefined;
      })
      .then((saved) => {
        if (sessionRef.current !== session) {
          return;
        }
        const restored = saved?.map(({ track, blob }) => {
          if (blob) {
            session.files.set(track.id, { file: blob, url: URL.createObjectURL(blob) });
          }
          return track.id === demoWinampTrack.id ? { ...demoWinampTrack, ...track } : track;
        }) ?? [demoWinampTrack];
        store.set(winampTracksAtom, restored);
        selectTrack(session, restored[0]);
      });

    return () => {
      sessionRef.current = null;
      for (const [event, listener] of Object.entries(listeners)) {
        media.removeEventListener(event, listener);
      }
      media.pause();
      media.removeAttribute("src");
      media.load();
      for (const { url } of session.files.values()) {
        URL.revokeObjectURL(url);
      }
      if (session.graph) {
        void session.graph.context.close();
      }
    };
  }, [next, selectTrack, store, updatePlaylist]);

  function afterRestore(change: (session: Session, playlist: WinampTrack[]) => void) {
    const session = sessionRef.current;
    if (session) {
      void session.ready.then(() => {
        if (sessionRef.current === session) {
          change(session, store.get(winampTracksAtom));
        }
      });
    }
  }

  return {
    tracks,
    recentTracks,
    track: tracks.find(({ id }) => id === trackId),
    status,
    position,
    duration,
    volume,
    muted,
    balance,
    repeat,
    shuffle,
    eqEnabled,
    bands,
    preamp,
    analyser,
    error,
    playlistError,
    play: () => {
      if (trackId) {
        playTrack(trackId);
      }
    },
    playTrack,
    openAssetTrack,
    pause: () => sessionRef.current?.media.pause(),
    stop,
    previous: () => {
      const session = sessionRef.current;
      if (!session) {
        return;
      }
      if (session.media.currentTime > 3) {
        session.media.currentTime = 0;
        setPosition(0);
        return;
      }
      const index = tracks.findIndex(({ id }) => id === session.trackId);
      const previous = tracks[index - 1] ?? tracks[repeat ? tracks.length - 1 : 0];
      if (previous) {
        playTrack(previous.id);
      }
    },
    next: () => next(),
    seek: (seconds: number) => {
      const media = sessionRef.current?.media;
      if (media && Number.isFinite(media.duration)) {
        setPosition(seekMedia(media, seconds));
      }
    },
    addFiles: (files: File[]) =>
      afterRestore((session, playlist) => {
        const added = files
          .filter(
            (file) =>
              file.type.startsWith("audio/") ||
              /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(file.name),
          )
          .map((file) => {
            const id = crypto.randomUUID();
            session.files.set(id, { file, url: URL.createObjectURL(file) });
            return { id, title: file.name, addedAt: Date.now() };
          });
        if (added.length > 0) {
          updatePlaylist(session, [...playlist, ...added]);
          if (!session.trackId) {
            selectTrack(session, added[0]);
          }
        } else if (files.length > 0) {
          setError("playback");
        }
      }),
    removeTrack: (id: string) =>
      afterRestore((session, playlist) => {
        const index = playlist.findIndex((item) => item.id === id);
        if (index < 0) {
          return;
        }
        const remaining = playlist.filter((item) => item.id !== id);
        if (session.trackId === id) {
          selectTrack(session, remaining[index] ?? remaining.at(-1));
        }
        const local = session.files.get(id);
        if (local) {
          URL.revokeObjectURL(local.url);
          session.files.delete(id);
        }
        updatePlaylist(session, remaining);
      }),
    moveTrack: (id: string, direction: -1 | 1) =>
      afterRestore((session, playlist) => {
        const index = playlist.findIndex((item) => item.id === id);
        const target = index + direction;
        if (index < 0 || !playlist[target]) {
          return;
        }
        const reordered = [...playlist];
        [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
        updatePlaylist(session, reordered);
      }),
    setVolume,
    setMuted,
    setBalance,
    setRepeat,
    setShuffle,
    setEqEnabled,
    setBand: (index: number, value: number) =>
      setBands((gains) => gains.map((gain, band) => (band === index ? value : gain))),
    setBands,
    setPreamp,
  };
}
