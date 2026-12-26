import { useRef, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useSetAtom } from "jotai";
import { Button, Slider } from "react95-tailwind";
import PauseIcon from "pixelarticons/svg/pause.svg?react";
import PlayIcon from "pixelarticons/svg/play.svg?react";

import StopIcon from "@/assets/icons/stop.svg?react";
import { SVGIcon } from "@/components/SVGIcon";
import { WindowBody } from "@/components/windows/WindowBody";
import { useWindowContext } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { setVideoPlayingAtom } from "@/stores/videoPlayback.atom";
import { playButtonSoundFor } from "@/utils/interactionSounds";

import styles from "./VideoPlayer.module.scss";

function formatTime(secs: number): string {
  if (!secs || !isFinite(secs)) return "00:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function VideoPlayer({ src }: WindowContentProps["videoPlayer"]) {
  const { isMinimized } = useWindowContext();
  const { t } = useTranslation("content");
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const setVideoPlaying = useSetAtom(setVideoPlayingAtom);

  // Keeps the automatic screensaver away while the video plays, and restores it on pause or unmount.
  useEffect(() => {
    if (!playing) return;
    setVideoPlaying(true);
    return () => setVideoPlaying(false);
  }, [playing, setVideoPlaying]);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const updateProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    setProgress((video.currentTime / video.duration) * 100 || 0);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onLoadedMetadata = () => setDuration(video.duration);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };

    // A cached video can have its metadata before this effect runs.
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) onLoadedMetadata();
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("timeupdate", updateProgress);

    return () => {
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("timeupdate", updateProgress);
    };
  }, [updateProgress]);

  useEffect(() => {
    if (isMinimized) {
      videoRef.current?.pause();
    }
  }, [isMinimized]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
    } else {
      video.pause();
    }
  };

  const handleStop = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
    setPlaying(false);
    setProgress(0);
    setCurrentTime(0);
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    const newTime = (value / 100) * video.duration;
    video.currentTime = newTime;
    setProgress(value);
  };

  return (
    <WindowBody as="article" className={styles.wrapper}>
      <video ref={videoRef} className={styles.player} src={src} preload="auto" playsInline />
      <div className={styles.controls}>
        <Button
          size="sm"
          square
          aria-label={t(playing ? "winamp.pause" : "winamp.play")}
          onClick={(event) => {
            playButtonSoundFor(event.currentTarget);
            togglePlay();
          }}
        >
          <SVGIcon Icon={playing ? PauseIcon : PlayIcon} aria-hidden />
        </Button>
        <Button
          size="sm"
          square
          aria-label={t("winamp.stop")}
          onClick={(event) => {
            playButtonSoundFor(event.currentTarget);
            handleStop();
          }}
        >
          <SVGIcon Icon={StopIcon} aria-hidden />
        </Button>
        <div className={styles.sliderWrap}>
          <Slider min={0} max={100} step={1} value={progress} onChange={handleSeek} />
        </div>
        <span className={styles.time}>
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>
    </WindowBody>
  );
}
