import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { WinampSignal, WinampSignalFrame } from "./winampSignal";

const idleBars = [1, 2, 3, 2, 4, 3, 5, 4, 3, 2, 3, 2, 1, 2, 1, 1, 1, 0.5];

// AVS artwork adapted from rauchg/winamp-ui-sdk src/main.ts at eba07e2 (MIT).
export function ModernVisualizer({
  signal,
  visible,
}: {
  signal: WinampSignal | null;
  visible: boolean;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !visible) {
      return;
    }
    const { width, height } = canvas;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animation = 0;

    const draw = (now: number, frame?: WinampSignalFrame) => {
      context.fillStyle = "rgba(10, 22, 54, 0.32)";
      context.fillRect(0, 0, width, height);
      const time = now * 0.002;
      const bars = frame?.bars ?? idleBars;
      const barWidth = (width - 48) / 36;
      for (let index = 0; index < 36; index++) {
        const idlePulse = frame ? 0 : (Math.sin(time * 2 + index * 0.45) * 0.5 + 0.6) * 2.2;
        const level = Math.min(6, bars[Math.floor(index / 2)] + idlePulse);
        const barHeight = (level / 6) * height * 0.68;
        const x = 24 + index * barWidth;
        const gradient = context.createLinearGradient(0, height - 16 - barHeight, 0, height - 16);
        gradient.addColorStop(0, "#eef6ff");
        gradient.addColorStop(0.45, "#74a8ff");
        gradient.addColorStop(1, "#2652b8");
        context.fillStyle = gradient;
        context.fillRect(x + 2, height - 16 - barHeight, barWidth - 4, barHeight);
      }

      context.strokeStyle = "#e6f2ff";
      context.lineWidth = 2.4;
      context.beginPath();
      const samples = 96;
      for (let index = 0; index < samples; index++) {
        const x = 24 + (index / (samples - 1)) * (width - 48);
        const wave = frame?.waveform;
        const offset = wave
          ? ((wave[Math.floor((index / samples) * wave.length)] - 128) / 128) * 58
          : Math.sin(time * 3 + index * 0.22) * 18 * Math.cos(time + index * 0.07);
        const y = height * 0.38 + offset;
        if (index === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }
      context.stroke();

      if (!signal && !reducedMotion) {
        animation = requestAnimationFrame(draw);
      }
    };
    draw(performance.now());
    if (signal) {
      return signal.subscribe((frame) => draw(frame.now, frame));
    }
    return () => cancelAnimationFrame(animation);
  }, [signal, visible]);

  return (
    <canvas
      ref={canvasRef}
      className="wa-vis-canvas"
      width={880}
      height={240}
      aria-label={t("audioVisualizer")}
    />
  );
}
