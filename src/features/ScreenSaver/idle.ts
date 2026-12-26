// Automatic screensaver timing. No DOM and no timers of its own: the caller supplies the clocks and
// the current state, so the whole schedule can be driven from tests.
import { RESUME_ORIGIN } from "@/features/Clippy/resumeCopy";

export const SCREENSAVER_IDLE_WAIT_MS = 60_000;
export const SCREENSAVER_HIDDEN_WAIT_MS = 10_000;

export const RESUME_WINDOW_ID = "resume";

export const IDLE_ACTIVITY_EVENTS = [
  "mousemove",
  "keydown",
  "mousedown",
  "touchstart",
  "scroll",
  "wheel",
  "touchmove",
  "pointermove",
] as const satisfies ReadonlyArray<keyof WindowEventMap>;

export interface ActivityTarget {
  addEventListener(
    type: string,
    listener: () => void,
    options: { capture: boolean; passive?: boolean },
  ): void;
  removeEventListener(type: string, listener: () => void, options: { capture: boolean }): void;
}

// Capture phase, so scrolls inside inner elements and windows count too.
export function listenForActivity(target: ActivityTarget, onActivity: () => void): () => void {
  for (const event of IDLE_ACTIVITY_EVENTS) {
    target.addEventListener(event, onActivity, { capture: true, passive: true });
  }
  return () => {
    for (const event of IDLE_ACTIVITY_EVENTS) {
      target.removeEventListener(event, onActivity, { capture: true });
    }
  };
}

// A message from the resume iframe that means the visitor scrolled or copied: resume-scroll or
// resume-copy with a string passage. Origin and source window must match.
export function isResumeActivityMessage(input: {
  origin: string;
  sourceMatches: boolean;
  data: unknown;
}): boolean {
  if (input.origin !== RESUME_ORIGIN) return false;
  if (input.sourceMatches !== true) return false;
  const data = input.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const message = data as { type?: unknown; part?: unknown };
  if (message.type === "resume-scroll") return true;
  return message.type === "resume-copy" && typeof message.part === "string";
}

export function isReadingResume(input: {
  iframeFocused: boolean;
  activeWindowId: string | null;
}): boolean {
  return input.iframeFocused || input.activeWindowId === RESUME_WINDOW_ID;
}

export interface IdleSchedulerDeps {
  start: () => void;
  isHidden: () => boolean;
  isReadingInhibited: () => boolean;
  isPlaybackInhibited: () => boolean;
  schedule: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  cancel: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface IdleScheduler {
  activity: () => void;
  visibilityChanged: () => void;
  dispose: () => void;
}

export function createIdleScheduler(deps: IdleSchedulerDeps): IdleScheduler {
  let handle: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    if (handle !== undefined) {
      deps.cancel(handle);
      handle = undefined;
    }
  };

  const fire = () => {
    handle = undefined;
    const hidden = deps.isHidden();
    if (deps.isPlaybackInhibited() || (!hidden && deps.isReadingInhibited())) {
      arm();
      return;
    }
    deps.start();
  };

  const arm = () => {
    cancel();
    const delay = deps.isHidden() ? SCREENSAVER_HIDDEN_WAIT_MS : SCREENSAVER_IDLE_WAIT_MS;
    handle = deps.schedule(fire, delay);
  };

  arm();

  return {
    activity: arm,
    visibilityChanged: arm,
    dispose: cancel,
  };
}
