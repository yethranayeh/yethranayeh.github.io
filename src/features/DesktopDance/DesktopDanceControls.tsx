import { useTranslation } from "react-i18next";

import type { DanceMode } from "./cellMap";
import { useDesktopDanceSettings } from "./settings";

const modes: { value: DanceMode; key: string }[] = [
  { value: "off", key: "desktopEffectsOff" },
  { value: "subtle", key: "desktopEffectsSubtle" },
  { value: "full", key: "desktopEffectsFull" },
  { value: "windows", key: "desktopEffectsWindows" },
];

export function DesktopDanceControls() {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const { mode, intensity, setMode, setIntensity } = useDesktopDanceSettings();
  return (
    <div className="wa-desktop-effects" data-config-tab-panel="desktop-effects" role="tabpanel">
      <fieldset className="wa-desktop-effects-modes">
        <legend>{t("desktopEffectsMode")}</legend>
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
      </fieldset>
      <label className="wa-desktop-effects-intensity">
        <span>
          {t("desktopEffectsIntensity")}: {intensity}%
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={intensity}
          onChange={(event) => setIntensity(Number(event.currentTarget.value))}
        />
      </label>
    </div>
  );
}
