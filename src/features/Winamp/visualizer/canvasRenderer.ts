import type { GpuMode, VisualizerMode } from "./modes";
import type { VisualizerRenderer } from "./renderer";

type CanvasMode = Exclude<VisualizerMode, GpuMode | "gravity">;

const stars = Array.from({ length: 170 }, (_, index) => {
  const fraction = (value: number) => value - Math.floor(value);
  return {
    x: fraction(Math.sin(index * 127.1) * 43758.5453) * 2 - 1,
    y: fraction(Math.sin(index * 311.7) * 43758.5453) * 2 - 1,
    z: fraction(index * 0.618034),
    warm: index % 7 === 0,
  };
});

const meterTicks = [-48, -36, -24, -18, -12, -6, 0];

export function createCanvasRenderer(
  canvas: HTMLCanvasElement,
  mode: CanvasMode,
): VisualizerRenderer | null {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) {
    return null;
  }
  const ctx = context;
  let width = 0;
  let height = 0;
  let pad = 0;
  let unit = 1;
  let background: CanvasGradient;
  let cobalt: CanvasGradient;
  let meter: CanvasGradient;
  let hold = 0;
  let holdTime = 0;
  let scopeRange = 0.25;

  function grid() {
    ctx.strokeStyle = "#193254";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let index = 0; index <= 8; index += 1) {
      const x = pad + ((width - 2 * pad) * index) / 8;
      ctx.moveTo(x, pad);
      ctx.lineTo(x, height - pad);
    }
    for (let index = 0; index <= 4; index += 1) {
      const y = pad + ((height - 2 * pad) * index) / 4;
      ctx.moveTo(pad, y);
      ctx.lineTo(width - pad, y);
    }
    ctx.stroke();
  }

  function spectrum(bars: readonly number[] | undefined) {
    grid();
    const count = bars?.length ?? 18;
    const step = (width - 2 * pad) / count;
    const bottom = height - pad;
    const barWidth = step * 0.76;
    ctx.fillStyle = cobalt;
    for (let index = 0; index < count; index += 1) {
      const bar = Math.max(unit, ((bars?.[index] ?? 0) / 6) * (height - 2 * pad));
      const x = pad + step * index + (step - barWidth) / 2;
      ctx.fillRect(x, bottom - bar, barWidth, bar);
    }
  }

  function oscilloscope(elapsed: number, waveform: Uint8Array | undefined) {
    grid();
    let peak = 0;
    if (waveform) {
      for (const sample of waveform) {
        peak = Math.max(peak, Math.abs(sample - 128) / 128);
      }
    }
    const target = Math.max(0.1, peak * 1.18);
    const rate = target > scopeRange ? 28 : 2.4;
    scopeRange += (target - scopeRange) * (1 - Math.exp(-elapsed * rate));

    const samples = 240;
    ctx.beginPath();
    for (let index = 0; index < samples; index += 1) {
      const sample = waveform?.[Math.floor((index * waveform.length) / samples)] ?? 128;
      const amplitude = Math.max(-1, Math.min(1, (sample - 128) / (128 * scopeRange)));
      const y = height / 2 - amplitude * (height / 2 - pad);
      const x = pad + (index / (samples - 1)) * (width - 2 * pad);
      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3eaece55";
    ctx.lineWidth = unit * 4;
    ctx.stroke();
    ctx.strokeStyle = "#b3ffea";
    ctx.lineWidth = unit * 1.4;
    ctx.stroke();
  }

  function drawMeter(elapsed: number, waveform: Uint8Array | undefined) {
    let peak = 0;
    let energy = 0;
    if (waveform) {
      for (const byte of waveform) {
        const value = (byte - 128) / 128;
        peak = Math.max(peak, Math.abs(value));
        energy += value * value;
      }
    }
    const level = (value: number) => Math.max(0, 1 + (20 * Math.log10(value)) / 48);
    const instant = level(peak);
    const rms = level(Math.sqrt(energy / (waveform?.length ?? 1)));
    if (instant > hold) {
      hold = instant;
      holdTime = 0.25;
    } else if (holdTime > 0) {
      holdTime -= elapsed;
    } else {
      hold = Math.max(instant, hold - elapsed * 0.48);
    }
    if (!waveform) {
      hold = 0;
    }

    const span = width - 2 * pad;
    const top = height * 0.38;
    const band = height * 0.22;
    ctx.fillStyle = "#172642";
    ctx.fillRect(pad, top, span, band);
    ctx.fillStyle = meter;
    ctx.fillRect(pad, top, span * rms, band);
    if (hold > 0) {
      ctx.fillStyle = "#e6f4ff";
      ctx.fillRect(pad + span * hold - unit, top, 2 * unit, band);
    }
    ctx.font = `${Math.max(9, 10 * unit)}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    for (const tick of meterTicks) {
      const x = pad + span * (1 + tick / 48);
      const bottom = top + band;
      ctx.fillStyle = "#516788";
      ctx.fillRect(x, bottom + 3 * unit, 1, 4 * unit);
      ctx.fillStyle = "#9eb1cd";
      ctx.fillText(String(tick), x, bottom + 19 * unit);
    }
  }

  function starfield(seconds: number) {
    const radius = Math.min(width, height) * 0.74;
    const centerX = width * 0.51;
    const centerY = height * 0.48;
    ctx.lineCap = "round";
    for (const { x, y, z, warm } of stars) {
      const depth = 0.16 + ((z + 1 - ((seconds * 0.11) % 1)) % 1) * 1.7;
      const near = 1 / depth;
      const tail = 1 / (depth + 0.035);
      const sx = centerX + x * radius * near;
      const sy = centerY + y * radius * near;
      if (sx < -10 || sx > width + 10 || sy < -10 || sy > height + 10) {
        continue;
      }
      ctx.globalAlpha = Math.min(0.94, 0.13 + near * 0.24);
      ctx.strokeStyle = warm ? "#ffd99e" : "#bfddff";
      ctx.lineWidth = Math.max(0.7, Math.min(2.7 * unit, near * 0.95 * unit));
      ctx.beginPath();
      ctx.moveTo(centerX + x * radius * tail, centerY + y * radius * tail);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize() {
      width = canvas.width;
      height = canvas.height;
      unit = Math.max(0.65, Math.min(width / 400, height / 130, 2));
      pad = Math.min(width * 0.09, height * 0.12, unit * 22);
      if (mode === "starfield") {
        background = ctx.createRadialGradient(
          width * 0.51,
          height * 0.48,
          0,
          width * 0.5,
          height * 0.5,
          width * 0.53,
        );
        background.addColorStop(0, "#172b52");
        background.addColorStop(0.4, "#0c1832");
        background.addColorStop(1, "#040914");
      } else {
        background = ctx.createLinearGradient(0, 0, 0, height);
        background.addColorStop(0, "#101d37");
        background.addColorStop(1, "#070d1d");
      }
      cobalt = ctx.createLinearGradient(0, pad, 0, height - pad);
      cobalt.addColorStop(0, "#e3f2ff");
      cobalt.addColorStop(0.42, "#76c2fa");
      cobalt.addColorStop(1, "#325dc3");
      meter = ctx.createLinearGradient(pad, 0, width - pad, 0);
      meter.addColorStop(0.0, "#277aa1");
      meter.addColorStop(0.7, "#7de4cd");
      meter.addColorStop(0.9, "#f5d686");
      meter.addColorStop(1, "#ed7e69");
    },
    draw(seconds, elapsed, frame) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
      switch (mode) {
        case "spectrum":
          spectrum(frame?.bars);
          break;
        case "oscilloscope":
          oscilloscope(elapsed, frame?.waveform);
          break;
        case "peakMeter":
          drawMeter(elapsed, frame?.waveform);
          break;
        case "starfield":
          starfield(seconds);
          break;
      }
    },
  };
}
