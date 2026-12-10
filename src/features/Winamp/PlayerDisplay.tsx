import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import styles from "./PlayerDisplay.module.scss";

// Segment order follows the standard seven-segment display, clockwise from the top.
const DIGITS: Readonly<Record<string, string>> = {
  "0": "1111110",
  "1": "0110000",
  "2": "1101101",
  "3": "1111001",
  "4": "0110011",
  "5": "1011011",
  "6": "1011111",
  "7": "1110000",
  "8": "1111111",
  "9": "1111011",
};

export function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function DigitalTime({ time }: { time: string }) {
  return (
    <span className={styles.digitalTime} aria-hidden="true">
      {Array.from(time, (digit, index) => {
        if (digit === ":" || digit === "−") {
          return <span key={index} className={digit === ":" ? styles.colon : styles.minus} />;
        }

        return (
          <span key={index} className={styles.digit}>
            {Array.from(DIGITS[digit] ?? "", (segment, segmentIndex) => (
              <span key={segmentIndex} data-lit={segment === "1"} />
            ))}
          </span>
        );
      })}
    </span>
  );
}

function Spectrum({ analyser, running }: { analyser: AnalyserNode | null; running: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !analyser || !running) {
      return;
    }

    const frequencies = new Uint8Array(analyser.frequencyBinCount);
    const peaks = new Float32Array(18);
    const ceilingBin = Math.min(
      frequencies.length,
      Math.ceil((14000 * analyser.fftSize) / analyser.context.sampleRate),
    );
    context.fillStyle = getComputedStyle(element).color;
    let frame = 0;
    const draw = () => {
      analyser.getByteFrequencyData(frequencies);
      context.clearRect(0, 0, element.width, element.height);
      for (let column = 0; column < peaks.length; column++) {
        const first = Math.max(1, Math.floor(ceilingBin ** (column / peaks.length)));
        const last = Math.max(first + 1, Math.floor(ceilingBin ** ((column + 1) / peaks.length)));
        let magnitude = 0;
        for (let bin = first; bin < last; bin++) {
          magnitude = Math.max(magnitude, frequencies[bin] ?? 0);
        }

        peaks[column] = Math.max(magnitude, peaks[column] * 0.88);
        const height = Math.round((peaks[column] / 255) * 10);
        for (let segment = 0; segment < height; segment++) {
          context.fillRect(column * 6 + 1, 39 - segment * 4, 4, 2);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, element.width, element.height);
    };
  }, [analyser, running]);

  return (
    <canvas className={styles.spectrum} ref={canvas} width={108} height={42} aria-hidden="true" />
  );
}

function Marquee({ title, running }: { title: string; running: boolean }) {
  const viewport = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const container = viewport.current;
    const label = text.current;
    if (!container || !label) {
      return;
    }

    const measure = () => setOverflows(label.offsetWidth > container.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(label);
    measure();
    return () => observer.disconnect();
  }, [title]);

  return (
    <div className={styles.marquee} ref={viewport} title={title}>
      <div className={styles.marqueeTrack} data-scroll={overflows && running}>
        <span ref={text}>{title}</span>
        {overflows && running && <span aria-hidden="true">{title}</span>}
      </div>
    </div>
  );
}

export function PlayerDisplay({
  title,
  position,
  duration,
  status,
  kbps,
  khz,
  stereo,
  eqEnabled,
  analyser,
  visible,
}: {
  title: string;
  position: number;
  duration: number;
  status: "playing" | "paused" | "stopped";
  kbps?: number;
  khz?: number;
  stereo?: boolean;
  eqEnabled: boolean;
  analyser: AnalyserNode | null;
  visible: boolean;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const [remaining, setRemaining] = useState(false);
  const time = remaining
    ? `−${formatTime(Math.max(0, duration - position))}`
    : formatTime(position);
  const timeLabel = t(remaining ? "remainingTime" : "elapsedTime");
  const glyph = { playing: "▶", paused: "Ⅱ", stopped: "■" }[status];

  return (
    <div className={styles.lcd}>
      <div className={styles.readout}>
        <div className={styles.clock}>
          <span className={styles.status} data-status={status} role="img" aria-label={t(status)}>
            {glyph}
          </span>
          <button
            type="button"
            className={styles.clockButton}
            aria-label={`${timeLabel} · ${time}`}
            title={t(remaining ? "elapsedTime" : "remainingTime")}
            onClick={() => setRemaining(!remaining)}
          >
            <DigitalTime time={time} />
          </button>
        </div>
        <div className={styles.signal}>
          <div className={styles.rates}>
            <span>
              <b>{kbps ?? "—"}</b> kbps
            </span>
            <span>
              <b>{khz ?? "—"}</b> kHz
            </span>
          </div>
          <div className={styles.indicators}>
            {stereo !== undefined && <span>{t(stereo ? "stereo" : "mono")}</span>}
            <span data-lit={eqEnabled}>EQ</span>
          </div>
        </div>
        <Spectrum analyser={analyser} running={status === "playing" && visible} />
      </div>
      <Marquee title={title} running={status === "playing" && visible} />
    </div>
  );
}
