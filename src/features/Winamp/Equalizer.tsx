import type { CSSProperties } from "react";

import { useTranslation } from "react-i18next";

import { PlayerButton, PlayerSlider } from "./PlayerControls";
import { EQ_FREQUENCIES } from "./audioGraph";

import styles from "./PlayerPanels.module.scss";

const presets = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rock: [5, 3, -3, -4, -2, 2, 5, 6, 6, 6],
  club: [0, 0, 4, 6, 6, 6, 4, 0, 0, 0],
};

function Fader({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className={styles.fader}>
      <PlayerSlider
        label={label}
        min={-12}
        max={12}
        value={value}
        valueText={`${value} dB`}
        onChange={onChange}
        vertical
      />
      <span>{label}</span>
    </div>
  );
}

export function Equalizer({
  enabled,
  bands,
  preamp,
  balance,
  onEnabledChange,
  onBandChange,
  onBandsChange,
  onPreampChange,
  onBalanceChange,
}: {
  enabled: boolean;
  bands: readonly number[];
  preamp: number;
  balance: number;
  onEnabledChange: (value: boolean) => void;
  onBandChange: (index: number, gain: number) => void;
  onBandsChange: (values: readonly number[]) => void;
  onPreampChange: (value: number) => void;
  onBalanceChange: (value: number) => void;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const selectedPreset = Object.entries(presets).find(([, values]) =>
    values.every((value, index) => value === bands[index]),
  )?.[0];

  return (
    <section className={styles.equalizer} aria-label={t("equalizer")}>
      <div className={styles.panelHeading}>
        <h2>{t("equalizer")}</h2>
        <PlayerButton
          label={`${t("equalizer")} · ${t("on")}`}
          aria-pressed={enabled}
          onClick={() => onEnabledChange(!enabled)}
        >
          {t("on")}
        </PlayerButton>
        <label className={styles.balance}>
          <span>{t("balance")}</span>
          <PlayerSlider
            label={t("balance")}
            min={-100}
            max={100}
            value={balance}
            onChange={onBalanceChange}
          />
        </label>
      </div>
      <div className={styles.eqBody}>
        <div className={styles.eqSummary}>
          <div className={styles.response} data-enabled={enabled} aria-hidden="true">
            {bands.map((gain, index) => (
              <span
                key={index}
                style={{ "--band-y": `${50 - (gain / 24) * 75}%` } as CSSProperties}
              />
            ))}
          </div>
          <div className={styles.presets} role="group" aria-label={t("presets")}>
            {Object.entries(presets).map(([name, values]) => (
              <PlayerButton
                key={name}
                label={t(name)}
                aria-pressed={selectedPreset === name}
                onClick={() => {
                  onBandsChange(values);
                  onEnabledChange(true);
                }}
              >
                {t(name)}
              </PlayerButton>
            ))}
          </div>
        </div>
        <div className={styles.faders}>
          <div className={styles.preamp}>
            <Fader label={t("preamp")} value={preamp} onChange={onPreampChange} />
          </div>
          {EQ_FREQUENCIES.map((frequency, index) => (
            <Fader
              key={frequency}
              label={frequency < 1000 ? `${frequency}` : `${frequency / 1000}k`}
              value={bands[index]}
              onChange={(gain) => onBandChange(index, gain)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
