import type { AnalyzerMode, LcdRenderState } from "./skin/lcd-renderer";

import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { playButtonSound } from "@/utils/interactionSounds";

import { WinampLcdRenderer } from "./skin/lcd-renderer";
import type { WinampSignal } from "./winampSignal";

export function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function PlayerDisplay({
  title,
  state,
  widthDelta,
  mobile,
  visible,
  signal,
  onToggleTime,
  onCycleAnalyzer,
  analysisAvailable = true,
}: {
  title: string;
  state: Omit<LcdRenderState, "liveBars18" | "waveform" | "liveScrolling">;
  widthDelta: number;
  mobile: boolean;
  visible: boolean;
  signal: WinampSignal | null;
  onToggleTime: () => void;
  onCycleAnalyzer: () => void;
  analysisAvailable?: boolean;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const canvasHost = useRef<HTMLDivElement>(null);
  const renderer = useRef<WinampLcdRenderer | null>(null);
  const lastState = useRef(state);
  const running = state.status === "playing" && visible;
  const timeLabel = state.timeRemainingMode ? "remainingTime" : "elapsedTime";
  const seconds = state.timeRemainingMode
    ? state.track.duration - state.currentTime
    : state.currentTime;

  useLayoutEffect(() => {
    if (!canvasHost.current) {
      return;
    }
    const lcd = new WinampLcdRenderer(canvasHost.current, {
      onToggleTimeMode: () => {
        playButtonSound();
        onToggleTime();
      },
      onCycleAnalyzer: () => {
        if (analysisAvailable) {
          playButtonSound();
          onCycleAnalyzer();
        }
      },
    });
    renderer.current = lcd;
    return () => {
      lcd.dispose();
      renderer.current = null;
    };
  }, [analysisAvailable, onCycleAnalyzer, onToggleTime]);

  useLayoutEffect(() => {
    renderer.current?.setLayout(widthDelta, mobile);
  }, [widthDelta, mobile]);

  useLayoutEffect(() => {
    lastState.current = state;
    if ((!running || !signal) && visible) {
      renderer.current?.render({
        ...state,
        liveBars18: null,
        waveform: null,
        liveScrolling: false,
      });
    }
  }, [running, signal, state, visible]);

  useLayoutEffect(() => {
    const lcd = renderer.current;
    if (!lcd || !running || !signal) {
      return;
    }

    let previous = performance.now();
    return signal.subscribe(({ now, bars, waveform }) => {
      const drawState = { ...lastState.current, liveBars18: bars, waveform, liveScrolling: true };
      lcd.stepAnimation(Math.min(0.1, (now - previous) / 1000), drawState);
      lcd.render(drawState);
      previous = now;
    });
  }, [running, signal]);

  return (
    <div className="winamp-lcd">
      <div ref={canvasHost} role="img" aria-label={`${title} · ${t(state.status)}`} />
      <button type="button" className="winamp-lcd-key winamp-lcd-time-key" onClick={onToggleTime}>
        {t(timeLabel)} · {formatTime(seconds)}
      </button>
      <button
        type="button"
        className="winamp-lcd-key winamp-lcd-analyzer-key"
        disabled={!analysisAvailable}
        onClick={onCycleAnalyzer}
      >
        {t(state.analyzerMode)}
      </button>
    </div>
  );
}

export const analyzerModes: AnalyzerMode[] = ["spectrum", "oscilloscope", "off"];
