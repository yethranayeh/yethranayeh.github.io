import { useAtomValue } from "jotai";
import { lazy, Suspense, useSyncExternalStore, type RefObject } from "react";
import { createPortal } from "react-dom";

import { malwareAtom } from "@/features/Malware/state";
import { winampSignalAtom } from "@/stores/winamp.atom";
import { windowsAtom } from "@/stores/window.atom";

import { useDesktopDanceSettings } from "./settings";

const DanceStage = lazy(() => import("./DanceStage"));
const DepthStage = lazy(() => import("./DepthStage"));

function subscribeVisibility(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

function isPageVisible() {
  return !document.hidden;
}

export function DesktopDance({
  desktopRef,
  depthRoot,
  screensaverActive,
}: {
  desktopRef: RefObject<HTMLElement>;
  depthRoot: HTMLElement | null;
  screensaverActive: boolean;
}) {
  const { mode, intensity, mix } = useDesktopDanceSettings();
  const signal = useAtomValue(winampSignalAtom);
  const visible = useSyncExternalStore(subscribeVisibility, isPageVisible);
  const { phase } = useAtomValue(malwareAtom);
  const windows = useAtomValue(windowsAtom);
  const player = windows.find(({ id }) => id === "winamp");

  if (
    !signal ||
    !visible ||
    !player ||
    player.minimized ||
    mode === "off" ||
    intensity === 0 ||
    (mix.lift === 0 && mix.wave === 0 && (mode === "depth" || mix.color === 0)) ||
    screensaverActive ||
    phase !== "idle"
  ) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      {mode === "depth" ? (
        depthRoot &&
        createPortal(
          <DepthStage desktopRef={desktopRef} intensity={intensity} mix={mix} signal={signal} />,
          depthRoot,
        )
      ) : (
        <DanceStage
          desktopRef={desktopRef}
          mode={mode}
          intensity={intensity}
          mix={mix}
          signal={signal}
        />
      )}
    </Suspense>
  );
}
