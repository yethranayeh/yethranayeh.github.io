// https://codepen.io/Jemimaabu/pen/BaOLPby
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";

import { playButtonSoundFor } from "@/utils/interactionSounds";
import { windowsAtom } from "@/stores/window.atom";

import { ClippyBubble } from "./ClippyBubble";
import { animations, frame, sheets } from "./frameData";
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
  besideBubbleWidth,
  bubbleBox,
  chooseBubbleSide,
  clampPlace,
  dragPlace,
  dropIsHome,
  droppedPlace,
  peekSide,
  rectOfPlace,
  smallBubble,
  smallBubbleMaxHeight,
  smallBubbleWidth,
} from "./place";
import type { BubbleSide, Place } from "./place";
import type { ClippySet } from "./player";
import { ClippyPlayer, COMES, GONE, PRIORITY, createCanvasDraw, createSheetImages } from "./player";
import { clippyRoofAtom, setRainClippyControl } from "./rainControl";
import { useClippy } from "./useClippy";
import styles from "./Clippy.module.scss";

const idleCheckMs = 250;

const clippySet: ClippySet = { frame, sheets, animations };

interface MainBox {
  stage: Rect;
  left: number;
  top: number;
}

// The stage is the desktop area below the navbar ([data-desktop-icons]) in main-local
// coordinates. Clippy is positioned inside <main>, and window rects are converted to the same
// main-local coordinates by subtracting main's top-left corner.
function mainBox(): MainBox {
  const main = document.querySelector("main");
  if (!main) {
    return {
      stage: { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight },
      left: 0,
      top: 0,
    };
  }
  const r = main.getBoundingClientRect();
  const grid = document.querySelector<HTMLElement>("[data-desktop-icons]");
  if (!grid) {
    return { stage: { x: 0, y: 0, w: r.width, h: r.height }, left: r.left, top: r.top };
  }
  const g = grid.getBoundingClientRect();
  return {
    stage: { x: g.left - r.left, y: g.top - r.top, w: g.width, h: g.height },
    left: r.left,
    top: r.top,
  };
}

function stageOf(): Rect {
  return mainBox().stage;
}

function windowsOnStage(box: MainBox): Rect[] {
  const rects: Rect[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-desktop-window]")) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    rects.push({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
  }
  return rects;
}

const OFF_HAND: Hand = { on: false, done: true, since: 0, x: 0, y: 0, way: 0, dir: 0, turns: 0 };

interface BubbleLayout {
  left: number;
  top: number;
  width: number;
  tail: number;
  side: BubbleSide;
  small: boolean;
  maxHeight: number | null;
}

export function Clippy() {
  const { t } = useTranslation("content");
  const openWindows = useAtomValue(windowsAtom);
  const openWindowIds = useMemo(() => openWindows.map((w) => w.id), [openWindows]);
  const roof = useAtomValue(clippyRoofAtom);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<ClippyPlayer | null>(null);
  const onHereRef = useRef<(() => void) | null>(null);
  const bubbleVisibleRef = useRef(false);
  const carryRef = useRef(false);
  const onPlaceRef = useRef<((place: Place | null) => void) | null>(null);
  const onPeekRef = useRef<((then: () => void) => boolean) | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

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
  const tappedAtRef = useRef(-Infinity);
  const pressingRef = useRef(false);
  const justCarriedRef = useRef(false);
  const handRef = useRef<Hand>({ ...OFF_HAND });
  const [bubbleLayout, setBubbleLayout] = useState<BubbleLayout | null>(null);
  const [layoutTick, setLayoutTick] = useState(0);

  const lastActivityRef = useRef(0);
  const pointerTravelRef = useRef(0);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const openedSinceGlanceRef = useRef<string[]>([]);
  const previousWindowIdsRef = useRef<string[] | null>(null);

  const moveTo = useCallback((next: Place, walk: boolean) => {
    const prev = spotRef.current;
    if (prev.right === next.right && prev.bottom === next.bottom) return;
    spotRef.current = next;
    walkingRef.current = walk;
    setWalking(walk);
    setSpot(next);
  }, []);

  const { bubble, click, tell } = useClippy({
    playerRef,
    canvasRef,
    onHereRef,
    carryRef,
    onPlaceRef,
    onPeekRef,
  });

  useEffect(() => {
    setRainClippyControl({
      play(name, options) {
        playerRef.current?.play(name, options);
      },
      say(moment) {
        tell({ type: "rain", moment });
      },
      said() {
        return bubbleRef.current?.querySelector('[role="status"]')?.textContent ?? "";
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
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const sheetImages = createSheetImages(clippySet, (sheet) => `/clippy/${sheet}.webp`);
    const canvasDraw = createCanvasDraw(canvas, clippySet, sheetImages);
    const player = new ClippyPlayer({
      draw: canvasDraw.draw,
      set: clippySet,
      sheets: sheetImages,
      away: true,
    });
    playerRef.current = player;
    lastActivityRef.current = performance.now();
    if (motionQuery.matches) {
      player.setStill(true);
    }

    // --- Where he stands: the saved place from his brain, or his corner ---
    onPlaceRef.current = (place) => {
      visitorPlaceRef.current = place;
      moveTo(clampPlace(place ?? HOME, stageOf()), false);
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
      if (
        motionQuery.matches ||
        typeof HTMLCanvasElement.prototype.animate !== "function"
      ) {
        then();
        return true;
      }
      const main = document.querySelector("main");
      if (!main) return false;
      const side = peekSide(spotRef.current, stageOf());
      const name = side === "left" ? "LookRight" : "LookLeft";
      const canvas = document.createElement("canvas");
      canvas.width = frame[0];
      canvas.height = frame[1];
      canvas.className = styles.peek;
      canvas.style.bottom = `${spotRef.current.bottom}px`;
      canvas.style[side === "left" ? "left" : "right"] = "0";
      peekCanvas = canvas;
      sheetImages.load(name, (there) => {
        if (peekCanvas !== canvas) return;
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
        const draw = createCanvasDraw(canvas, clippySet, sheetImages);
        draw.draw(name, frames[look].cell);
        draw.dispose();
        main.append(canvas);
        const out = side === "left" ? -frame[0] : frame[0];
        const held = side === "left" ? -30 : 34;
        const anim = canvas.animate(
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
            canvas.remove();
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

    let layoutSig = "";
    let lastStageSig = "";

    const tick = () => {
      const now = performance.now();

      // --- Where the windows are: he steps aside only from his corner, and keeps a visitor's place ---
      const box = mainBox();
      const stage = box.stage;
      const rects = windowsOnStage(box);
      const stageSig = `${Math.round(stage.w)}x${Math.round(stage.h)}`;
      const sig =
        stageSig +
        "|" +
        rects
          .map((r) => `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`)
          .join(";");
      if (sig !== layoutSig) {
        if (stageSig !== lastStageSig) {
          lastStageSig = stageSig;
          setLayoutTick((v) => v + 1);
        }
        layoutSig = sig;
        if (!carryRef.current) {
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

      if (motionQuery.matches || document.hidden || bubbleVisibleRef.current) return;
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
      motionQuery.removeEventListener("change", handleMotionChange);
      onHereRef.current = null;
      onPlaceRef.current = null;
      onPeekRef.current = null;
      player.dispose();
      canvasDraw.dispose();
      playerRef.current = null;
    };
  }, [moveTo, tell]);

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

  // --- The bubble: above if it fits, else below, else beside him; on a phone it is wide and low ---
  useLayoutEffect(() => {
    if (!bubble) return;
    const el = bubbleRef.current;
    if (!el) return;
    const { stage } = mainBox();
    const small = smallBubble(stage);
    // The small layout changes the bubble's height, so it must be on before measuring.
    if (small) el.dataset.small = "true";
    else delete el.dataset.small;
    el.style.maxHeight = small ? `${smallBubbleMaxHeight(stage)}px` : "";
    el.style.width = small ? `${smallBubbleWidth(stage)}px` : "";
    const naturalWidth = el.offsetWidth;
    let height = el.offsetHeight;
    const side = chooseBubbleSide(spotRef.current, stage, height);
    let width = naturalWidth;
    if (side === "left" || side === "right") {
      width = besideBubbleWidth(spotRef.current, stage, side, naturalWidth);
      el.style.width = `${width}px`;
      height = el.offsetHeight;
    }
    const box = bubbleBox({ spot: spotRef.current, stage, side, width, height });
    const himRect = rectOfPlace(spotRef.current, stage);
    setBubbleLayout({
      left: box.left - himRect.x,
      top: box.top - himRect.y,
      width: box.width,
      tail: box.tail,
      side: box.side,
      small,
      maxHeight: small ? smallBubbleMaxHeight(stage) : null,
    });
  }, [bubble, spot, layoutTick]);

  // --- Carrying him: mouse, pen or touch. A click stays a click ---
  const liftHim = () => {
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
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      carryRef.current ||
      pressRef.current
    ) {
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
    event: MouseEvent<HTMLCanvasElement> | KeyboardEvent<HTMLCanvasElement>,
  ) => {
    if (justCarriedRef.current) return;
    // The click that follows a tap which was already answered.
    if (event.type === "click" && event.timeStamp - tappedAtRef.current < 700) return;
    clickHim(event.currentTarget);
  };

  const clickHim = (canvas: HTMLCanvasElement) => {
    const player = playerRef.current;
    if (
      bubbleOpen ||
      !player ||
      player.away ||
      (player.current && [...GONE, ...COMES].includes(player.current.name))
    ) {
      return;
    }
    playButtonSoundFor(canvas);
    click();
  };

  const bubbleStyle: CSSProperties | undefined = bubbleLayout
    ? ({
        left: bubbleLayout.left,
        top: bubbleLayout.top - roof,
        width: bubbleLayout.width,
        maxHeight: bubbleLayout.maxHeight ?? undefined,
        "--tail": `${bubbleLayout.tail}px`,
      } as CSSProperties)
    : undefined;

  return (
    <div
      className={clsx(styles.container, walking && styles.walks, carrying && styles.carried)}
      style={{ right: spot.right, bottom: spot.bottom }}
      data-desktop-dance-protect=""
    >
      {bubble && (
        <ClippyBubble
          key={bubble.id}
          boxRef={bubbleRef}
          side={bubbleLayout?.side}
          small={bubbleLayout?.small ?? false}
          style={bubbleStyle}
          text={bubble.text}
          followLabelKey={bubble.followLabelKey}
          onFollow={bubble.onFollow}
          onDismiss={bubble.onDismiss}
          onSendAway={bubble.onSendAway}
          onRead={bubble.onRead}
        />
      )}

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
  );
}
