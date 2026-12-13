import { useTranslation } from "react-i18next";

import { isHtmlInCanvasBlocked } from "@/vendor/canvasui/html-in-canvas";

import type { DanceMode } from "./cellMap";
import { useDesktopDanceSettings } from "./settings";

const modes: { value: DanceMode; key: string }[] = [
  { value: "off", key: "desktopEffectsOff" },
  { value: "subtle", key: "desktopEffectsSubtle" },
  { value: "full", key: "desktopEffectsFull" },
  { value: "windows", key: "desktopEffectsWindows" },
];

const responses = [
  ["lift", "desktopEffectsLift"],
  ["wave", "desktopEffectsWave"],
  ["color", "desktopEffectsColor"],
  ["depth", "desktopEffectsDepth"],
] as const;

export function DesktopDanceControls() {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const { mode, intensity, mix, setMode, setIntensity, setMix } = useDesktopDanceSettings();
  const nativeCapture =
    !isHtmlInCanvasBlocked() &&
    "drawElementImage" in CanvasRenderingContext2D.prototype &&
    "requestPaint" in HTMLCanvasElement.prototype;
  return (
    <div
      className="wa-desktop-effects"
      data-desktop-effects-controls
      aria-label={t("desktopEffects")}
      role="group"
    >
      <strong className="wa-desktop-effects-title">{t("desktopEffects")}</strong>
      <div
        className="wa-desktop-effects-modes"
        role="radiogroup"
        aria-label={t("desktopEffectsMode")}
      >
        {modes.map(({ value, key }) => (
          <label key={value}>
            <input
              type="radio"
              name="desktop-effects-mode"
              value={value}
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            {t(key)}
          </label>
        ))}
      </div>
      <label className="wa-desktop-effects-intensity">
        <span>
          {t("desktopEffectsIntensity")}: {intensity}%
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={intensity}
          aria-label={t("desktopEffectsIntensity")}
          aria-valuetext={`${intensity}%`}
          onChange={(event) => setIntensity(Number(event.currentTarget.value))}
        />
      </label>
      <details className="wa-desktop-effects-mix">
        <summary>{t("desktopEffectsMix")}</summary>
        <div className="wa-desktop-effects-responses">
          {responses.map(([response, label]) => {
            const requiresCapture = response === "color" && !nativeCapture;
            const requiresIcons = response === "depth" && mode === "windows";
            return (
              <label
                key={response}
                title={
                  requiresCapture
                    ? t("desktopEffectsColorCapture")
                    : requiresIcons
                      ? t("desktopEffectsDepthIcons")
                      : undefined
                }
              >
                <span>{t(label)}</span>
                <span>{mix[response]}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mix[response]}
                  data-dance-response={response}
                  aria-label={t(label)}
                  aria-valuetext={`${mix[response]}%`}
                  disabled={requiresCapture || requiresIcons}
                  onChange={(event) => setMix(response, Number(event.currentTarget.value))}
                />
              </label>
            );
          })}
        </div>
      </details>
    </div>
  );
}
