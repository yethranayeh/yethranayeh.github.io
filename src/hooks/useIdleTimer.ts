import { useEffect, useRef } from "react";
import { useStore } from "jotai";

import {
  createIdleScheduler,
  isReadingResume,
  isResumeActivityMessage,
  listenForActivity,
} from "@/features/ScreenSaver/idle";
import { RESUME_ORIGIN } from "@/features/Clippy/resumeCopy";
import { automaticScreensaverInhibitedAtom } from "@/stores/screensaver.atom";
import { activeWindowIdAtom } from "@/stores/window.atom";

function resumeIframe(): HTMLIFrameElement | undefined {
  return [
    ...document.querySelectorAll<HTMLIFrameElement>('[data-desktop-window="resume"] iframe'),
  ].find((frame) => frame.src.startsWith(RESUME_ORIGIN));
}

export function useIdleTimer(enabled: boolean, onIdle: () => void) {
  const onIdleRef = useRef(onIdle);
  const store = useStore();

  useEffect(() => {
    onIdleRef.current = onIdle;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const scheduler = createIdleScheduler({
      start: () => onIdleRef.current(),
      isHidden: () => document.hidden,
      isReadingInhibited: () =>
        isReadingResume({
          iframeFocused: document.activeElement?.tagName === "IFRAME",
          activeWindowId: store.get(activeWindowIdAtom),
        }),
      isPlaybackInhibited: () => store.get(automaticScreensaverInhibitedAtom),
      schedule: (callback, delayMs) => setTimeout(callback, delayMs),
      cancel: (handle) => clearTimeout(handle),
    });

    const stopActivity = listenForActivity(window, scheduler.activity);
    const onVisibilityChange = () => scheduler.visibilityChanged();
    const onMessage = (event: MessageEvent) => {
      const iframe = resumeIframe();
      const accepted = isResumeActivityMessage({
        origin: event.origin,
        sourceMatches: !!iframe && event.source === iframe.contentWindow,
        data: event.data,
      });
      if (accepted) scheduler.activity();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("message", onMessage);

    return () => {
      scheduler.dispose();
      stopActivity();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("message", onMessage);
    };
  }, [enabled, store]);
}
