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

    const draw = (frame?: WinampSignalFrame) => {
      if (!frame) {
        context.clearRect(0, 0, width, height);
      }
      context.fillStyle = "rgba(10, 22, 54, 0.32)";
      context.fillRect(0, 0, width, height);
      const bars = frame?.bars ?? idleBars;
      const barWidth = (width - 48) / 36;
      for (let index = 0; index < 36; index++) {
        const level = Math.min(6, bars[Math.floor(index / 2)]);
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
      const wave = frame?.waveform;
      for (let index = 0; index < samples; index++) {
        const x = 24 + (index / (samples - 1)) * (width - 48);
        const offset = wave
          ? ((wave[Math.floor((index / samples) * wave.length)] - 128) / 128) * 58
          : 0;
        const y = height * 0.38 + offset;
        if (index === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }
      context.stroke();
    };
    draw();
    return signal?.subscribe(draw);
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
