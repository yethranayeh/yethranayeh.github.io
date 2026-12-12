import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage, RESET } from "jotai/utils";
import { useSyncExternalStore } from "react";

import type { DanceMode } from "./cellMap";
import type { DanceMix } from "./motion";

type Settings = { mode: DanceMode | null; intensity: number; mix?: DanceMix };
const defaults: Settings = { mode: null, intensity: 60 };
const defaultMix: DanceMix = { lift: 100, wave: 75, color: 45 };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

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
  const [settings, setSettings] = useAtom(settingsAtom);
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion);
  return {
    mode: settings.mode ?? (reduced ? "off" : "subtle"),
    intensity: settings.intensity,
    mix: settings.mix ?? defaultMix,
    setMode: (mode: DanceMode) => setSettings((current) => ({ ...current, mode })),
    setIntensity: (percent: number) =>
      setSettings((current) => ({ ...current, intensity: percent })),
    setMix: (response: keyof DanceMix, percent: number) =>
      setSettings((current) => ({
        ...current,
        mix: { ...(current.mix ?? defaultMix), [response]: percent },
      })),
    reset: () => setSettings(RESET),
  };
}
