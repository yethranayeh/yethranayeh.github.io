// https://codepen.io/Jemimaabu/pen/BaOLPby
// TODO: Add easter eggs: hidden interactions (e.g. rapid clicks, secret combos) trigger surprise animations or hidden content
// TODO: Add mini game: click Clippy to play a tiny game (coin flip, guess the number, rock-paper-scissors)
import type { KeyboardEvent, MouseEvent } from "react";

import { useEffect, useMemo, useRef } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";

import { playButtonSoundFor } from "@/utils/interactionSounds";
import { windowsAtom } from "@/stores/window.atom";

import { ClippyBubble } from "./ClippyBubble";
import { animations, frame, sheets } from "./frameData";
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
import type { ClippySet } from "./player";
import { ClippyPlayer, COMES, GONE, PRIORITY, createCanvasDraw, createSheetImages } from "./player";
import { useClippy } from "./useClippy";
import styles from "./Clippy.module.scss";

const idleCheckMs = 250;
const pointerRestMs = 5_000;

const clippySet: ClippySet = { frame, sheets, animations };

export function Clippy() {
  const { t } = useTranslation("content");
  const openWindows = useAtomValue(windowsAtom);
  const openWindowIds = useMemo(() => openWindows.map((w) => w.id), [openWindows]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<ClippyPlayer | null>(null);
  const onHereRef = useRef<(() => void) | null>(null);
  const bubbleVisibleRef = useRef(false);

  const lastActivityRef = useRef(0);
  const pointerTravelRef = useRef(0);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const openedSinceGlanceRef = useRef<string[]>([]);
  const previousWindowIdsRef = useRef<string[] | null>(null);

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

    let hand = { on: false, done: true, since: 0 };
    const handlePointerEnter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        hand = { on: true, done: false, since: performance.now() };
      }
    };
    const handlePointerLeave = () => {
      if (hand.on) {
        hand = { on: false, done: true, since: hand.since };
      }
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (hand.on && !hand.done && event.pointerType === "mouse") {
        hand.since = performance.now();
      }
    };
    canvas.addEventListener("pointerenter", handlePointerEnter);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    canvas.addEventListener("pointermove", handlePointerMove);

    const tick = () => {
      const now = performance.now();
      if (
        hand.on &&
        !hand.done &&
        !bubbleVisibleRef.current &&
        !player.away &&
        now - hand.since >= pointerRestMs
      ) {
        hand.done = true;
        player.play("LookUpLeft", { cut: true });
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
      window.clearInterval(timer);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      canvas.removeEventListener("pointerenter", handlePointerEnter);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("pointermove", handlePointerMove);
      motionQuery.removeEventListener("change", handleMotionChange);
      onHereRef.current = null;
      player.dispose();
      canvasDraw.dispose();
      playerRef.current = null;
    };
  }, []);

  const { bubble, click } = useClippy({ playerRef, canvasRef, onHereRef });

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

  const handleClick = (
    event: MouseEvent<HTMLCanvasElement> | KeyboardEvent<HTMLCanvasElement>,
  ) => {
    const player = playerRef.current;
    if (
      bubbleOpen ||
      !player ||
      player.away ||
      (player.current && [...GONE, ...COMES].includes(player.current.name))
    ) {
      return;
    }
    playButtonSoundFor(event.currentTarget);
    click();
  };

  return (
    <div className={styles.container} data-desktop-dance-protect="">
      {bubble && (
        <ClippyBubble
          key={bubble.id}
          text={bubble.text}
          followLabelKey={bubble.followLabelKey}
          onFollow={bubble.onFollow}
          onDismiss={bubble.onDismiss}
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
      />
    </div>
  );
}
