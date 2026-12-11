import { useEffect } from "react";

import type { WinampTrack } from "@/stores/winamp.atom";
import type { PlaybackStatus } from "./useWinampPlayer";

const artwork = [{ src: "/icon/winamp.svg", sizes: "42x48", type: "image/svg+xml" }];

export function useWinampMediaSession({
  track,
  status,
  position,
  duration,
}: {
  track: WinampTrack | undefined;
  status: PlaybackStatus;
  position: number;
  duration: number;
}) {
  useEffect(() => {
    const mediaSession = navigator.mediaSession;
    if (!mediaSession) {
      return;
    }
    if (typeof MediaMetadata !== "undefined") {
      mediaSession.metadata = track
        ? new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album,
            artwork,
          })
        : null;
    }
  }, [track]);

  useEffect(() => {
    const mediaSession = navigator.mediaSession;
    if (mediaSession) {
      mediaSession.playbackState = status === "stopped" ? "none" : status;
    }
  }, [status]);

  useEffect(() => {
    const mediaSession = navigator.mediaSession;
    if (!mediaSession || typeof mediaSession.setPositionState !== "function") {
      return;
    }
    if (Number.isFinite(duration) && duration > 0 && Number.isFinite(position)) {
      mediaSession.setPositionState({
        duration,
        position: Math.min(Math.max(position, 0), duration),
      });
    } else {
      mediaSession.setPositionState();
    }
  }, [duration, position]);

  useEffect(
    () => () => {
      const mediaSession = navigator.mediaSession;
      if (!mediaSession) {
        return;
      }
      mediaSession.metadata = null;
      mediaSession.playbackState = "none";
      if (typeof mediaSession.setPositionState === "function") {
        mediaSession.setPositionState();
      }
    },
    [],
  );
}
