import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage, RESET } from "jotai/utils";
import { useSyncExternalStore } from "react";

import type { DanceMode } from "./cellMap";
import type { DanceMix } from "./motion";

type Settings = { mode: DanceMode | "depth" | null; intensity: number; mix?: Partial<DanceMix> };
const defaults: Settings = { mode: null, intensity: 60 };
const defaultMix: DanceMix = { lift: 100, wave: 75, color: 45, depth: 0 };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function readMix({ mode, intensity, mix: saved }: Settings) {
  const mix = { ...defaultMix, ...saved };
  if (mode === "depth") {
    return {
      mode: "full" as const,
      intensity,
      mix: { lift: 0, wave: 0, color: 0, depth: Math.max(mix.lift, mix.wave) },
    };
  }
  return { mode, intensity, mix };
}

function subscribeMotion(listener: () => void) {
  reducedMotion.addEventListener("change", listener);
  return () => reducedMotion.removeEventListener("change", listener);
}

function prefersReducedMotion() {
  return reducedMotion.matches;
}

const storage = createJSONStorage<Settings>(() => ({
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Keep the setting for this visit. */
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* Keep the setting for this visit. */
    }
  },
}));

const settingsAtom = atomWithStorage("portfolio-desktop-dance", defaults, storage, {
  getOnInit: true,
});

export function useDesktopDanceSettings() {
  const [stored, setSettings] = useAtom(settingsAtom);
  const settings = readMix(stored);
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion);
  return {
    mode: settings.mode ?? (reduced ? "off" : "subtle"),
    intensity: settings.intensity,
    mix: settings.mix,
    setMode: (mode: DanceMode) => setSettings((current) => ({ ...readMix(current), mode })),
    setIntensity: (percent: number) =>
      setSettings((current) => ({ ...readMix(current), intensity: percent })),
    setMix: (response: keyof DanceMix, percent: number) =>
      setSettings((current) => {
        const settings = readMix(current);
        return { ...settings, mix: { ...settings.mix, [response]: percent } };
      }),
    reset: () => setSettings(RESET),
  };
}
