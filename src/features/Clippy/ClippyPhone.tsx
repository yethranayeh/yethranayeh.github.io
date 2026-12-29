// Clippy on phones: he stands by his corner, or leans in at the right edge while the top window
// fills the screen, and speaks from a dock at the bottom.
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent as ReactMouseEvent,
  MutableRefObject,
  PointerEvent as ReactPointerEvent,
} from "react";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Frame } from "react95-tailwind";

import { playButtonSoundFor } from "@/utils/interactionSounds";
import { visibleWindowStackingOrderAtom, windowsAtom } from "@/stores/window.atom";
import { aboveWindowsZIndex } from "@/utils/windowStacking";

import { ClippyDialog, useReadingTime } from "./ClippyDialog";
import {
  HAND,
  canLift,
  isDrag,
  isMousePointer,
  longCarryDue,
  newHand,
  resting,
  strokeHand,
} from "./hand";
import type { Hand } from "./hand";
import {
  IDLE_TIMES,
  bigAtMost,
  bigDelay,
  chooseBigMovement,
  chooseSmallSign,
  movedEnough,
  smallDelay,
} from "./idle";
import type { Rect } from "./idle";
import {
  HOME,
  asidePlace,
  clampPlace,
  dragPlace,
  dropIsHome,
  droppedPlace,
  peekSide,
} from "./place";
import type { Place } from "./place";
import {
  DOCK,
  LEAN,
  LEAN_LOOKS,
  PHONE_TIMES,
  WIDE_PX,
  dockFieldHeight,
  leanExtent,
  leanPose,
  placeForFreeBelow,
  windowRoom,
} from "./phone";
import { ClippyPlayer, COMES, GONE, PRIORITY, createCanvasDraw, createSheetImages } from "./player";
import { clippyRoofAtom, setRainClippyControl } from "./rainControl";
import { OFF_HAND, mainBox, stageOf, windowsOnStage } from "./stage";
import { topVisibleWindow, useClippy } from "./useClippy";
import type { ClippyBubbleState } from "./useClippy";
import { clippySet } from "./writingTakes";
import styles from "./ClippyPhone.module.scss";

const idleCheckMs = 250;
const { animations, frame } = clippySet;

const LEAN_SPRITE = { cellW: 46, cellH: 84 } as const;
const LEAN_ANIM_MS = 150;
const WINDOW_FRAME_PX = 6;
const DOCK_FIELD_MAX_PX = 400;
const WINDOW_OVERSHOOT_AT = 0.72;

const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const easeInQuad = (t: number) => t * t;

function nodeElement(node: Node | null): Element | null {
  if (!node) return null;
  return node instanceof Element ? node : node.parentElement;
}

const REST_EXTENT = leanExtent(LEAN.angle);
const TUCKED_POSE = leanPose("tucked", LEAN.tuckedAngle);
const TUCKED_EXTENT = leanExtent(LEAN.tuckedAngle);
const TUCKED_TOP = TUCKED_POSE.y + TUCKED_EXTENT.top;

// Canvas box around the tilted drawing at every angle between leaning out and tucked in.
const LEAN_BOX = (() => {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let angle = LEAN.angle; angle <= LEAN.tuckedAngle; angle += 1) {
    const extent = leanExtent(angle);
    left = Math.min(left, extent.left);
    right = Math.max(right, extent.right);
    top = Math.min(top, extent.top);
    bottom = Math.max(bottom, extent.bottom);
  }
  const margin = 4;
  return {
    left: Math.floor(left) - margin,
    right: Math.ceil(right) + margin,
    top: Math.floor(top) - margin,
    bottom: Math.ceil(bottom) + margin,
  };
})();
const LEAN_BOX_W = LEAN_BOX.right - LEAN_BOX.left;
const LEAN_BOX_H = LEAN_BOX.bottom - LEAN_BOX.top;

const FORBIDDEN_HIT = [
  "a",
  "button",
  "[role='button']",
  "input",
  "select",
  "[data-window-footer]",
  "[data-window-status]",
].join(", ");

type PhoneMode = "edge" | "stand";
type DockPhase = "closed" | "waiting" | "pop" | "open" | "drop";
type PlayerScene = "present" | "away" | "ride";

interface EdgeHit {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface EdgeLayout {
  w: number;
  h: number;
  cy: number;
  hit: EdgeHit | null;
}

interface WindowHold {
  el: HTMLElement;
  full: boolean;
  naturalHeight: number;
}

function releaseHeldWindows(
  constrainedRef: MutableRefObject<WindowHold | null>,
  restoringRef: MutableRefObject<WindowHold | null>,
  animsRef: MutableRefObject<Map<HTMLElement, number>>,
) {
  for (const raf of animsRef.current.values()) cancelAnimationFrame(raf);
  animsRef.current.clear();
  constrainedRef.current?.el.style.removeProperty("height");
  restoringRef.current?.el.style.removeProperty("height");
  constrainedRef.current = null;
  restoringRef.current = null;
}

function sceneOfFrame(name: string): PlayerScene {
  const base = name.replace(/ \(still\)$/, "");
  if (base === "away") return "away";
  if (GONE.includes(base) || COMES.includes(base)) return "ride";
  return "present";
}

// The reading-time wait of the remark in the dock, keyed by the remark it belongs to.
function DockReading({
  text,
  onRead,
  controlsRef,
}: {
  text: string;
  onRead?: () => void;
  controlsRef: MutableRefObject<{ start: () => void; pause: () => void } | null>;
}) {
  const { start, pause } = useReadingTime(text, onRead);
  useLayoutEffect(() => {
    controlsRef.current = { start, pause };
    return () => {
      controlsRef.current = null;
    };
  }, [controlsRef, start, pause]);
  return null;
}

export function ClippyPhone() {
  const { t, i18n } = useTranslation("content");
  const openWindows = useAtomValue(windowsAtom);
  const stacking = useAtomValue(visibleWindowStackingOrderAtom);
  const roof = useAtomValue(clippyRoofAtom);
  const raining = roof > 0;
  const topId = useMemo(
    () => topVisibleWindow(openWindows, stacking)?.id ?? null,
    [openWindows, stacking],
  );
  const openWindowIds = useMemo(() => openWindows.map((win) => win.id), [openWindows]);

  const rootRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const mainWrapRef = useRef<HTMLDivElement>(null);
  const leanRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<ClippyPlayer | null>(null);
  const onHereRef = useRef<(() => void) | null>(null);
  const bubbleVisibleRef = useRef(false);
  const carryRef = useRef(false);
  const onPlaceRef = useRef<((place: Place | null) => void) | null>(null);
  const onPeekRef = useRef<((then: () => void) => boolean) | null>(null);
  const sayGateRef = useRef<((run: () => void) => void) | null>(null);
  const onResumeScrollRef = useRef<(() => void) | null>(null);
  const constrainedRef = useRef<WindowHold | null>(null);
  const restoringRef = useRef<WindowHold | null>(null);
  const windowAnimsRef = useRef(new Map<HTMLElement, number>());

  const [spot, setSpot] = useState<Place>({ ...HOME });
  const spotRef = useRef<Place>({ ...HOME });
  const visitorPlaceRef = useRef<Place | null>(null);
  const walkingRef = useRef(false);
  const [walking, setWalking] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const carryInfoRef = useRef<{ since: number; wasHome: boolean; asked: boolean } | null>(null);
  const pressRef = useRef<{
    id: number;
    x: number;
    y: number;
    at: number;
    from: Place;
  } | null>(null);
  const hitPressRef = useRef<{ id: number; x: number; y: number; at: number } | null>(null);
  const tappedAtRef = useRef(-Infinity);
  const pressingRef = useRef(false);
  const justCarriedRef = useRef(false);
  const handRef = useRef<Hand>({ ...OFF_HAND });

  const lastActivityRef = useRef(0);
  const pointerTravelRef = useRef(0);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const openedSinceGlanceRef = useRef<string[]>([]);
  const previousWindowIdsRef = useRef<string[] | null>(null);

  const [mode, setMode] = useState<PhoneMode>("stand");
  const modeRef = useRef<PhoneMode>("stand");
  const topIdRef = useRef<string | null>(topId);
  const layoutSigRef = useRef("");
  const [edgeLayout, setEdgeLayout] = useState<EdgeLayout>({ w: 0, h: 0, cy: 0, hit: null });

  const [scene, setScene] = useState<PlayerScene>("present");
  const [dockContent, setDockContent] = useState<ClippyBubbleState | null>(null);
  const dockContentRef = useRef<ClippyBubbleState | null>(null);
  const [dockPhase, setDockPhase] = useState<DockPhase>("closed");
  const [fieldH, setFieldH] = useState<number>(DOCK.minField);
  const [dockH, setDockH] = useState(0);
  const [keyboardLift, setKeyboardLift] = useState(0);
  const composerFocusedRef = useRef(false);
  const [edgeHitHidden, setEdgeHitHidden] = useState(false);
  const [tucking, setTucking] = useState(false);
  const tuckingRef = useRef(tucking);
  const tuckActiveRef = useRef(false);
  const scrollingRef = useRef(false);
  const selectingRef = useRef(false);
  const tuckTimerRef = useRef(0);
  const [still, setStill] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const stillRef = useRef(still);

  const timersRef = useRef<number[]>([]);
  const animationsRef = useRef<Animation[]>([]);
  const pendingSpeakRef = useRef<(() => void) | null>(null);
  const arrivedRef = useRef(false);
  const prevTlRef = useRef<{ id: number | null; mode: PhoneMode | null }>({
    id: null,
    mode: null,
  });
  const readingCtlRef = useRef<{ start: () => void; pause: () => void } | null>(null);
  const keptOpenRef = useRef(false);

  const angleRef = useRef<number>(LEAN.angle);
  const tuckProgressRef = useRef(0);
  const tuckRafRef = useRef(0);
  const cellRef = useRef(0);
  const dprRef = useRef(1);
  const leanImgRef = useRef<HTMLImageElement | null>(null);

  const moveTo = useCallback((next: Place, walk: boolean) => {
    const prev = spotRef.current;
    if (prev.right === next.right && prev.bottom === next.bottom) return;
    spotRef.current = next;
    walkingRef.current = walk;
    setWalking(walk);
    setSpot(next);
  }, []);

  const { bubble, click, tell, chat, draft, chatActions } = useClippy({
    playerRef,
    canvasRef,
    onHereRef,
    carryRef,
    onPlaceRef,
    onPeekRef,
    sayGateRef,
    onResumeScrollRef,
  });

  const updateKeyboardLift = useCallback(() => {
    if (!composerFocusedRef.current) {
      setKeyboardLift(0);
      return;
    }
    const viewport = window.visualViewport;
    if (!viewport) {
      setKeyboardLift(0);
      return;
    }
    const hidden = window.innerHeight - (viewport.offsetTop + viewport.height);
    setKeyboardLift(Math.max(0, Math.round(hidden)));
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onViewport = () => updateKeyboardLift();
    viewport.addEventListener("resize", onViewport);
    viewport.addEventListener("scroll", onViewport);
    return () => {
      viewport.removeEventListener("resize", onViewport);
      viewport.removeEventListener("scroll", onViewport);
    };
  }, [updateKeyboardLift]);

  useLayoutEffect(() => {
    stillRef.current = still;
  }, [still]);

  useLayoutEffect(() => {
    tuckingRef.current = tucking;
  }, [tucking]);

  useLayoutEffect(() => {
    dockContentRef.current = dockContent;
  }, [dockContent]);

  const clearSteps = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    for (const anim of animationsRef.current) anim.cancel();
    animationsRef.current = [];
  }, []);

  const later = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((timer) => timer !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const arrive = useCallback(() => {
    arrivedRef.current = true;
    const run = pendingSpeakRef.current;
    pendingSpeakRef.current = null;
    run?.();
  }, []);

  const measurePhone = useCallback((): PhoneMode => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const id = topIdRef.current;
    let nextMode: PhoneMode = "stand";
    let cy = 0;
    let anchorBottom = 0;
    let windowEl: HTMLElement | null = null;
    if (id) {
      const el = document.querySelector<HTMLElement>(
        '[data-desktop-window="' + CSS.escape(id) + '"]',
      );
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          windowEl = el;
          const bar = el.querySelector<HTMLElement>("[data-window-footer], [data-window-status]");
          const barRect = bar?.getBoundingClientRect();
          let naturalBottom = rect.bottom;
          let footerTop = barRect?.top ?? 0;
          const constrained = constrainedRef.current?.el === el ? constrainedRef.current : null;
          const restoring = restoringRef.current?.el === el ? restoringRef.current : null;
          const held = constrained ?? restoring;
          if (held) {
            const naturalHeight = held.full ? H - rect.top : held.naturalHeight;
            const delta = Math.max(0, naturalHeight - rect.height);
            naturalBottom = rect.bottom + delta;
            if (barRect) footerTop = barRect.top + delta;
          }
          nextMode = placeForFreeBelow(H - naturalBottom);
          anchorBottom =
            barRect && barRect.height > 0 ? footerTop : naturalBottom - WINDOW_FRAME_PX;
          cy = Math.floor(anchorBottom - 4 - REST_EXTENT.bottom);
        }
      }
    }
    if (modeRef.current !== nextMode) {
      modeRef.current = nextMode;
      setMode(nextMode);
    }
    let hit: EdgeHit | null = null;
    if (nextMode === "edge" && windowEl) {
      const root = rootRef.current;
      const hitAt = (candidate: EdgeHit): boolean => {
        const xs: number[] = [
          candidate.x + 1,
          candidate.x + candidate.w - 1,
          candidate.x + candidate.w / 2,
        ];
        for (let px = candidate.x + 12; px < candidate.x + candidate.w - 1; px += 12) xs.push(px);
        const ys: number[] = [
          candidate.y + 1,
          candidate.y + candidate.h - 1,
          candidate.y + candidate.h / 2,
        ];
        for (let py = candidate.y + 12; py < candidate.y + candidate.h - 1; py += 12) ys.push(py);
        for (const px of xs) {
          for (const py of ys) {
            const target = document
              .elementsFromPoint(px, py)
              .find((el) => !root || !root.contains(el));
            if (target && target.closest(FORBIDDEN_HIT)) return false;
          }
        }
        return true;
      };
      const top = Math.max(0, Math.floor(cy + Math.min(REST_EXTENT.top, TUCKED_TOP) - 2));
      const bottom = Math.min(H, Math.floor(anchorBottom));
      const candidates: EdgeHit[] = [];
      const add = (w: number, y0: number, y1: number) => {
        if (y1 - y0 >= 44) candidates.push({ x: W - w, y: y0, w, h: y1 - y0 });
      };
      for (const w of [48, 44]) add(w, top, bottom);
      for (const w of [48, 44]) {
        for (let trim = 4; bottom - (top + trim) >= 44; trim += 4) add(w, top + trim, bottom);
      }
      for (const w of [48, 44]) {
        for (let trim = 4; bottom - trim - top >= 44; trim += 4) add(w, top, bottom - trim);
      }
      for (let y0 = top + 4; y0 + 44 <= bottom; y0 += 4) add(44, y0, y0 + 44);
      hit = candidates.find((candidate) => hitAt(candidate)) ?? null;
    }
    const sig = `${W}x${H}|${nextMode}|${cy}|${hit ? `${hit.x},${hit.y},${hit.w},${hit.h}` : ""}`;
    if (sig !== layoutSigRef.current) {
      layoutSigRef.current = sig;
      setEdgeLayout({ w: W, h: H, cy, hit });
    }
    return nextMode;
  }, []);

  const clearTuckTimer = useCallback(() => {
    if (tuckTimerRef.current) {
      window.clearTimeout(tuckTimerRef.current);
      tuckTimerRef.current = 0;
    }
  }, []);

  const stopTucking = useCallback(() => {
    clearTuckTimer();
    scrollingRef.current = false;
    selectingRef.current = false;
    if (tuckingRef.current) {
      tuckingRef.current = false;
      setTucking(false);
    }
  }, [clearTuckTimer]);

  const scheduleTuckEnd = useCallback(() => {
    clearTuckTimer();
    tuckTimerRef.current = window.setTimeout(() => {
      tuckTimerRef.current = 0;
      scrollingRef.current = false;
      if (!selectingRef.current && tuckingRef.current) {
        tuckingRef.current = false;
        setTucking(false);
      }
    }, PHONE_TIMES.settle);
  }, [clearTuckTimer]);

  const beginTuck = useCallback(() => {
    if (!tuckActiveRef.current) return;
    if (!tuckingRef.current) {
      tuckingRef.current = true;
      setTucking(true);
    }
  }, []);

  const scrollActivity = useCallback(() => {
    if (!tuckActiveRef.current) return;
    scrollingRef.current = true;
    beginTuck();
    scheduleTuckEnd();
  }, [beginTuck, scheduleTuckEnd]);

  const selectionActivity = useCallback(
    (on: boolean) => {
      if (!tuckActiveRef.current) {
        selectingRef.current = false;
        return;
      }
      if (on) {
        if (!selectingRef.current) {
          selectingRef.current = true;
          beginTuck();
        }
        return;
      }
      if (!selectingRef.current) return;
      selectingRef.current = false;
      scheduleTuckEnd();
    },
    [beginTuck, scheduleTuckEnd],
  );

  const drawLeanAt = useCallback((angle: number, cell: number) => {
    const canvas = leanRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = dprRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const img = leanImgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.translate(-LEAN_BOX.left, -LEAN_BOX.top);
    ctx.rotate((-angle * Math.PI) / 180);
    ctx.drawImage(
      img,
      cell * LEAN_SPRITE.cellW,
      0,
      LEAN_SPRITE.cellW,
      LEAN_SPRITE.cellH,
      -LEAN_SPRITE.cellW / 2,
      -LEAN_SPRITE.cellH / 2,
      LEAN_SPRITE.cellW,
      LEAN_SPRITE.cellH,
    );
  }, []);

  const applyTuck = useCallback(
    (progress: number) => {
      const angle = LEAN.angle + (LEAN.tuckedAngle - LEAN.angle) * progress;
      const extent = leanExtent(angle);
      const visible = 1 - (1 - LEAN.visiblePercent / 100) * progress;
      const x = LEAN.edge - extent.left - WIDE_PX * visible;
      const y = REST_EXTENT.bottom - extent.bottom;
      angleRef.current = angle;
      const lean = leanRef.current;
      if (lean) {
        lean.style.transition = "none";
        lean.style.transform = `translate(${x}px, ${y}px)`;
      }
      drawLeanAt(angle, cellRef.current);
    },
    [drawLeanAt],
  );

  const duckLean = useCallback(
    (instant: boolean) => {
      const away = leanPose("away");
      angleRef.current = away.angle;
      drawLeanAt(away.angle, cellRef.current);
      const lean = leanRef.current;
      if (!lean) return;
      const noMotion = instant || stillRef.current;
      lean.style.transition = noMotion ? "none" : `transform ${PHONE_TIMES.duck}ms ease-in`;
      lean.style.transform = `translate(${away.x}px, ${away.y}px)`;
    },
    [drawLeanAt],
  );

  const edgeBack = useCallback(
    (instant: boolean) => {
      const progress = tuckingRef.current ? 1 : 0;
      tuckProgressRef.current = progress;
      const pose = leanPose(tuckingRef.current ? "tucked" : "out");
      angleRef.current = pose.angle;
      cellRef.current = 0;
      const lean = leanRef.current;
      if (lean) {
        const noMotion = instant || stillRef.current;
        lean.style.transition = noMotion ? "none" : `transform ${LEAN_ANIM_MS}ms ease-out`;
        lean.style.transform = `translate(${pose.x}px, ${pose.y}px)`;
      }
      drawLeanAt(pose.angle, 0);
      setEdgeHitHidden(false);
      keptOpenRef.current = false;
    },
    [drawLeanAt],
  );

  useEffect(() => {
    sayGateRef.current = (run) => {
      if (stillRef.current || arrivedRef.current) {
        run();
        return;
      }
      pendingSpeakRef.current = run;
    };
    return () => {
      sayGateRef.current = null;
    };
  }, []);

  useEffect(() => {
    setRainClippyControl({
      play(name, options) {
        playerRef.current?.play(name, options);
      },
      say(moment) {
        tell({ type: "rain", moment });
      },
      said() {
        return rootRef.current?.querySelector('[role="status"]')?.textContent ?? "";
      },
    });
    return () => setRainClippyControl(null);
  }, [tell]);

  useEffect(() => {
    if (previousWindowIdsRef.current === null) {
      previousWindowIdsRef.current = openWindowIds;
      return;
    }
    for (const id of openWindowIds) {
      if (!previousWindowIdsRef.current.includes(id)) {
        openedSinceGlanceRef.current.push(id);
      }
    }
    previousWindowIdsRef.current = openWindowIds;
  }, [openWindowIds]);

  useEffect(() => {
    const onActivity = () => {
      lastActivityRef.current = performance.now();
    };
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    return () => {
      events.forEach((event) => window.removeEventListener(event, onActivity));
    };
  }, []);

  useLayoutEffect(() => {
    topIdRef.current = topId;
    measurePhone();
  }, [topId, openWindowIds, measurePhone]);

  // --- Where he is: lean at the edge or stand by his corner ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    stillRef.current = motionQuery.matches;
    setStill(motionQuery.matches);

    const sheetImages = createSheetImages(clippySet, (sheet) => `/clippy/${sheet}.webp`);
    const canvasDraw = createCanvasDraw(canvas, clippySet, sheetImages);
    let lastName = "";
    const player = new ClippyPlayer({
      draw: canvasDraw.draw,
      set: clippySet,
      sheets: sheetImages,
      away: true,
      onFrame: (name) => {
        if (name === lastName) return;
        lastName = name;
        setScene(sceneOfFrame(name));
      },
    });
    playerRef.current = player;
    lastActivityRef.current = performance.now();
    if (motionQuery.matches) {
      player.setStill(true);
    }

    onPlaceRef.current = (place) => {
      visitorPlaceRef.current = place;
      if (modeRef.current !== "edge") {
        moveTo(clampPlace(place ?? HOME, stageOf()), false);
      }
    };

    // --- Peeking around the nearest edge before riding back in ---
    let peekCanvas: HTMLCanvasElement | null = null;
    let peekAnim: Animation | null = null;
    const stopPeek = () => {
      if (peekAnim) {
        const anim = peekAnim;
        peekAnim = null;
        anim.cancel();
      }
      if (peekCanvas) {
        peekCanvas.remove();
        peekCanvas = null;
      }
    };
    onPeekRef.current = (then) => {
      stopPeek();
      if (modeRef.current === "edge") return false;
      if (motionQuery.matches || typeof HTMLCanvasElement.prototype.animate !== "function") {
        then();
        return true;
      }
      const main = document.querySelector("main");
      if (!main) return false;
      const side = peekSide(spotRef.current, stageOf());
      const name = side === "left" ? "LookRight" : "LookLeft";
      const canvasPeek = document.createElement("canvas");
      canvasPeek.width = frame[0];
      canvasPeek.height = frame[1];
      canvasPeek.className = styles.peek;
      canvasPeek.style.bottom = `${spotRef.current.bottom}px`;
      canvasPeek.style[side === "left" ? "left" : "right"] = "0";
      peekCanvas = canvasPeek;
      sheetImages.load(name, (there) => {
        if (peekCanvas !== canvasPeek) return;
        if (!there) {
          peekCanvas = null;
          then();
          return;
        }
        const frames = animations[name].frames;
        let look = 0;
        for (let i = 1; i < frames.length; i++) {
          if (frames[i].duration > frames[look].duration) look = i;
        }
        const draw = createCanvasDraw(canvasPeek, clippySet, sheetImages);
        draw.draw(name, frames[look].cell);
        draw.dispose();
        main.append(canvasPeek);
        const out = side === "left" ? -frame[0] : frame[0];
        const held = side === "left" ? -30 : 34;
        const anim = canvasPeek.animate(
          [
            { transform: `translateX(${out}px)` },
            { transform: `translateX(${held}px)`, offset: 0.2 },
            { transform: `translateX(${held}px)`, offset: 0.8 },
            { transform: `translateX(${out}px)` },
          ],
          { duration: 2200, easing: "ease-in-out" },
        );
        peekAnim = anim;
        anim.finished.then(
          () => {
            if (peekAnim !== anim) return;
            peekAnim = null;
            peekCanvas = null;
            canvasPeek.remove();
            then();
          },
          () => {
            /* cancelled: a newer peek or cleanup took over */
          },
        );
      });
      return true;
    };

    let nextSmallAt: number | null = null;
    let nextBigAt: number | null = null;
    let lastBig: string | null = null;
    const random = Math.random;
    const scheduleFirst = () => {
      if (nextSmallAt !== null) return;
      const now = performance.now();
      nextSmallAt = now + smallDelay(random, false, true);
      nextBigAt = now + bigDelay(random);
    };

    onHereRef.current = () => {
      if (!motionQuery.matches) scheduleFirst();
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      player.setStill(event.matches);
      stillRef.current = event.matches;
      setStill(event.matches);
      if (!event.matches) scheduleFirst();
    };
    motionQuery.addEventListener("change", handleMotionChange);

    const handleWindowPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      lastActivityRef.current = now;
      const last = lastPointerRef.current;
      if (last) {
        pointerTravelRef.current += Math.hypot(event.clientX - last.x, event.clientY - last.y);
      }
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener("pointermove", handleWindowPointerMove, { passive: true });

    const onResize = () => {
      measurePhone();
    };
    window.addEventListener("resize", onResize);

    let layoutSig = "";
    const tick = () => {
      const now = performance.now();
      const currentMode = measurePhone();

      // --- Where the windows are: he steps aside only while standing ---
      const box = mainBox();
      const stage = box.stage;
      const rects = windowsOnStage(box);
      const sig =
        `${Math.round(stage.w)}x${Math.round(stage.h)}|` +
        rects
          .map((r) => `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`)
          .join(";");
      if (sig !== layoutSig) {
        layoutSig = sig;
        if (!carryRef.current && currentMode !== "edge") {
          const next = asidePlace(visitorPlaceRef.current, rects, stage);
          if (next.right !== spotRef.current.right || next.bottom !== spotRef.current.bottom) {
            moveTo(next, true);
          }
        }
      }

      if (
        resting(handRef.current, now, {
          pressing: pressingRef.current,
          bubbleOpen: bubbleVisibleRef.current,
          away: player.away,
        })
      ) {
        handRef.current = { ...handRef.current, done: true };
        tell({ type: "stare", seconds: HAND.restSeconds });
      }

      const carryInfo = carryInfoRef.current;
      if (
        carryInfo &&
        longCarryDue(carryInfo.since, now, carryInfo.asked, bubbleVisibleRef.current)
      ) {
        carryInfo.asked = true;
        tell({ type: "still-carried" });
      }

      if (
        motionQuery.matches ||
        document.hidden ||
        bubbleVisibleRef.current ||
        currentMode === "edge"
      ) {
        return;
      }
      const quiet = now - lastActivityRef.current >= IDLE_TIMES.quietAfter;

      if (nextBigAt !== null && now >= nextBigAt) {
        if (quiet) {
          nextBigAt = now + bigDelay(random);
        } else {
          const hour = new Date().getHours();
          const night = hour >= IDLE_TIMES.nightFromHour || hour < IDLE_TIMES.nightUntilHour;
          const name = chooseBigMovement({ random, night, last: lastBig });
          const started = player.play(name, { priority: PRIORITY.idle, atMost: bigAtMost(name) });
          if (started) {
            lastBig = name;
            nextBigAt = now + bigDelay(random);
          }
        }
      }

      if (nextSmallAt !== null && now >= nextSmallAt) {
        const r = canvas.getBoundingClientRect();
        const him: Rect = { x: r.x, y: r.y, w: r.width, h: r.height };
        let windowTarget: Rect | null = null;
        for (let i = openedSinceGlanceRef.current.length - 1; i >= 0; i--) {
          const id = openedSinceGlanceRef.current[i];
          const el = document.querySelector<HTMLElement>(
            '[data-desktop-window="' + CSS.escape(id) + '"]',
          );
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              windowTarget = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
              break;
            }
          }
        }
        const pointer =
          movedEnough(pointerTravelRef.current) && lastPointerRef.current
            ? lastPointerRef.current
            : null;
        const sign = chooseSmallSign({ random, him, pointer, window: windowTarget });
        const started = player.play(sign.animation, { priority: PRIORITY.idle });
        if (started) {
          if (sign.kind === "glance") {
            pointerTravelRef.current = 0;
            openedSinceGlanceRef.current = [];
          }
          nextSmallAt = now + smallDelay(random, quiet);
        }
      }
    };
    const timer = window.setInterval(tick, idleCheckMs);

    return () => {
      stopPeek();
      window.clearInterval(timer);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("resize", onResize);
      motionQuery.removeEventListener("change", handleMotionChange);
      onHereRef.current = null;
      onPlaceRef.current = null;
      onPeekRef.current = null;
      player.dispose();
      canvasDraw.dispose();
      playerRef.current = null;
    };
  }, [moveTo, tell, measurePhone]);

  const bubbleOpen = bubble !== null;

  useEffect(() => {
    bubbleVisibleRef.current = bubbleOpen;
    if (bubbleOpen) {
      const player = playerRef.current;
      if (player && (!player.current || player.current.priority === PRIORITY.idle)) {
        player.play("RestPose", { cut: true });
      }
    }
  }, [bubbleOpen]);

  useLayoutEffect(() => {
    if (bubble) setDockContent(bubble);
  }, [bubble]);

  // --- The dock: lean away, wait, then the dock pops up; closing reverses it ---
  useLayoutEffect(() => {
    const id = bubble?.id ?? null;
    const prev = prevTlRef.current;
    const modeNow = measurePhone();
    if (prev.id === id && prev.mode === modeNow) return;
    prevTlRef.current = { id, mode: modeNow };
    const stillNow = stillRef.current;
    stopTucking();

    if (id !== null) {
      const placeChangedWhileOpen =
        prev.id === id &&
        prev.mode !== null &&
        prev.mode !== modeNow &&
        dockContentRef.current !== null;
      if (placeChangedWhileOpen) {
        // The place changed while he is showing this remark: the dock swaps layout and stays up.
        clearSteps();
        arrivedRef.current = true;
        pendingSpeakRef.current = null;
        setDockContent(bubble);
        setDockPhase("open");
        setEdgeHitHidden(modeNow === "edge");
        return;
      }
      if (prev.id !== null && prev.mode === modeNow) {
        // A newer remark replaced the showing one; the dock stays where it is.
        return;
      }
      clearSteps();
      arrivedRef.current = false;
      pendingSpeakRef.current = null;
      setDockContent(bubble);
      if (modeNow === "edge") {
        setEdgeHitHidden(true);
        if (stillNow) {
          duckLean(true);
          setDockPhase("open");
          arrive();
        } else {
          setDockPhase("waiting");
          duckLean(false);
          later(PHONE_TIMES.duck + PHONE_TIMES.nothing, () => setDockPhase("pop"));
        }
      } else if (stillNow) {
        setDockPhase("open");
        arrive();
      } else {
        setDockPhase("pop");
      }
      return;
    }

    if (prev.id === null) {
      if (modeNow === "edge") {
        setEdgeHitHidden(false);
      }
      return;
    }

    clearSteps();
    arrivedRef.current = false;
    pendingSpeakRef.current = null;
    playerRef.current?.play("RestPose", { cut: true });
    keptOpenRef.current = false;
    const hadDock = dockContentRef.current !== null;
    if (!hadDock) {
      if (modeNow === "edge") edgeBack(stillNow);
      return;
    }
    if (stillNow) {
      setDockPhase("closed");
      setDockContent(null);
      if (modeNow === "edge") edgeBack(true);
      return;
    }
    setDockPhase("drop");
    later(PHONE_TIMES.pop, () => {
      setDockPhase("closed");
      setDockContent(null);
      const endMode = measurePhone();
      if (endMode === "edge") {
        later(PHONE_TIMES.back, () => edgeBack(false));
      }
    });
  }, [bubble, mode, measurePhone, clearSteps, later, arrive, duckLean, edgeBack, stopTucking]);

  // --- Fit the field: at least as high as he is, then in 4 px steps until the text fits ---
  useLayoutEffect(() => {
    if (!dockContent) return;
    const field = fieldRef.current;
    if (!field) return;
    let dead = false;
    const fit = () => {
      if (dead) return;
      let h: number = DOCK.minField;
      let fits = false;
      while (!fits) {
        field.style.height = `${h}px`;
        const deficit = field.scrollHeight - field.clientHeight;
        if (deficit <= 0 || h >= DOCK_FIELD_MAX_PX) {
          fits = true;
        } else {
          const next = dockFieldHeight(h + deficit);
          h = next > h ? next : h + DOCK.step;
        }
      }
      setFieldH(h);
    };
    fit();
    const onFonts = () => fit();
    if (typeof document.fonts !== "undefined") {
      document.fonts.addEventListener("loadingdone", onFonts);
      void document.fonts.ready.then(onFonts);
    }
    window.addEventListener("resize", onFonts);
    return () => {
      dead = true;
      if (typeof document.fonts !== "undefined") {
        document.fonts.removeEventListener("loadingdone", onFonts);
      }
      window.removeEventListener("resize", onFonts);
    };
  }, [dockContent, chat, i18n.resolvedLanguage]);

  // --- The dock comes or goes ---
  useLayoutEffect(() => {
    if (dockPhase !== "pop") return;
    const dock = dockRef.current;
    if (!dock) return;
    if (typeof dock.animate !== "function" || stillRef.current) {
      setDockPhase("open");
      arrive();
      return;
    }
    const edge = modeRef.current === "edge";
    const H = dock.offsetHeight;
    const frames: Keyframe[] = edge
      ? [
          { transform: `translateY(${H}px)`, visibility: "visible" },
          {
            transform: `translateY(${-PHONE_TIMES.overshoot}px)`,
            visibility: "visible",
            offset: 0.72,
          },
          { transform: "translateY(0px)", visibility: "visible" },
        ]
      : [
          { transform: `translateY(${H}px)`, visibility: "visible" },
          { transform: "translateY(0px)", visibility: "visible" },
        ];
    const timing = { duration: PHONE_TIMES.pop, easing: "ease-out" };
    const anim = dock.animate(frames, timing);
    animationsRef.current.push(anim);
    const figure = edge ? mainWrapRef.current : null;
    const figureAnim = figure ? figure.animate(frames, timing) : null;
    if (figureAnim) animationsRef.current.push(figureAnim);
    later(PHONE_TIMES.pop, () => {
      setDockPhase("open");
      arrive();
    });
    return () => {
      anim.cancel();
      figureAnim?.cancel();
    };
  }, [dockPhase, arrive, later]);

  useLayoutEffect(() => {
    if (dockPhase !== "drop") return;
    const dock = dockRef.current;
    if (!dock || typeof dock.animate !== "function") return;
    const H = dock.offsetHeight;
    const frames: Keyframe[] = [
      { transform: "translateY(0px)", visibility: "visible" },
      { transform: `translateY(${H}px)`, visibility: "visible" },
    ];
    const timing = { duration: PHONE_TIMES.pop, easing: "ease-in" };
    const anim = dock.animate(frames, timing);
    animationsRef.current.push(anim);
    const figure = modeRef.current === "edge" ? mainWrapRef.current : null;
    const figureAnim = figure ? figure.animate(frames, timing) : null;
    if (figureAnim) animationsRef.current.push(figureAnim);
    return () => {
      anim.cancel();
      figureAnim?.cancel();
    };
  }, [dockPhase]);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dockContent || !dock) {
      setDockH(0);
      return;
    }
    const update = () => setDockH(dock.offsetHeight);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(dock);
    return () => observer.disconnect();
  }, [dockContent]);

  // --- The top window gives way to the open dock, then returns ---
  useLayoutEffect(() => {
    const hold = dockContent !== null && (dockPhase === "pop" || dockPhase === "open");
    const topDef = topId ? openWindows.find((win) => win.id === topId) : undefined;
    const topFull = topDef?.fillHeightOnMobile === true;

    const cancelAnim = (el: HTMLElement) => {
      const raf = windowAnimsRef.current.get(el);
      if (raf !== undefined) {
        cancelAnimationFrame(raf);
        windowAnimsRef.current.delete(el);
      }
    };
    const setHeight = (el: HTMLElement, h: number) => {
      el.style.setProperty("height", `${h}px`, "important");
    };
    const releaseHeight = (el: HTMLElement) => {
      el.style.removeProperty("height");
    };
    const animateCurrent = (
      el: HTMLElement,
      from: number,
      to: number,
      kind: "overshoot" | "in" | "out",
      onDone: () => void,
    ) => {
      cancelAnim(el);
      if (stillRef.current || Math.abs(to - from) < 0.5) {
        if (kind === "out") releaseHeight(el);
        else setHeight(el, to);
        onDone();
        return;
      }
      const started = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - started) / PHONE_TIMES.pop);
        const eased = kind === "out" ? easeInQuad(t) : easeOutQuad(t);
        let h: number;
        if (kind === "overshoot") {
          h =
            eased <= WINDOW_OVERSHOOT_AT
              ? from + (to - PHONE_TIMES.overshoot - from) * (eased / WINDOW_OVERSHOOT_AT)
              : to -
                PHONE_TIMES.overshoot +
                PHONE_TIMES.overshoot * ((eased - WINDOW_OVERSHOOT_AT) / (1 - WINDOW_OVERSHOOT_AT));
        } else {
          h = from + (to - from) * eased;
        }
        if (t < 1) {
          setHeight(el, h);
          windowAnimsRef.current.set(el, requestAnimationFrame(step));
        } else {
          windowAnimsRef.current.delete(el);
          if (kind === "out") releaseHeight(el);
          else setHeight(el, to);
          onDone();
        }
      };
      windowAnimsRef.current.set(el, requestAnimationFrame(step));
    };
    const restore = (meta: WindowHold, instant: boolean) => {
      const el = meta.el;
      cancelAnim(el);
      if (!el.isConnected) {
        releaseHeight(el);
        if (restoringRef.current === meta) restoringRef.current = null;
        return;
      }
      const rect = el.getBoundingClientRect();
      const natural = meta.full ? window.innerHeight - rect.top : meta.naturalHeight;
      restoringRef.current = meta;
      if (instant || stillRef.current) {
        releaseHeight(el);
        if (restoringRef.current === meta) restoringRef.current = null;
        return;
      }
      animateCurrent(el, rect.height, natural, "out", () => {
        if (restoringRef.current === meta) restoringRef.current = null;
      });
    };
    const sync = () => {
      const wantEl = topId
        ? document.querySelector<HTMLElement>('[data-desktop-window="' + CSS.escape(topId) + '"]')
        : null;
      let want: { el: HTMLElement; full: boolean } | null = null;
      if (hold && wantEl) {
        const r = wantEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) want = { el: wantEl, full: topFull };
      }
      if (!want) {
        const current = constrainedRef.current;
        if (current) {
          constrainedRef.current = null;
          restore(current, false);
        }
        return;
      }
      let existing = constrainedRef.current?.el === want.el ? constrainedRef.current : null;
      if (existing && existing.full !== want.full) existing = null;
      const restoring = restoringRef.current?.el === want.el ? restoringRef.current : null;
      if (restoring) {
        cancelAnim(restoring.el);
        restoringRef.current = null;
        existing = restoring;
      }
      const previous = constrainedRef.current;
      if (previous && previous.el !== want.el) {
        constrainedRef.current = null;
        restore(previous, false);
      }
      const dockEl = dockRef.current;
      const rect = want.el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const top = rect.top;
      const naturalHeight = want.full
        ? viewportH - top
        : existing
          ? existing.naturalHeight
          : rect.height;
      const safeBottom = dockEl
        ? Number.parseFloat(window.getComputedStyle(dockEl).paddingBottom) || 0
        : 0;
      const measuredDock = dockEl ? dockEl.offsetHeight : 0;
      const room = windowRoom({
        viewportH,
        top,
        safeBottom,
        dockH: measuredDock > 0 ? measuredDock : null,
        full: want.full,
      });
      const target = want.full ? room : Math.min(naturalHeight, room);
      const from = rect.height;
      const meta = { el: want.el, full: want.full, naturalHeight };
      if (!want.full && target >= naturalHeight - 0.5) {
        if (existing) {
          cancelAnim(want.el);
          constrainedRef.current = meta;
          animateCurrent(want.el, from, naturalHeight, "in", () => {
            releaseHeight(want.el);
            if (constrainedRef.current?.el === want.el) constrainedRef.current = null;
          });
        }
        return;
      }
      cancelAnim(want.el);
      constrainedRef.current = meta;
      const overshoot = want.full && dockPhase === "pop";
      animateCurrent(want.el, from, target, overshoot ? "overshoot" : "in", () => {});
    };
    sync();
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("resize", sync);
    };
  }, [dockContent, dockPhase, topId, openWindows, mode, dockH]);

  useEffect(() => {
    return () => releaseHeldWindows(constrainedRef, restoringRef, windowAnimsRef);
  }, []);

  // --- The leaning sprite: pre-tilted on a canvas at screen resolution ---
  useLayoutEffect(() => {
    if (mode !== "edge") return;
    const canvas = leanRef.current;
    if (!canvas) return;
    const setSize = () => {
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      dprRef.current = dpr;
      canvas.width = Math.ceil(LEAN_BOX_W * dpr);
      canvas.height = Math.ceil(LEAN_BOX_H * dpr);
    };
    setSize();
    const startPose =
      dockContentRef.current !== null
        ? leanPose("away")
        : leanPose(tuckingRef.current ? "tucked" : "out");
    tuckProgressRef.current = dockContentRef.current !== null ? 0 : tuckingRef.current ? 1 : 0;
    angleRef.current = startPose.angle;
    cellRef.current = 0;
    canvas.style.transition = "none";
    canvas.style.transform = `translate(${startPose.x}px, ${startPose.y}px)`;
    drawLeanAt(startPose.angle, 0);
    const img = new Image();
    img.src = "/clippy/lean.png";
    img.onload = () => {
      if (leanRef.current !== canvas) return;
      drawLeanAt(angleRef.current, cellRef.current);
    };
    leanImgRef.current = img;
    const onResize = () => {
      setSize();
      drawLeanAt(angleRef.current, cellRef.current);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (leanImgRef.current === img) leanImgRef.current = null;
    };
  }, [mode, drawLeanAt]);

  const leaning =
    mode === "edge" &&
    bubble === null &&
    dockPhase === "closed" &&
    !edgeHitHidden &&
    scene === "present";

  useLayoutEffect(() => {
    if (!leaning) return;
    const target = tucking ? 1 : 0;
    cancelAnimationFrame(tuckRafRef.current);
    if (stillRef.current) {
      tuckProgressRef.current = target;
      applyTuck(target);
      return;
    }
    const from = tuckProgressRef.current;
    if (from === target) return;
    const started = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - started) / LEAN_ANIM_MS);
      const ease = 1 - (1 - p) * (1 - p);
      const value = from + (target - from) * ease;
      tuckProgressRef.current = value;
      applyTuck(value);
      if (p < 1) tuckRafRef.current = requestAnimationFrame(step);
    };
    tuckRafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(tuckRafRef.current);
  }, [leaning, tucking, still, applyTuck]);

  const lookActive =
    mode === "edge" &&
    bubble === null &&
    dockPhase === "closed" &&
    scene === "present" &&
    !still &&
    !edgeHitHidden &&
    !raining;

  const tuckActive =
    mode === "edge" &&
    scene === "present" &&
    bubble === null &&
    dockContent === null &&
    dockPhase === "closed" &&
    !edgeHitHidden;

  useLayoutEffect(() => {
    tuckActiveRef.current = tuckActive;
  }, [tuckActive]);

  useEffect(() => {
    onResumeScrollRef.current = () => {
      if (topIdRef.current !== "resume") return;
      scrollActivity();
    };
    return () => {
      onResumeScrollRef.current = null;
    };
  }, [scrollActivity]);

  // --- He tucks in at the edge while the top window scrolls or its text is selected ---
  useEffect(() => {
    if (!tuckActive) {
      stopTucking();
      return;
    }
    const topEl = topId
      ? document.querySelector<HTMLElement>('[data-desktop-window="' + CSS.escape(topId) + '"]')
      : null;
    if (!topEl) {
      stopTucking();
      return;
    }
    const onDocumentScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!topEl.contains(target)) return;
      if (rootRef.current?.contains(target)) return;
      scrollActivity();
    };
    const onSelectionChange = () => {
      const selection = document.getSelection();
      let on = false;
      if (selection && !selection.isCollapsed && selection.anchorNode && selection.focusNode) {
        const inside = (node: Node | null) => {
          const el = nodeElement(node);
          if (!el || !topEl.contains(el)) return false;
          return !rootRef.current?.contains(el);
        };
        on = inside(selection.anchorNode) && inside(selection.focusNode);
      }
      selectionActivity(on);
    };
    document.addEventListener("scroll", onDocumentScroll, { capture: true, passive: true });
    document.addEventListener("selectionchange", onSelectionChange);

    type FrameRecord = {
      frame: HTMLIFrameElement;
      doc: Document | null;
      onLoad: () => void;
      onScroll: () => void;
    };
    const frames = new Map<HTMLIFrameElement, FrameRecord>();
    const detachFrame = (frame: HTMLIFrameElement) => {
      const record = frames.get(frame);
      if (!record) return;
      frame.removeEventListener("load", record.onLoad);
      if (record.doc) record.doc.removeEventListener("scroll", record.onScroll, true);
      frames.delete(frame);
    };
    const scanFrames = () => {
      for (const frame of [...frames.keys()]) {
        if (!frame.isConnected || !topEl.contains(frame)) detachFrame(frame);
      }
      for (const frame of topEl.querySelectorAll("iframe")) {
        let doc: Document | null = null;
        try {
          doc = frame.contentDocument;
        } catch {
          doc = null;
        }
        const existing = frames.get(frame);
        if (existing && existing.doc === doc) continue;
        if (existing) detachFrame(frame);
        const onScroll = () => scrollActivity();
        const onLoad = () => scanFrames();
        frame.addEventListener("load", onLoad);
        if (doc) doc.addEventListener("scroll", onScroll, { capture: true, passive: true });
        frames.set(frame, { frame, doc, onLoad, onScroll });
      }
    };
    scanFrames();
    const observer =
      typeof MutationObserver === "undefined" ? null : new MutationObserver(scanFrames);
    observer?.observe(topEl, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("scroll", onDocumentScroll, { capture: true });
      document.removeEventListener("selectionchange", onSelectionChange);
      observer?.disconnect();
      for (const frame of [...frames.keys()]) detachFrame(frame);
      stopTucking();
    };
  }, [tuckActive, topId, openWindowIds, scrollActivity, selectionActivity, stopTucking]);

  useEffect(() => {
    if (!lookActive) {
      cellRef.current = 0;
      if (mode === "edge") drawLeanAt(angleRef.current, 0);
      return;
    }
    let step = 0;
    let timer = 0;
    const next = () => {
      const [cell, ms] = LEAN_LOOKS[step % LEAN_LOOKS.length];
      cellRef.current = cell;
      drawLeanAt(angleRef.current, cell);
      step += 1;
      timer = window.setTimeout(next, ms);
    };
    next();
    return () => window.clearTimeout(timer);
  }, [lookActive, mode, drawLeanAt]);

  // --- Carrying him: mouse, pen or touch, only while standing and no dock is open ---
  const liftHim = () => {
    if (modeRef.current === "edge" || bubbleVisibleRef.current) return false;
    const player = playerRef.current;
    if (!player || !canLift(player.away, player.current?.name)) return false;
    carryInfoRef.current = {
      since: performance.now(),
      wasHome: !visitorPlaceRef.current,
      asked: false,
    };
    carryRef.current = true;
    setCarrying(true);
    if (walkingRef.current) {
      walkingRef.current = false;
      setWalking(false);
    }
    player.pose("GetAttention", 7);
    tell({ type: "lift" });
    return true;
  };

  const dropHim = () => {
    const info = carryInfoRef.current;
    if (!info) return;
    carryInfoRef.current = null;
    carryRef.current = false;
    setCarrying(false);
    playerRef.current?.unpose();
    const at = spotRef.current;
    const place = droppedPlace(at);
    const home = dropIsHome(at, info.wasHome);
    visitorPlaceRef.current = home ? null : place;
    tell({
      type: "drop",
      place,
      seconds: Math.round((performance.now() - info.since) / 1000),
      home,
    });
    justCarriedRef.current = true;
    window.setTimeout(() => {
      justCarriedRef.current = false;
    }, 0);
  };

  const clickHim = (target: Element) => {
    const player = playerRef.current;
    if (
      bubbleOpen ||
      !player ||
      player.away ||
      (player.current && [...GONE, ...COMES].includes(player.current.name))
    ) {
      return;
    }
    playButtonSoundFor(target);
    click();
  };

  const handlePointerEnter = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isMousePointer(event.pointerType)) return;
    handRef.current = newHand(performance.now(), event.clientX, event.clientY);
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isMousePointer(event.pointerType) || !handRef.current.on) return;
    handRef.current = { ...handRef.current, on: false, done: true };
    tell({ type: "unhand" });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0 || carryRef.current || pressRef.current) {
      return;
    }
    handRef.current = { ...handRef.current, done: true };
    pressRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
      from: { ...spotRef.current },
    };
    pressingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const press = pressRef.current;
    if (press && event.pointerId === press.id) {
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (!carryRef.current) {
        // The events' own times: a busy page hands them over late.
        const held = event.timeStamp - press.at;
        if (!isDrag(event.pointerType, Math.hypot(dx, dy), held)) return;
        if (!liftHim()) return;
      }
      moveTo(dragPlace(press.from, dx, dy, stageOf()), false);
      return;
    }
    if (!isMousePointer(event.pointerType)) return;
    const result = strokeHand(
      handRef.current,
      performance.now(),
      event.clientX,
      event.clientY,
      bubbleVisibleRef.current,
    );
    handRef.current = result.hand;
    if (result.pet) tell({ type: "pet" });
  };

  const letGo = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const press = pressRef.current;
    if (!press || event.pointerId !== press.id) return;
    pressRef.current = null;
    pressingRef.current = false;
    if (carryRef.current) {
      dropHim();
    } else if (event.pointerType === "touch" && event.type === "pointerup") {
      // A browser may send no click after a finger that moved a little, so the tap counts here.
      tappedAtRef.current = event.timeStamp;
      clickHim(event.currentTarget);
    }
  };

  const handleClick = (
    event: ReactMouseEvent<HTMLCanvasElement> | KeyboardEvent<HTMLCanvasElement>,
  ) => {
    if (justCarriedRef.current) return;
    // The click that follows a tap which was already answered.
    if (event.type === "click" && event.timeStamp - tappedAtRef.current < 700) return;
    clickHim(event.currentTarget);
  };

  const handleHitPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || hitPressRef.current) return;
    hitPressRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleHitPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const press = hitPressRef.current;
    if (!press || press.id !== event.pointerId) return;
    hitPressRef.current = null;
    if (event.type !== "pointerup") return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (isDrag(event.pointerType, Math.hypot(dx, dy), event.timeStamp - press.at)) return;
    if (event.pointerType === "touch") {
      tappedAtRef.current = event.timeStamp;
      clickHim(event.currentTarget);
    }
  };

  const handleHitPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (hitPressRef.current?.id === event.pointerId) hitPressRef.current = null;
  };

  const handleHitClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.timeStamp - tappedAtRef.current < 700) return;
    clickHim(event.currentTarget);
  };

  const handleHitKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    clickHim(event.currentTarget);
  };

  const keepRemarkOpen = () => {
    keptOpenRef.current = true;
    readingCtlRef.current?.pause();
  };

  const pauseReading = () => {
    readingCtlRef.current?.pause();
  };

  const resumeReading = () => {
    if (!keptOpenRef.current) readingCtlRef.current?.start();
  };

  useEffect(() => {
    keptOpenRef.current = false;
  }, [dockContent?.id]);

  useEffect(() => {
    if (dockContent !== null) return;
    composerFocusedRef.current = false;
    setKeyboardLift(0);
  }, [dockContent]);

  useEffect(() => {
    if (!chat.active) return;
    keptOpenRef.current = true;
    readingCtlRef.current?.pause();
  }, [chat.active]);

  const handleFieldFocus = () => {
    composerFocusedRef.current = true;
    updateKeyboardLift();
    chatActions.onFocus();
    keepRemarkOpen();
  };

  const handleFieldBlur = () => {
    composerFocusedRef.current = false;
    updateKeyboardLift();
  };

  const closeChat = () => {
    composerFocusedRef.current = false;
    setKeyboardLift(0);
    chatActions.onClose();
    canvasRef.current?.focus();
  };

  const dockFigureShown =
    mode === "edge" &&
    dockContent !== null &&
    (dockPhase === "pop" || dockPhase === "open" || dockPhase === "drop");
  const dockOn = dockPhase === "pop" || dockPhase === "open" || dockPhase === "drop";
  const hitShown =
    mode === "edge" &&
    edgeLayout.hit !== null &&
    !edgeHitHidden &&
    bubble === null &&
    dockContent === null &&
    dockPhase === "closed" &&
    (scene === "present" || raining);

  const layerStyle = {
    "--clippy-phone-dock-h": `${dockH}px`,
    "--clippy-phone-keyboard": `${keyboardLift}px`,
    zIndex: aboveWindowsZIndex(openWindows.length),
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={styles.layer}
      style={layerStyle}
      data-desktop-dance-protect=""
      data-clippy-phone-mode={mode}
      data-clippy-phone-open={dockContent !== null ? "true" : "false"}
      data-clippy-phone-dock-h={dockH}
    >
      <div
        ref={mainWrapRef}
        className={clsx(
          styles.figure,
          dockFigureShown && styles.figureDock,
          mode === "edge" && !dockFigureShown && scene !== "ride" && styles.figureHidden,
          mode === "stand" && walking && styles.walks,
          mode === "stand" && carrying && styles.carried,
        )}
        style={
          mode === "stand"
            ? { right: spot.right, bottom: spot.bottom }
            : dockFigureShown
              ? undefined
              : {
                  // While leaning silently the hidden figure sits at the lean anchor, centred on
                  // the right edge, so rain's upright shelter art rises from the same spot.
                  right: scene === "ride" && !raining ? 0 : LEAN.edge - frame[0] / 2,
                  top: Math.round(edgeLayout.cy - frame[1] / 2),
                }
        }
      >
        <canvas
          ref={canvasRef}
          className={styles.clippy}
          width={frame[0]}
          height={frame[1]}
          title="Clippy"
          role="button"
          tabIndex={0}
          aria-label={t("clippy.canvasLabel")}
          onClick={handleClick}
          onKeyDown={(event) => {
            if (event.repeat || (event.key !== "Enter" && event.key !== " ")) {
              return;
            }
            event.preventDefault();
            handleClick(event);
          }}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
          onDragStart={(event) => event.preventDefault()}
        />
      </div>

      {mode === "edge" && (
        <canvas
          ref={leanRef}
          className={clsx(styles.lean, (scene !== "present" || raining) && styles.leanHidden)}
          aria-hidden="true"
          style={{
            left: edgeLayout.w - LEAN.edge + LEAN_BOX.left,
            top: edgeLayout.cy + LEAN_BOX.top,
            width: LEAN_BOX_W,
            height: LEAN_BOX_H,
          }}
        />
      )}

      {hitShown && edgeLayout.hit && (
        <div
          className={styles.hit}
          role="button"
          tabIndex={0}
          aria-label={t("clippy.canvasLabel")}
          style={{
            left: edgeLayout.hit.x,
            top: edgeLayout.hit.y,
            width: edgeLayout.hit.w,
            height: edgeLayout.hit.h,
          }}
          onPointerDown={handleHitPointerDown}
          onPointerUp={handleHitPointerUp}
          onPointerCancel={handleHitPointerCancel}
          onLostPointerCapture={handleHitPointerCancel}
          onClick={handleHitClick}
          onKeyDown={handleHitKey}
          onDragStart={(event) => event.preventDefault()}
        />
      )}

      {dockContent && (
        <Frame
          ref={dockRef}
          variant="raised"
          className={clsx(
            styles.dock,
            mode === "edge" ? styles.dockEdge : styles.dockBeside,
            dockOn && styles.dockOn,
          )}
          style={{ "--dock-figure-width": `${DOCK.figureWidth}px` } as CSSProperties}
        >
          {mode === "edge" && <div className={styles.figureSlot} aria-hidden="true" />}
          <Frame
            ref={fieldRef}
            variant="well"
            className={styles.field}
            style={{ height: fieldH }}
            onClick={keepRemarkOpen}
            onPointerEnter={pauseReading}
            onPointerLeave={resumeReading}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              closeChat();
            }}
          >
            <DockReading
              key={dockContent.id}
              text={dockContent.text}
              onRead={dockContent.onRead}
              controlsRef={readingCtlRef}
            />
            <ClippyDialog
              text={dockContent.text}
              fromClick={dockContent.fromClick}
              followLabelKey={dockContent.followLabelKey}
              onFollow={dockContent.onFollow}
              onSendAway={dockContent.onSendAway}
              onDismiss={dockContent.onDismiss}
              chat={chat}
              draft={draft}
              actions={chatActions}
              onFocus={handleFieldFocus}
              onBlur={handleFieldBlur}
              onClose={closeChat}
              textClassName={styles.dockText}
              actionsClassName={styles.dockActions}
            />
          </Frame>
        </Frame>
      )}
    </div>
  );
}
