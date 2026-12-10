import type { ButtonHTMLAttributes, CSSProperties } from "react";

import styles from "./PlayerControls.module.scss";

export type ControlGlyph =
  | "previous"
  | "play"
  | "pause"
  | "stop"
  | "next"
  | "eject"
  | "mute"
  | "config";

export function PlayerButton({
  label,
  glyph,
  variant = "pill",
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  glyph?: ControlGlyph;
  variant?: "round" | "pill";
}) {
  return (
    <button
      type="button"
      className={[styles.button, styles[variant], className].filter(Boolean).join(" ")}
      aria-label={label}
      title={label}
      {...props}
    >
      {glyph && <span className={styles.glyph} data-glyph={glyph} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function PlayerSlider({
  label,
  min = 0,
  max = 100,
  step = 1,
  value,
  valueText,
  onChange,
  disabled,
  vertical,
}: {
  label: string;
  min?: number;
  max?: number;
  step?: number;
  value: number;
  valueText?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  vertical?: boolean;
}) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      className={styles.slider}
      type="range"
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuetext={valueText}
      title={valueText ? `${label} · ${valueText}` : label}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      style={{ "--winamp-fill": `${fill}%` } as CSSProperties}
      onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
    />
  );
}
