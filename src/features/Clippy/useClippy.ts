// Connects one Clippy brain to the desktop. The brain decides; this module answers its
// actions on the player and tells it what the page does.
import type { MutableRefObject, RefObject } from "react";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "jotai";
import i18next from "i18next";

import { windows as windowDefinitions } from "@/config/windows";
import type { WindowKey } from "@/config/windows";
import { malwareAtom } from "@/features/Malware/state";
import { poweredOffAtom } from "@/stores/power.atom";
import { isScreensaverActiveAtom } from "@/stores/screensaver.atom";
import {
  addWindowAtom,
  visibleWindowStackingOrderAtom,
  windowsAtom,
} from "@/stores/window.atom";
import type { AppWindow } from "@/stores/window.atom";

import type { Action, ClippyEvent, Facts, StorageLike } from "./brain";
import { createBrain } from "./brain";
import { CLIPPY_KEY, CLIPPY_SAVE_EVENT, notifyClippyMemoryChanged } from "./clippyMemory";
import { describeCopy } from "./copied";
import { clippyData, clippyNames } from "./data";
import { hoverSeconds, iconHoverReport } from "./hand";
import { lookAt } from "./idle";
import type { Rect } from "./idle";
import { LINES } from "./lines";
import { CLIPPY_TEXTS } from "./logText";
import type { Place } from "./place";
import type { ClippyPlayer } from "./player";
import { PRIORITY } from "./player";
import { createWords } from "./words";

type Lang = "en" | "de" | "tr";

function currentLanguage(): Lang {
  const raw = i18next.resolvedLanguage ?? i18next.language;
  return raw === "de" || raw === "tr" ? raw : "en";
}

// A localStorage that is missing, blocked, full or throws when touched just keeps no memory.
export function safeStorage(): StorageLike {
  const get = () => {
    try {
      return typeof window === "undefined" ? null : window.localStorage;
    } catch {
      return null;
    }
  };
  return {
    getItem(key) {
      try {
        return get()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        get()?.setItem(key, value);
      } catch {
        /* nothing stored */
      }
    },
    removeItem(key) {
      try {
        get()?.removeItem(key);
      } catch {
        /* nothing stored */
      }
    },
  };
}

export interface ClippyWindowInfo {
  id: string;
  content: string;
  contentProps?: Record<string, unknown>;
}

// The one `what` the brain knows this window by, shared by open, top and close.
export function clippyWindowWhat(win: ClippyWindowInfo): string {
  const props = win.contentProps;
  if (win.content === "imageViewer") {
    const src = typeof props?.src === "string" ? props.src : "";
    if (src.startsWith("/pictures/logo/")) return "logos";
    if (src.startsWith("/pictures/old-websites/")) return "website";
    return win.id;
  }
  // Clippy's own log in Notepad is known as "log", before the read-only source check.
  if (win.content === "notepad" && props?.clippyLog === true) {
    return "log";
  }
  // A source file from drive D: opens read-only in Notepad, with the tree path ("/src/...").
  if (
    win.content === "notepad" &&
    props?.readOnly === true &&
    props.url === undefined &&
    props.textKey === undefined &&
    typeof props.path === "string" &&
    props.path.startsWith("/")
  ) {
    return "source";
  }
  return win.id;
}

function topVisibleWindow(
  windows: readonly ClippyWindowInfo[],
  order: readonly string[],
): ClippyWindowInfo | null {
  const byId = new Map(windows.map((win) => [win.id, win]));
  for (let i = order.length - 1; i >= 0; i--) {
    const win = byId.get(order[i]);
    if (win && !(win as AppWindow).minimized) return win;
  }
  return null;
}

export interface ClippyBubbleState {
  id: number;
  text: string;
  /** Key under clippy.json `actions`, such as "openIt". */
  followLabelKey?: string;
  onFollow?: () => void;
  onDismiss: () => void;
  onRead: () => void;
}

export interface UseClippyOptions {
  playerRef: MutableRefObject<ClippyPlayer | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onHereRef?: MutableRefObject<(() => void) | null>;
  carryRef?: MutableRefObject<boolean>;
  onPlaceRef?: MutableRefObject<((place: Place | null) => void) | null>;
  onPeekRef?: MutableRefObject<((then: () => void) => boolean) | null>;
}

const TYPING_BUSY_MS = 1500;
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock"]);
const MOVE_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
const MEDIA_EVENTS = ["play", "pause", "ended", "emptied"] as const;

function rectOf(r: { left: number; top: number; width: number; height: number }): Rect {
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export function useClippy({
  playerRef,
  canvasRef,
  onHereRef,
  carryRef,
  onPlaceRef,
  onPeekRef,
}: UseClippyOptions) {
  const store = useStore();
  const [bubble, setBubble] = useState<ClippyBubbleState | null>(null);
  const tellRef = useRef<(event: ClippyEvent) => void>(() => {});

  useEffect(() => {
    // StrictMode runs setup, cleanup, setup again in dev. Only the live setup may touch the
    // brain, so start once the discarded setup's cleanup has had its chance to cancel.
    let cancelled = false;
    let teardown: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      teardown = start();
    }, 0);

    function start() {
    const words = createWords({
      texts: CLIPPY_TEXTS,
      names: clippyNames,
      lang: currentLanguage,
    });
    const storage = safeStorage();
    const brain = createBrain({
      now: () => Date.now(),
      random: Math.random,
      storage,
      data: clippyData,
      lines: LINES,
      words,
      describeCopy,
    });

    const tracked = new Map<string, string>();
    const clippyOpened = new Set<string>();
    let toldTop: string | null | undefined = undefined;
    let ride = 0;
    let bubbleSeq = 0;
    let speaking: { key: string; facts: Facts } | null = null;
    let left = false;
    let leaving = false;
    let stopped = false;

    // The same-tab Notepad and Explorer listen to the memory event, so tell them when it changed.
    function handleEvent(event: ClippyEvent): Action[] {
      const before = storage.getItem(CLIPPY_KEY);
      const todo = brain.handle(event);
      if (storage.getItem(CLIPPY_KEY) !== before) notifyClippyMemoryChanged();
      return todo;
    }

    function handleTick(): Action[] {
      const before = storage.getItem(CLIPPY_KEY);
      const todo = brain.tick();
      if (storage.getItem(CLIPPY_KEY) !== before) notifyClippyMemoryChanged();
      return todo;
    }

    function tell(event: ClippyEvent) {
      act(handleEvent(event));
    }
    tellRef.current = tell;

    const onNotesSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: unknown; shown?: unknown }>).detail;
      if (!detail || typeof detail.text !== "string" || typeof detail.shown !== "string") return;
      tell({ type: "notes-saved", text: detail.text, shown: detail.shown });
    };
    window.addEventListener(CLIPPY_SAVE_EVENT, onNotesSaved);

    function act(todo: Action[]) {
      const player = playerRef.current;
      for (const x of todo) {
        if (x.do === "say") {
          if (!brain.fits(x.id)) {
            tell({ type: "top", what: currentTopWhat() });
            continue;
          }
          const follow = x.follow;
          const text = words.line(x.key, x.facts) ?? x.text ?? "";
          speaking = { key: x.key, facts: x.facts };
          bubbleSeq += 1;
          setBubble({
            id: bubbleSeq,
            text,
            followLabelKey: follow?.label,
            onFollow: follow
              ? () => {
                  tell({ type: "follow" });
                  openFollow(follow.open);
                }
              : undefined,
            onDismiss: () => tell({ type: "dismiss" }),
            onRead: () => tell({ type: "read" }),
          });
          if (player && x.animation && !carryRef?.current) {
            player.play(x.animation, { cut: true, atMost: 4500 });
          }
        } else if (x.do === "hush") {
          hush();
        } else if (x.do === "gesture") {
          if (!player || carryRef?.current) continue;
          if (x.animation === "Hearing_1") {
            player.lookAside();
          } else {
            player.play(x.animation, { cut: true });
          }
        } else if (x.do === "glance") {
          if (!quietGesture()) continue;
          if (playGlance(x.what)) continue;
          // A window is in the state before its element is: look once the page has drawn it.
          const what = x.what;
          requestAnimationFrame(() => {
            if (!stopped) playGlance(what);
          });
        } else if (x.do === "write") {
          if (player && quietGesture()) {
            player.play("Writing", { priority: PRIORITY.idle, patient: true, atMost: 1000 });
          }
        } else if (x.do === "sleep") {
          player?.play("IdleSnooze", { priority: PRIORITY.idle, patient: true, hold: true });
        } else if (x.do === "wake") {
          player?.release("IdleSnooze");
        } else if (x.do === "ride-out") {
          ride += 1;
          player?.play("GoodBye", { priority: PRIORITY.ride, cut: true, atMost: Infinity });
        } else if (x.do === "ride-in") {
          const mine = ++ride;
          const here = () => {
            if (mine !== ride) return;
            const todoNow = handleEvent({ type: "here" });
            if (todoNow.length) act(todoNow);
            onHereRef?.current?.();
          };
          if (!player) {
            here();
            continue;
          }
          const comes = () => {
            if (mine !== ride) return;
            if (!player.away) player.play("Hide", { priority: PRIORITY.ride });
            if (player.still) {
              // A still player never runs the ride; he is there at once.
              player.play("Greeting", { priority: PRIORITY.ride, atMost: Infinity });
              here();
            } else {
              player.play("Greeting", {
                priority: PRIORITY.ride,
                atMost: Infinity,
                onEnd: here,
              });
            }
          };
          if (x.peek && !player.still && onPeekRef?.current) {
            const handled = onPeekRef.current(() => {
              if (mine === ride) comes();
            });
            if (!handled) comes();
          } else {
            comes();
          }
        } else if (x.do === "headphones") {
          if (!player) continue;
          if (x.on) player.play("Hearing_1", { hold: true });
          else player.release("Hearing_1");
        }
      }
    }

    function hush() {
      speaking = null;
      setBubble(null);
    }

    function quietGesture() {
      const player = playerRef.current;
      return (
        !!player &&
        !player.away &&
        !player.still &&
        !carryRef?.current &&
        (!player.current || player.current.priority === PRIORITY.idle) &&
        player.queue.length < 2
      );
    }

    function playGlance(what: string): boolean {
      const player = playerRef.current;
      if (!player || !quietGesture()) return false;
      const canvas = canvasRef.current;
      const el = windowElForWhat(what);
      const windowRect = el?.getBoundingClientRect();
      const canvasRect = canvas?.getBoundingClientRect();
      if (!windowRect || windowRect.width <= 0 || windowRect.height <= 0 || !canvasRect) {
        return false;
      }
      player.play(lookAt(rectOf(canvasRect), rectOf(windowRect)), {
        priority: PRIORITY.idle,
        patient: true,
      });
      return true;
    }

    function openFollow(target: unknown) {
      if (typeof target !== "string") return;
      const key = (Object.keys(windowDefinitions) as WindowKey[]).find(
        (candidate) =>
          candidate === target || windowDefinitions[candidate].id === target,
      );
      if (!key) return;
      const id = windowDefinitions[key].id;
      if (!store.get(windowsAtom).some((win) => win.id === id)) {
        clippyOpened.add(id);
      }
      store.set(addWindowAtom, key);
    }

    function currentTopWhat(): string | null {
      const top = topVisibleWindow(
        store.get(windowsAtom),
        store.get(visibleWindowStackingOrderAtom),
      );
      return top ? (tracked.get(top.id) ?? null) : null;
    }

    function syncTop(force = false) {
      const what = currentTopWhat();
      if (!force && what === toldTop) return;
      toldTop = what;
      tell({ type: "top", what });
    }

    function windowElForWhat(what: string): HTMLElement | null {
      const windows = store.get(windowsAtom);
      const order = store.get(visibleWindowStackingOrderAtom);
      const byId = new Map(windows.map((win) => [win.id, win]));
      const ids: string[] = [];
      for (let i = order.length - 1; i >= 0; i--) {
        const win = byId.get(order[i]);
        if (win && !win.minimized) ids.push(win.id);
      }
      for (const win of windows) {
        if (!ids.includes(win.id)) ids.push(win.id);
      }
      for (const id of ids) {
        if (tracked.get(id) !== what) continue;
        const el = document.querySelector<HTMLElement>(
          '[data-desktop-window="' + CSS.escape(id) + '"]',
        );
        if (el) return el;
      }
      return null;
    }

    function leave() {
      if (left) return;
      left = true;
      handleEvent({ type: "leave" });
    }

    // --- Arrive, and the windows that were already there ---
    onPlaceRef?.current?.(brain.place() as Place | null);
    act(handleEvent({ type: "arrive" }));
    for (const win of store.get(windowsAtom)) {
      const what = clippyWindowWhat(win);
      tracked.set(win.id, what);
      tell({ type: "open", what, auto: true });
    }
    syncTop(true);

    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    if (darkQuery.matches) tell({ type: "scheme", dark: true });

    // --- Windows, top and stacking order ---
    // A mouse resting on a desktop icon: which icon and since when.
    let hoverIcon: { id: string; since: number } | null = null;
    const iconIdFrom = (target: EventTarget | null): string | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>("[data-desktop-icon]")?.dataset.desktopIcon ?? null;
    };
    const onIconOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const id = iconIdFrom(event.target);
      if (!id || hoverIcon?.id === id) return;
      hoverIcon = { id, since: performance.now() };
    };
    const onIconOut = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !hoverIcon) return;
      const id = iconIdFrom(event.target);
      if (!id || id !== hoverIcon.id) return;
      if (iconIdFrom(event.relatedTarget) === hoverIcon.id) return;
      const seconds = iconHoverReport(hoverIcon.since, performance.now());
      hoverIcon = null;
      if (seconds !== null) tell({ type: "hover", icon: id, seconds });
    };
    document.addEventListener("pointerover", onIconOver);
    document.addEventListener("pointerout", onIconOut);

    const syncWindows = () => {
      const windows = store.get(windowsAtom);
      const currentIds = new Set(windows.map((win) => win.id));
      for (const [id, what] of [...tracked]) {
        if (currentIds.has(id)) continue;
        tracked.delete(id);
        tell({ type: "close", what, quiet: false });
      }
      const top = topVisibleWindow(windows, store.get(visibleWindowStackingOrderAtom));
      for (const win of windows) {
        if (tracked.has(win.id)) continue;
        const what = clippyWindowWhat(win);
        tracked.set(win.id, what);
        if (top && top.id === win.id) {
          const topWhat = tracked.get(top.id) ?? what;
          if (topWhat !== toldTop) {
            toldTop = topWhat;
            tell({ type: "top", what: topWhat });
          }
        }
        const byClippy = clippyOpened.delete(win.id);
        if (byClippy) {
          tell({ type: "open", what, by: "clippy" });
          continue;
        }
        let looked = 0;
        if (hoverIcon && hoverIcon.id === what) {
          const at = performance.now();
          looked = hoverSeconds(hoverIcon.since, at);
          // The pointer is still on the icon: leaving it later reports 0 seconds.
          hoverIcon.since = at;
        }
        tell({ type: "open", what, looked });
      }
      syncTop();
    };
    const unsubscribeWindows = [windowsAtom, visibleWindowStackingOrderAtom].map((atom) =>
      store.sub(atom, syncWindows),
    );

    // --- Busy states that silence him ---
    let screensaverOn = store.get(isScreensaverActiveAtom);
    if (screensaverOn) tell({ type: "busy", what: "screensaver", on: true });
    const unsubscribeScreensaver = store.sub(isScreensaverActiveAtom, () => {
      const on = store.get(isScreensaverActiveAtom);
      if (on === screensaverOn) return;
      screensaverOn = on;
      tell({ type: "busy", what: "screensaver", on });
    });

    const malwareBusy = () => {
      const phase = store.get(malwareAtom).phase;
      return phase !== "idle" && phase !== "unsupported";
    };
    let malwareOn = malwareBusy();
    if (malwareOn) tell({ type: "busy", what: "iloveyou", on: true });
    const unsubscribeMalware = store.sub(malwareAtom, () => {
      const on = malwareBusy();
      if (on === malwareOn) return;
      malwareOn = on;
      tell({ type: "busy", what: "iloveyou", on });
    });

    const videoPlaying = () => {
      const mediaIds = new Set(
        store
          .get(windowsAtom)
          .filter((win) => win.content === "videoPlayer")
          .map((win) => win.id),
      );
      if (mediaIds.size === 0) return false;
      for (const video of document.querySelectorAll<HTMLVideoElement>(
        "[data-desktop-window] video",
      )) {
        const holder = video.closest<HTMLElement>("[data-desktop-window]");
        const id = holder?.dataset.desktopWindow;
        if (!id || !mediaIds.has(id)) continue;
        if (!video.paused && !video.ended) return true;
      }
      return false;
    };
    let videoOn = videoPlaying();
    if (videoOn) tell({ type: "busy", what: "video", on: true });
    const syncVideoBusy = () => {
      const on = videoPlaying();
      if (on === videoOn) return;
      videoOn = on;
      tell({ type: "busy", what: "video", on });
    };
    for (const type of MEDIA_EVENTS) {
      document.addEventListener(type, syncVideoBusy, true);
    }

    const unsubscribePower = store.sub(poweredOffAtom, () => {
      if (store.get(poweredOffAtom)) leave();
    });
    if (store.get(poweredOffAtom)) leave();

    // --- Tabs, language and the clock ---
    const onVisibility = () => {
      if (leaving || left) return;
      tell({ type: document.hidden ? "hidden" : "visible" });
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onLanguage = () => {
      const todo = handleEvent({ type: "language" });
      if (todo.length) act(todo);
      if (speaking) {
        const text = words.line(speaking.key, speaking.facts);
        if (text !== null) {
          setBubble((previous) => (previous ? { ...previous, text } : previous));
        }
      }
    };
    i18next.on("languageChanged", onLanguage);

    const onSchemeChange = (event: MediaQueryListEvent) => {
      tell({ type: "scheme", dark: event.matches });
    };
    darkQuery.addEventListener("change", onSchemeChange);

    const onPageHide = () => {
      leaving = true;
      leave();
    };
    window.addEventListener("pagehide", onPageHide);

    // --- Pointer movement: at most one "moved" a second ---
    let lastMove = 0;
    const onMove = () => {
      const at = Date.now();
      if (at - lastMove < 1000) return;
      lastMove = at;
      const todo = handleEvent({ type: "moved" });
      if (todo.length) act(todo);
    };
    for (const type of MOVE_EVENTS) {
      window.addEventListener(type, onMove, { passive: true });
    }

    // --- Typing keeps him quiet; no `typing` event to the brain ---
    let typingOn = false;
    let typingTimer: number | undefined;
    const endTyping = () => {
      if (!typingOn) return;
      typingOn = false;
      tell({ type: "busy", what: "typing", on: false });
    };
    const startTyping = () => {
      if (!typingOn) {
        typingOn = true;
        tell({ type: "busy", what: "typing", on: true });
      }
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(endTyping, TYPING_BUSY_MS);
    };
    const onKeyDownTyping = (event: KeyboardEvent) => {
      if (MODIFIER_KEYS.has(event.key)) return;
      startTyping();
    };
    const onPointerDownTyping = () => startTyping();
    window.addEventListener("keydown", onKeyDownTyping, { passive: true });
    window.addEventListener("pointerdown", onPointerDownTyping, { passive: true });

    const brainTimer = window.setInterval(() => {
      syncVideoBusy();
      const todo = handleTick();
      if (todo.length) act(todo);
    }, 250);

    return () => {
      stopped = true;
      window.clearInterval(brainTimer);
      window.clearTimeout(typingTimer);
      for (const unsubscribe of unsubscribeWindows) unsubscribe();
      unsubscribeScreensaver();
      unsubscribeMalware();
      unsubscribePower();
      for (const type of MEDIA_EVENTS) {
        document.removeEventListener(type, syncVideoBusy, true);
      }
      document.removeEventListener("visibilitychange", onVisibility);
      i18next.off("languageChanged", onLanguage);
      darkQuery.removeEventListener("change", onSchemeChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener(CLIPPY_SAVE_EVENT, onNotesSaved);
      for (const type of MOVE_EVENTS) {
        window.removeEventListener(type, onMove);
      }
      window.removeEventListener("keydown", onKeyDownTyping);
      window.removeEventListener("pointerdown", onPointerDownTyping);
      document.removeEventListener("pointerover", onIconOver);
      document.removeEventListener("pointerout", onIconOut);
      tellRef.current = () => {};
      leave();
    };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      teardown?.();
    };
  }, [
    store,
    playerRef,
    canvasRef,
    onHereRef,
    carryRef,
    onPlaceRef,
    onPeekRef,
    setBubble,
  ]);

  const click = useCallback(() => {
    tellRef.current({ type: "click" });
  }, []);

  const tell = useCallback((event: ClippyEvent) => {
    tellRef.current(event);
  }, []);

  return { bubble, click, tell };
}
