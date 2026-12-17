import { useAtom, useAtomValue, useStore } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { soundAtom } from "@/stores/soundAtom";
import { abayYoutubeVideoId, winampStartup } from "@/config/winampStartup";
import {
  demoWinampTrack,
  loadWinampPlaylist,
  resetWinampPlaybackPreferencesAtom,
  saveWinampPlaylist,
  winampBalanceAtom,
  winampBandsAtom,
  winampBeatMapAtom,
  winampBuiltInTracks,
  winampEqEnabledAtom,
  winampMutedAtom,
  winampPlaybackStatusAtom,
  winampPreampAtom,
  winampRepeatAtom,
  winampShuffleAtom,
  winampSignalAtom,
  winampTrackIdAtom,
  winampTracksAtom,
  winampVolumeAtom,
  type WinampTrack,
} from "@/stores/winamp.atom";
import {
  recordWinampPlaybackAtom,
  resetWinampHistoryAtom,
  winampRecentTracksAtom,
} from "@/stores/winampHistory.atom";
import { analyzeAudioBeatMap, type AudioBeatMap } from "./audioBeatMap";
import { createAudioGraph } from "./audioGraph";
import { useWinampMediaSession } from "./winampMediaSession";
import { loadWinampResume, saveWinampResume } from "./winampResume";
import { mountYoutubePlayer, type YoutubePlayer, type YoutubePlayerError } from "./youtubePlayer";

export type WinampAssetRequest = { requestId: string; url: string; title: string };
type PlaybackError = "playback" | "activation" | YoutubePlayerError | false;

const removedStartupTrackId = "asset:/audio/abay-i-have-a-dream.mp3";

type YoutubePlayback = {
  trackId: string;
  videoId: string;
  position: number;
  duration: number;
  anchor?: number;
  player?: YoutubePlayer;
  wantsPlay: boolean;
  ended: boolean;
  failure?: YoutubePlayerError;
};

type LocalTrack = { file: Blob; url: string };
type Session = {
  media: HTMLAudioElement;
  graph: ReturnType<typeof createAudioGraph> | null;
  trackId: string | null;
  files: Map<string, LocalTrack>;
  beatMaps: Map<string, AudioBeatMap>;
  beatMapJob?: AbortController;
  ready: Promise<void>;
  stopping: boolean;
  resumeTrackId?: string;
  resumePosition?: number;
  resumeWrittenAt: number;
  requestId?: string;
  youtube?: YoutubePlayback;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function seekMedia(media: HTMLAudioElement, seconds: number) {
  media.currentTime = clamp(seconds, 0, media.duration);
  return media.currentTime;
}

function findBuiltInTrack(id: string | undefined) {
  return winampBuiltInTracks.find((track) => track.id === id);
}

function getAssetSource(track: WinampTrack | undefined) {
  const builtInUrl = findBuiltInTrack(track?.id)?.assetUrl;
  if (builtInUrl) {
    return builtInUrl;
  }
  const url = track?.assetUrl;
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : undefined;
}

async function loadTrackBytes(track: WinampTrack, file: Blob | undefined, signal: AbortSignal) {
  if (file) {
    return file.arrayBuffer();
  }
  const assetUrl = getAssetSource(track);
  if (assetUrl?.startsWith("/")) {
    const response = await fetch(assetUrl, { signal });
    if (response.ok) {
      return response.arrayBuffer();
    }
  }
}

function youtubeTime(playback: YoutubePlayback) {
  const elapsed = playback.anchor === undefined ? 0 : (performance.now() - playback.anchor) / 1000;
  return Math.min(playback.position + elapsed, playback.duration || Infinity);
}

function rememberPosition(session: Session, immediate = false) {
  const { trackId, media, youtube } = session;
  const now = performance.now();
  if (
    !trackId ||
    trackId !== session.resumeTrackId ||
    (!immediate && now - session.resumeWrittenAt < 1000)
  ) {
    return;
  }
  const seconds = youtube ? youtubeTime(youtube) : media.currentTime;
  if (seconds !== session.resumePosition) {
    saveWinampResume({ trackId, seconds });
    session.resumePosition = seconds;
    session.resumeWrittenAt = now;
  }
}

function rememberPlayingTrack(session: Session, trackId: string) {
  if (session.resumeTrackId !== trackId) {
    session.resumeTrackId = trackId;
    session.resumePosition = undefined;
  }
  rememberPosition(session, true);
}

function seekYoutube(playback: YoutubePlayback, seconds: number) {
  playback.position = clamp(seconds, 0, playback.duration || Infinity);
  if (playback.anchor !== undefined) {
    playback.anchor = performance.now();
  }
  playback.ended = false;
  playback.player?.seek(playback.position);
  return playback.position;
}

function pauseYoutube(playback: YoutubePlayback) {
  playback.position = youtubeTime(playback);
  playback.anchor = undefined;
  playback.wantsPlay = false;
  playback.player?.pause();
}

function detachYoutubePlayer(playback: YoutubePlayback) {
  pauseYoutube(playback);
  playback.player = undefined;
}

export function useWinampPlayer({ revealVisualizer }: { revealVisualizer: () => void }) {
  const store = useStore();
  const tracks = useAtomValue(winampTracksAtom);
  const libraryTracks = useMemo(
    () => [
      ...tracks,
      ...winampBuiltInTracks.filter((builtIn) => !tracks.some(({ id }) => id === builtIn.id)),
    ],
    [tracks],
  );
  const history = useAtomValue(winampRecentTracksAtom);
  const recentTracks = history
    .filter(({ id }) => id !== removedStartupTrackId)
    .flatMap((entry) => {
      const track = libraryTracks.find(({ id }) => id === entry.id);
      return track || getAssetSource(entry) || entry.youtube ? [track ?? entry] : [];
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
  const startYoutubeRef = useRef<(() => void) | null>(null);
  const trackId = useAtomValue(winampTrackIdAtom);
  const [playbackStatus, setStatus] = useAtom(winampPlaybackStatusAtom);
  const status = playbackStatus === "buffering" ? "playing" : playbackStatus;
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const signal = useAtomValue(winampSignalAtom);
  const [error, setError] = useState<PlaybackError>(false);
  const [playlistError, setPlaylistError] = useState(false);
  const [youtubeHost, setYoutubeHost] = useState<HTMLDivElement | null>(null);
  const activeTrack = tracks.find(({ id }) => id === trackId);
  useWinampMediaSession({ track: activeTrack, status, position, duration });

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
    graph.preamp.gain.setValueAtTime(preampGain, now);
    graph.volume.gain.setValueAtTime(gainEnabled ? store.get(winampVolumeAtom) / 100 : 0, now);
    graph.balance.pan.setValueAtTime(store.get(winampBalanceAtom) / 100, now);
    const gains = store.get(winampBandsAtom);
    graph.filters.forEach((filter, index) => {
      filter.gain.setValueAtTime(eqOn ? gains[index] : 0, now);
    });
  }, [store]);

  useEffect(() => {
    applyGraphSettings();
    const youtube = sessionRef.current?.youtube?.player;
    youtube?.setVolume(volume);
    youtube?.setMuted(muted || !desktopSoundEnabled);
  }, [volume, muted, balance, eqEnabled, bands, preamp, desktopSoundEnabled, applyGraphSettings]);

  const selectTrack = useCallback(
    (session: Session, track: WinampTrack | undefined, startSeconds?: number) => {
      const id = track?.id ?? null;
      if (session.trackId === id && startSeconds === undefined) {
        return;
      }
      rememberPosition(session, true);
      if (session.youtube) {
        pauseYoutube(session.youtube);
      }
      session.beatMapJob?.abort();
      session.beatMapJob = undefined;
      session.graph?.signal.stop();
      session.graph?.signal.reset();
      store.set(winampSignalAtom, null);
      const beatMap = id ? session.beatMaps.get(id) : undefined;
      store.set(winampBeatMapAtom, id && beatMap ? { ...beatMap, trackId: id } : null);

      session.youtube = track?.youtube
        ? {
            trackId: track.id,
            videoId: track.youtube.videoId,
            position: startSeconds ?? track.youtube.startSeconds,
            duration: track.duration ?? 0,
            wantsPlay: false,
            ended: false,
            failure: track.youtube.videoId === abayYoutubeVideoId ? "notEmbeddable" : undefined,
          }
        : undefined;
      const { media } = session;
      session.stopping = !session.youtube && startSeconds === undefined;
      session.trackId = id;
      media.pause();
      const src = getAssetSource(track) ?? (id && session.files.get(id)?.url);
      if (src?.startsWith("https://")) {
        media.crossOrigin = "anonymous";
      } else {
        media.removeAttribute("crossorigin");
      }
      if (src) {
        media.src = src;
      } else {
        media.removeAttribute("src");
      }
      media.load();
      if (src && startSeconds !== undefined) {
        media.currentTime = startSeconds;
      }
      store.set(winampTrackIdAtom, id);
      setPosition(session.youtube?.position ?? startSeconds ?? 0);
      setDuration(track?.duration ?? 0);
      setStatus(session.stopping ? "stopped" : "paused");
      setError(session.youtube?.failure ?? false);
    },
    [setStatus, store],
  );

  const playTrack = useCallback(
    (id: string) => {
      const session = sessionRef.current;
      if (!session) {
        return;
      }

      const playlist = store.get(winampTracksAtom);
      let track = playlist.find((item) => item.id === id);
      if (!track) {
        const available =
          findBuiltInTrack(id) ?? store.get(winampRecentTracksAtom).find((item) => item.id === id);
        if (
          !available ||
          available.id === removedStartupTrackId ||
          (!getAssetSource(available) && !available.youtube)
        ) {
          return;
        }
        track = available;
        updatePlaylist(session, [...playlist, track]);
      }

      selectTrack(session, track);
      session.stopping = false;
      setError(false);
      if (session.youtube) {
        const playback = session.youtube;
        revealVisualizer();
        if (playback.failure === "notEmbeddable") {
          setError(playback.failure);
          return;
        }
        if (playback.ended || (playback.duration > 0 && playback.position >= playback.duration)) {
          setPosition(seekYoutube(playback, track.youtube?.startSeconds ?? 0));
        }
        playback.wantsPlay = true;
        startYoutubeRef.current?.();
        return;
      }
      const { media } = session;
      try {
        if (!session.graph) {
          session.graph = createAudioGraph(media);
          applyGraphSettings();
        }
        if (media.ended) {
          media.currentTime = 0;
        }
        const { context } = session.graph;
        const resume = context.state === "running" ? Promise.resolve() : context.resume();
        return Promise.all([resume, media.play()]).then(
          () =>
            sessionRef.current === session && session.trackId === id && !media.paused
              ? "playing"
              : "interrupted",
          (reason: unknown) => {
            if (
              sessionRef.current !== session ||
              session.trackId !== id ||
              (reason instanceof DOMException && reason.name === "AbortError")
            ) {
              return "interrupted";
            }
            const error =
              reason instanceof DOMException && reason.name === "NotAllowedError"
                ? "activation"
                : "playback";
            setError(error);
            return error;
          },
        );
      } catch {
        setError("playback");
        return "playback";
      }
    },
    [applyGraphSettings, revealVisualizer, selectTrack, store, updatePlaylist],
  );

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session) {
      return;
    }
    session.stopping = true;
    if (session.youtube) {
      pauseYoutube(session.youtube);
      seekYoutube(session.youtube, 0);
    }
    session.media.pause();
    session.media.currentTime = 0;
    rememberPosition(session, true);
    setPosition(0);
    setStatus("stopped");
  }, [setStatus]);

  useEffect(() => {
    const session = sessionRef.current;
    const playback = session?.youtube;
    if (
      !session ||
      !playback ||
      playback.trackId !== trackId ||
      playback.failure === "notEmbeddable" ||
      !youtubeHost
    ) {
      return;
    }

    let visible = false;
    const isCurrent = () => sessionRef.current === session && session.youtube === playback;
    const startWhenVisible = () => {
      if (isCurrent() && playback.wantsPlay && playback.player && visible && !document.hidden) {
        playback.wantsPlay = false;
        playback.player.play();
      }
    };
    startYoutubeRef.current = startWhenVisible;

    const syncMetadata = (player: YoutubePlayer) => {
      const current = store.get(winampTracksAtom);
      const track = current.find(({ id }) => id === playback.trackId);
      if (!track) {
        return;
      }
      const seconds = player.getDuration();
      const title = track.title === `YouTube · ${playback.videoId}` ? player.getTitle() : undefined;
      if (seconds > 0) {
        playback.duration = seconds;
        setDuration(seconds);
      }
      if ((seconds > 0 && seconds !== track.duration) || (title && title !== track.title)) {
        updatePlaylist(
          session,
          current.map((item) =>
            item.id === track.id
              ? { ...item, title: title ?? item.title, duration: seconds || item.duration }
              : item,
          ),
        );
      }
    };

    const dispose = mountYoutubePlayer(youtubeHost, {
      videoId: playback.videoId,
      startSeconds: playback.position,
      title: store.get(winampTracksAtom).find(({ id }) => id === trackId)?.title ?? "YouTube",
      onReady(player) {
        if (!isCurrent()) {
          return;
        }
        playback.player = player;
        player.setVolume(store.get(winampVolumeAtom));
        player.setMuted(store.get(winampMutedAtom) || !store.get(soundAtom).enabled);
        syncMetadata(player);
        startWhenVisible();
      },
      onStateChange(state) {
        if (!isCurrent()) {
          return;
        }
        const player = playback.player;
        if (state === "playing" && player) {
          if (document.hidden || !visible) {
            pauseYoutube(playback);
            return;
          }
          syncMetadata(player);
          session.stopping = false;
          playback.position = player.getCurrentTime();
          playback.anchor = performance.now();
          playback.ended = false;
          setPosition(playback.position);
          setStatus("playing");
          setError(false);
          rememberPlayingTrack(session, trackId);
          const track = store.get(winampTracksAtom).find(({ id }) => id === trackId);
          if (track) {
            store.set(recordWinampPlaybackAtom, track);
          }
        } else if (state === "paused" || state === "ended" || state === "buffering") {
          playback.position =
            state === "ended" && playback.duration ? playback.duration : youtubeTime(playback);
          playback.anchor = undefined;
          playback.ended = state === "ended";
          setPosition(playback.position);
          if (state === "buffering") {
            if (store.get(winampPlaybackStatusAtom) === "playing") {
              setStatus("buffering");
            }
          } else {
            rememberPosition(session, true);
            setStatus(session.stopping ? "stopped" : "paused");
          }
        } else if (state === "cued" && player) {
          syncMetadata(player);
        }
      },
      onError(reason) {
        if (isCurrent()) {
          playback.failure = reason;
          pauseYoutube(playback);
          rememberPosition(session, true);
          setStatus("paused");
          setError(reason);
        }
      },
      onAutoplayBlocked() {
        if (isCurrent()) {
          playback.wantsPlay = false;
          setStatus("paused");
          setError("activation");
        }
      },
    });

    const interval = window.setInterval(() => {
      if (!isCurrent() || !playback.player || playback.anchor === undefined) {
        return;
      }
      const estimated = youtubeTime(playback);
      const sample = playback.player.getCurrentTime();
      // Re-anchor on a seek or ad jump. Small differences come from the iframe's coarse clock.
      playback.position = Math.abs(sample - estimated) > 0.4 ? sample : estimated;
      playback.anchor = performance.now();
      setPosition(playback.position);
      rememberPosition(session);
      syncMetadata(playback.player);
    }, 250);
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio > 0.5;
        if (!visible && playback.anchor !== undefined) {
          pauseYoutube(playback);
          if (isCurrent()) {
            rememberPosition(session, true);
            setPosition(playback.position);
            setStatus("paused");
          }
        } else {
          startWhenVisible();
        }
      },
      { threshold: [0, 0.5, 0.51, 1] },
    );
    observer.observe(youtubeHost);
    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseYoutube(playback);
        if (isCurrent() && !session.stopping) {
          rememberPosition(session, true);
          setPosition(playback.position);
          setStatus("paused");
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      startYoutubeRef.current = null;
      detachYoutubePlayer(playback);
      dispose();
      if (isCurrent() && !session.stopping) {
        rememberPosition(session, true);
        setPosition(playback.position);
        setStatus("paused");
      }
    };
  }, [setStatus, store, trackId, updatePlaylist, youtubeHost]);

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

  const next = useCallback(() => {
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
    }
  }, [playTrack, store]);

  useEffect(() => {
    const media = new Audio();
    media.preload = "metadata";
    const session: Session = {
      media,
      graph: null,
      trackId: null,
      files: new Map(),
      beatMaps: new Map(),
      ready: Promise.resolve(),
      stopping: true,
      resumeWrittenAt: -Infinity,
    };
    sessionRef.current = session;

    const onMetadata = () => {
      if (session.youtube) {
        return;
      }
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
    const onTime = () => {
      if (!session.youtube) {
        setPosition(media.currentTime);
        if (!media.paused) {
          rememberPosition(session);
        }
      }
    };
    const stopSignal = () => {
      session.graph?.signal.stop();
      store.set(winampSignalAtom, null);
    };
    const onWaiting = () => {
      if (!session.youtube) {
        stopSignal();
        if (!media.paused && store.get(winampPlaybackStatusAtom) === "playing") {
          setStatus("buffering");
        }
      }
    };
    const onPlaying = () => {
      if (session.youtube || media.paused) {
        return;
      }
      setStatus("playing");
      const track = store.get(winampTracksAtom).find(({ id }) => id === session.trackId);
      if (track) {
        rememberPlayingTrack(session, track.id);
        store.set(recordWinampPlaybackAtom, track);
      }
      const graph = session.graph;
      if (!graph) {
        return;
      }
      graph.signal.start();
      store.set(winampSignalAtom, graph.signal);
      if (!track || session.beatMaps.has(track.id) || session.beatMapJob) {
        return;
      }
      const job = new AbortController();
      session.beatMapJob = job;
      void loadTrackBytes(track, session.files.get(track.id)?.file, job.signal)
        .then((bytes) => bytes && analyzeAudioBeatMap(graph.context, bytes, job.signal))
        .then((beatMap) => {
          if (beatMap && !job.signal.aborted) {
            session.beatMaps.set(track.id, beatMap);
            store.set(winampBeatMapAtom, { ...beatMap, trackId: track.id });
          }
        })
        .catch(() => {
          // A track may play through the media element even when offline decoding is unavailable.
        })
        .finally(() => {
          if (session.beatMapJob === job) {
            session.beatMapJob = undefined;
          }
        });
    };
    const onPause = () => {
      if (!session.youtube && media.paused) {
        rememberPosition(session, true);
        stopSignal();
        setStatus(session.stopping ? "stopped" : "paused");
      }
    };
    const onEnded = () => {
      if (!session.youtube && media.ended) {
        rememberPosition(session, true);
        stopSignal();
        setStatus("paused");
      }
    };
    const onSeek = () => session.graph?.signal.reset();
    const onError = () => {
      if (!session.youtube && media.hasAttribute("src")) {
        stopSignal();
        setStatus(session.stopping ? "stopped" : "paused");
        setError("playback");
      }
    };
    const listeners = {
      loadedmetadata: onMetadata,
      timeupdate: onTime,
      playing: onPlaying,
      waiting: onWaiting,
      pause: onPause,
      ended: onEnded,
      seeking: onSeek,
      error: onError,
    };
    for (const [event, listener] of Object.entries(listeners)) {
      media.addEventListener(event, listener);
    }
    const savePositionOnExit = () => rememberPosition(session, true);
    const savePositionWhenHidden = () => {
      if (document.hidden) {
        savePositionOnExit();
      }
    };
    window.addEventListener("pagehide", savePositionOnExit);
    document.addEventListener("visibilitychange", savePositionWhenHidden);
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
        let restored =
          saved
            ?.filter(({ track }) => track.id !== removedStartupTrackId)
            .map(({ track, blob }) => {
              if (blob) {
                session.files.set(track.id, { file: blob, url: URL.createObjectURL(blob) });
              }
              if (track.id === winampStartup.track.id) {
                return { ...track, ...winampStartup.track };
              }
              if (track.id === demoWinampTrack.id) {
                return { ...demoWinampTrack, ...track, title: demoWinampTrack.title };
              }
              const builtIn = findBuiltInTrack(track.id);
              return builtIn ? { ...track, ...builtIn } : track;
            }) ?? winampBuiltInTracks;
        const resume = loadWinampResume();
        const recentTrack = restored.find(
          (track) =>
            track.id === resume?.trackId &&
            (track.youtube || getAssetSource(track) || session.files.has(track.id)),
        );
        const defaultTrack = restored.find(({ id }) => id === winampStartup.track.id);
        if (!recentTrack && !defaultTrack) {
          restored = [winampStartup.track, ...restored];
        }
        const openingTrack = recentTrack ?? defaultTrack ?? winampStartup.track;
        const startSeconds =
          resume?.trackId === openingTrack.id ? resume.seconds : winampStartup.startSeconds;
        store.set(winampTracksAtom, restored);
        selectTrack(session, openingTrack, startSeconds);
        session.resumeTrackId = openingTrack.id;
        session.resumePosition = startSeconds;
      });

    return () => {
      savePositionOnExit();
      sessionRef.current = null;
      window.removeEventListener("pagehide", savePositionOnExit);
      document.removeEventListener("visibilitychange", savePositionWhenHidden);
      for (const [event, listener] of Object.entries(listeners)) {
        media.removeEventListener(event, listener);
      }
      media.pause();
      media.removeAttribute("src");
      media.load();
      for (const { url } of session.files.values()) {
        URL.revokeObjectURL(url);
      }
      session.beatMapJob?.abort();
      session.graph?.dispose();
      setStatus("stopped");
      store.set(winampTrackIdAtom, null);
      store.set(winampSignalAtom, null);
      store.set(winampBeatMapAtom, null);
    };
  }, [selectTrack, setStatus, store, updatePlaylist]);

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

  function resetSession() {
    const { track, startSeconds } = winampStartup;
    const session = sessionRef.current;
    if (session) {
      // Switching tracks normally saves the outgoing position.
      session.resumeTrackId = undefined;
    }
    saveWinampResume({ trackId: track.id, seconds: startSeconds });
    store.set(resetWinampPlaybackPreferencesAtom);
    store.set(resetWinampHistoryAtom);

    afterRestore((currentSession, playlist) => {
      if (!playlist.some(({ id }) => id === track.id)) {
        store.set(winampTracksAtom, [track, ...playlist]);
      }
      selectTrack(currentSession, track, startSeconds);
      currentSession.resumeTrackId = track.id;
      currentSession.resumePosition = startSeconds;
      currentSession.resumeWrittenAt = -Infinity;
    });
  }

  return {
    tracks,
    libraryTracks,
    recentTracks,
    track: activeTrack,
    analysisAvailable: !activeTrack?.youtube,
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
    signal,
    setYoutubeHost,
    error,
    playlistError,
    resetSession,
    play: () => {
      if (trackId) {
        playTrack(trackId);
      }
    },
    playTrack,
    async playLibraryTrack(id: string) {
      const session = sessionRef.current;
      if (!session) {
        return "interrupted";
      }
      await session.ready;
      return sessionRef.current === session ? playTrack(id) : "interrupted";
    },
    openAssetTrack,
    pause: () => {
      const session = sessionRef.current;
      if (session?.youtube) {
        pauseYoutube(session.youtube);
        rememberPosition(session, true);
        setPosition(session.youtube.position);
        setStatus("paused");
      } else {
        session?.media.pause();
      }
    },
    stop,
    previous: () => {
      const session = sessionRef.current;
      if (!session) {
        return;
      }
      if (
        session.youtube &&
        youtubeTime(session.youtube) > (activeTrack?.youtube?.startSeconds ?? 0) + 3
      ) {
        setPosition(seekYoutube(session.youtube, activeTrack?.youtube?.startSeconds ?? 0));
        rememberPosition(session, true);
        return;
      }
      if (!session.youtube && session.media.currentTime > 3) {
        session.media.currentTime = 0;
        rememberPosition(session, true);
        setPosition(0);
        return;
      }
      const index = tracks.findIndex(({ id }) => id === session.trackId);
      const previous = tracks[index - 1] ?? tracks[repeat ? tracks.length - 1 : 0];
      if (previous) {
        playTrack(previous.id);
      }
    },
    next,
    seek: (seconds: number) => {
      const session = sessionRef.current;
      if (session?.youtube) {
        setPosition(seekYoutube(session.youtube, seconds));
        rememberPosition(session, true);
      } else if (session && Number.isFinite(session.media.duration)) {
        setPosition(seekMedia(session.media, seconds));
        rememberPosition(session, true);
      }
    },
    addYoutubeTrack: (track: WinampTrack) =>
      afterRestore((session, playlist) => {
        const existing = playlist.find(({ id }) => id === track.id);
        if (existing) {
          updatePlaylist(
            session,
            playlist.map((item) =>
              item.id === track.id ? { ...existing, youtube: track.youtube } : item,
            ),
          );
          if (
            session.youtube?.trackId === track.id &&
            session.youtube.anchor === undefined &&
            track.youtube
          ) {
            setPosition(seekYoutube(session.youtube, track.youtube.startSeconds));
            rememberPosition(session, true);
          }
        } else {
          updatePlaylist(session, [...playlist, { ...track, addedAt: Date.now() }]);
        }
        if (!session.trackId) {
          selectTrack(session, track);
        }
      }),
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
        session.beatMaps.delete(id);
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
