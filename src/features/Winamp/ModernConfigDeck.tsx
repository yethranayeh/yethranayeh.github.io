import { useTranslation } from "react-i18next";
import { DesktopDanceControls } from "@/features/DesktopDance/DesktopDanceControls";

import { EQ_FREQUENCIES } from "./audioGraph";
import { handleTabKey } from "./tabNavigation";
import type { useWinampPlayer } from "./useWinampPlayer";

export type ConfigTab = "eq" | "themes" | "desktop-effects";
const configTabs: ConfigTab[] = ["eq", "themes", "desktop-effects"];

const presets = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rock: [5, 4, 2, -1, -2, 1, 3, 5, 6, 6],
  club: [6, 5, 3, 1, 0, 1, 3, 4, 4, 3],
} as const;

const themes = [
  { hue: 0, key: "defaultCobalt", label: "Default Cobalt" },
  { hue: 265, key: "classicGreen", label: "Classic Nullsoft Green" },
  { hue: 165, key: "fireGold", label: "Winamp Fire Gold" },
  { hue: 45, key: "cyberViolet", label: "Cyber Violet" },
  { hue: 125, key: "crimsonRuby", label: "Crimson Ruby" },
];

export function ModernConfigDeck({
  player,
  open,
  hue,
  setHue,
  configTab,
  setConfigTab,
}: {
  player: ReturnType<typeof useWinampPlayer>;
  open: boolean;
  hue: number;
  setHue: (hue: number) => void;
  configTab: ConfigTab;
  setConfigTab: (tab: ConfigTab) => void;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });

  const points = player.bands.map(
    (gain, index) => [8 + (index / 9) * 144, 34 - (gain / 12) * 26] as const,
  );
  const first = points[0] ?? [8, 34];
  const last = points.at(-1) ?? [152, 34];
  const curve = points.slice(1).reduce((path, point, index) => {
    const previous = points[index] ?? first;
    const middle = (previous[0] + point[0]) / 2;
    return `${path} C ${middle} ${previous[1]}, ${middle} ${point[1]}, ${point[0]} ${point[1]}`;
  }, `M ${first[0]} ${first[1]}`);

  function choosePreset(name: keyof typeof presets) {
    player.setEqEnabled(true);
    player.setBands(presets[name]);
  }

  return (
    <div className="wa-config-deck" hidden={!open}>
      <div className="wa-tabs-header">
        <div
          className="wa-tab-list"
          role="tablist"
          aria-label={t("configuration", { defaultValue: "Configuration" })}
        >
          <button
            type="button"
            className="wa-tab-btn"
            role="tab"
            aria-selected={configTab === "eq"}
            data-config-tab="eq"
            onClick={() => setConfigTab("eq")}
            onKeyDown={(event) => handleTabKey(event, configTabs, configTab, setConfigTab)}
          >
            {t("equalizer", { defaultValue: "Equalizer" })}
          </button>
          <button
            type="button"
            className="wa-tab-btn"
            role="tab"
            aria-selected={configTab === "themes"}
            data-config-tab="themes"
            onClick={() => setConfigTab("themes")}
            onKeyDown={(event) => handleTabKey(event, configTabs, configTab, setConfigTab)}
          >
            {t("themes", { defaultValue: "Color Themes" })}
          </button>
          <button
            type="button"
            className="wa-tab-btn"
            role="tab"
            aria-selected={configTab === "desktop-effects"}
            data-config-tab="desktop-effects"
            onClick={() => setConfigTab("desktop-effects")}
            onKeyDown={(event) => handleTabKey(event, configTabs, configTab, setConfigTab)}
          >
            {t("desktopEffects")}
          </button>
        </div>
        {configTab === "eq" && (
          <div className="wa-config-presets">
            {Object.keys(presets).map((preset) => (
              <button
                key={preset}
                type="button"
                className="wa-mini-pill"
                data-eq-preset={preset}
                onClick={() => choosePreset(preset as keyof typeof presets)}
              >
                {t(preset, { defaultValue: preset[0]?.toUpperCase() + preset.slice(1) })}
              </button>
            ))}
          </div>
        )}
      </div>
      {configTab === "eq" ? (
        <div className="wa-eq-layout" data-config-tab-panel="eq">
          <div className="wa-eq-left">
            <div className="wa-eq-toggles">
              <button
                type="button"
                className="wa-mini-pill"
                data-eq-power
                aria-pressed={player.eqEnabled}
                onClick={() => player.setEqEnabled(!player.eqEnabled)}
              >
                <span className="wa-mini-led" />
                {t("on", { defaultValue: "ON" })}
              </button>
              <label className="wa-eq-balance">
                <span>{t("balance", { defaultValue: "Balance" })}</span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={player.balance}
                  aria-label={t("balance", { defaultValue: "Balance" })}
                  onChange={(event) => player.setBalance(Number(event.currentTarget.value))}
                />
              </label>
            </div>
            <div
              className="wa-eq-spline-box"
              aria-label={t("equalizerCurve", { defaultValue: "Equalizer response curve" })}
            >
              <svg
                viewBox="0 0 160 68"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <line
                  x1="0"
                  y1="34"
                  x2="160"
                  y2="34"
                  stroke="rgba(165,198,255,0.3)"
                  strokeDasharray="3 3"
                />
                <path
                  d={`${curve} L ${last[0]} 68 L ${first[0]} 68 Z`}
                  fill="rgba(110,164,255,0.24)"
                />
                <path d={curve} fill="none" stroke="#b8d4ff" strokeWidth="2.4" />
              </svg>
            </div>
          </div>
          <div className="wa-eq-faders">
            <div className="wa-eq-band wa-eq-band--preamp">
              <input
                className="eq-band-slider"
                type="range"
                style={{ writingMode: "vertical-lr", direction: "rtl" }}
                min={-12}
                max={12}
                step={1}
                value={player.preamp}
                aria-label={t("eqPreamp", { defaultValue: "EQ Preamp" })}
                onChange={(event) => player.setPreamp(Number(event.currentTarget.value))}
              />
              <span className="eq-freq-label">PRE</span>
            </div>
            {EQ_FREQUENCIES.map((frequency, index) => (
              <div className="wa-eq-band" key={frequency}>
                <input
                  className="eq-band-slider"
                  data-eq-index={index}
                  type="range"
                  style={{ writingMode: "vertical-lr", direction: "rtl" }}
                  min={-12}
                  max={12}
                  step={1}
                  value={player.bands[index] ?? 0}
                  aria-label={`${frequency >= 1000 ? `${frequency / 1000}kHz` : `${frequency}Hz`} EQ Band`}
                  onChange={(event) => {
                    player.setBand(index, Number(event.currentTarget.value));
                    if (!player.eqEnabled) {
                      player.setEqEnabled(true);
                    }
                  }}
                />
                <span className="eq-freq-label">
                  {frequency >= 1000 ? `${frequency / 1000}K` : frequency}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : configTab === "themes" ? (
        <div className="wa-theme-swatches" data-config-tab-panel="themes">
          {themes.map(({ hue: themeHue, key, label }) => (
            <button
              key={themeHue}
              type="button"
              className="wa-mini-pill"
              data-hue={`${themeHue}deg`}
              aria-pressed={hue === themeHue}
              onClick={() => setHue(themeHue)}
            >
              {t(key, { defaultValue: label })}
            </button>
          ))}
        </div>
      ) : (
        <DesktopDanceControls />
      )}
    </div>
  );
}
