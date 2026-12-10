import type { ButtonHTMLAttributes, CSSProperties } from "react";

import { memo, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useWindowContext } from "@/components/windows/WindowContext";

import { ICONS, renderChassisSvg, updateChassisGeometry } from "./skin/skin-chassis";

const chassis = { __html: renderChassisSvg() };

function setLed(svg: SVGSVGElement, name: string, lit: boolean) {
  const led = svg.querySelector(`#led-${name}`);
  led?.setAttribute("data-lit", String(lit));
  led
    ?.querySelector(".led-core")
    ?.setAttribute("fill", lit ? "url(#ledLitGrad)" : "url(#ledOffGrad)");
}

export const ModernChassis = memo(function ModernChassis({
  widthDelta,
  heightDelta,
  mobile,
  repeat,
  shuffle,
}: {
  widthDelta: number;
  heightDelta: number;
  mobile: boolean;
  repeat: boolean;
  shuffle: boolean;
}) {
  const art = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const svg = art.current?.querySelector("svg");
    if (svg) {
      updateChassisGeometry(svg, widthDelta, heightDelta, mobile);
    }
  }, [widthDelta, heightDelta, mobile]);

  useLayoutEffect(() => {
    const svg = art.current?.querySelector("svg");
    if (svg) {
      setLed(svg, "repeat", repeat);
      setLed(svg, "shuffle", shuffle);
    }
  }, [repeat, shuffle]);

  return (
    <>
      <div className="winamp-shadow-plate" aria-hidden="true" />
      <div ref={art} aria-hidden="true" dangerouslySetInnerHTML={chassis} />
    </>
  );
});

export type WinampIconName = keyof typeof ICONS;

export function ModernButton({
  icon,
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: WinampIconName; label: string }) {
  // ICONS is exclusively the upstream source's static SVG strings.
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      {...(icon ? { dangerouslySetInnerHTML: { __html: ICONS[icon] } } : { children })}
    />
  );
}

export function ModernTitlebar({ shaded, onShade }: { shaded: boolean; onShade: () => void }) {
  const { t } = useTranslation("content");
  const { minimize, close } = useWindowContext();
  return (
    <header className="winamp-titlebar" data-window-drag-handle onDoubleClick={onShade}>
      <ModernButton
        className="winamp-win-btn winamp-win-btn--min"
        icon="winMin"
        label={t("windowControls.minimize")}
        onClick={minimize}
        onDoubleClick={(event) => event.stopPropagation()}
      />
      <ModernButton
        className="winamp-win-btn winamp-win-btn--shade"
        icon="winShade"
        label={t("winamp.windowshade")}
        aria-pressed={shaded}
        onClick={onShade}
        onDoubleClick={(event) => event.stopPropagation()}
      />
      <ModernButton
        className="winamp-win-btn winamp-win-btn--close"
        icon="winClose"
        label={t("windowControls.close")}
        onClick={close}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    </header>
  );
}

export function ModernRange({
  kind,
  label,
  max,
  step = 1,
  value,
  valueText,
  onChange,
}: {
  kind: "seek" | "volume";
  label: string;
  max: number;
  step?: number;
  value: number;
  valueText?: string;
  onChange: (value: number) => void;
}) {
  const position = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <div
      className={`winamp-range winamp-${kind}-slider`}
      style={{ "--fill-ratio": position } as CSSProperties}
    >
      <div className="winamp-range-track" aria-hidden="true">
        <div className="winamp-range-indicator" />
      </div>
      <span className="winamp-range-thumb" aria-hidden="true" />
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueText}
        min={0}
        max={max}
        step={step}
        value={value}
        disabled={max <= 0}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </div>
  );
}
