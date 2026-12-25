// https://codepen.io/Jemimaabu/pen/BaOLPby
// TODO: Add easter eggs: hidden interactions (e.g. rapid clicks, secret combos) trigger surprise animations or hidden content
// TODO: Add mini game: click Clippy to play a tiny game (coin flip, guess the number, rock-paper-scissors)
import type { KeyboardEvent, MouseEvent } from "react";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue, useStore } from "jotai";
import { useTranslation } from "react-i18next";

import { addWindowAtom, windowsAtom } from "@/stores/window.atom";
import { tips } from "@/config/clippyTips";
import { useIsMobile } from "@/hooks/useIsMobile";
import { playButtonSoundFor } from "@/utils/interactionSounds";

import { ClippyBubble } from "./ClippyBubble";
import { animations, frame, sheets } from "./frameData";
import type { ClippySet } from "./player";
import { ClippyPlayer, COMES, GONE, PRIORITY, createCanvasDraw, createSheetImages } from "./player";
import styles from "./Clippy.module.scss";

const idleThresholdMs = 30_000;
const factAutoDismissMs = 6000;
// TODO: Replace this global cooldown with a queue-based tip system (FIFO) where
// tips enqueue themselves when their conditions are met, allowing natural pacing
// and context-aware scheduling without arbitrary delays.
const minIntervalBetweenTipsMs = 5_000;
const idleCheckMs = 250;
const firstIdleMs = 12_000;
const minIdleGapMs = 10_000;
const randomIdleGapMs = 15_000;
const idleAtMostMs = 14_000;
const pointerRestMs = 5_000;
const nightStartHour = 22;
const morningHour = 6;

const IDLE_DAY = [
  "IdleFingerTap",
  "IdleHeadScratch",
  "IdleEyeBrowRaise",
  "IdleSideToSide",
  "Idle1_1",
  "IdleAtom",
  "IdleRopePile",
  "LookLeft",
  "LookUpLeft",
  "LookUp",
  "LookDown",
];
const IDLE_NIGHT = ["IdleSnooze", "IdleSnooze", "IdleSideToSide", "IdleHeadScratch", "LookLeft"];

const clippySet: ClippySet = { frame, sheets, animations };

function pick(list: string[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function Clippy() {
  const { t } = useTranslation("content");
  const isMobile = useIsMobile();
  const store = useStore();
  const openWindows = useAtomValue(windowsAtom);
  const openWindowIds = useMemo(() => openWindows.map((w) => w.id), [openWindows]);

  const [isIdle, setIsIdle] = useState(false);
  const [lastShownTimes, setLastShownTimes] = useState<Map<string, number>>(new Map());
  const [activeTipId, setActiveTipId] = useState<string | null>(null);
  const [activeFact, setActiveFact] = useState<string | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<ClippyPlayer | null>(null);
  const bubbleVisibleRef = useRef(false);

  const clickCountRef = useRef(0);
  const shownFactsRef = useRef<Set<number>>(new Set());
  const lastDismissTimeRef = useRef(0);

  const isBubbleVisible = activeTipId !== null || activeFact !== null;

  const facts = useMemo(() => t("clippy.facts", { returnObjects: true }) as string[], [t]);

  const resetIdleTimer = useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => setIsIdle(true), idleThresholdMs);
  }, []);

  useEffect(() => {
    resetIdleTimer();
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, resetIdleTimer, { passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, resetIdleTimer));
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
      }
    };
  }, [resetIdleTimer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const still = motionQuery.matches;

    const sheetImages = createSheetImages(clippySet, (sheet) => `/clippy/${sheet}.webp`);
    const canvasDraw = createCanvasDraw(canvas, clippySet, sheetImages);
    const player = new ClippyPlayer({
      draw: canvasDraw.draw,
      set: clippySet,
      sheets: sheetImages,
      away: false,
    });
    playerRef.current = player;

    if (still) {
      player.setStill(true);
    } else {
      player.play("Greeting", { priority: PRIORITY.ride, atMost: Infinity });
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      player.setStill(event.matches);
    };
    motionQuery.addEventListener("change", handleMotionChange);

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

    let nextIdle = performance.now() + firstIdleMs;
    const tick = () => {
      const now = performance.now();
      if (now >= nextIdle) {
        nextIdle = now + minIdleGapMs + Math.random() * randomIdleGapMs;
        if (!motionQuery.matches && !document.hidden && !bubbleVisibleRef.current) {
          const hour = new Date().getHours();
          player.play(pick(hour >= nightStartHour || hour < morningHour ? IDLE_NIGHT : IDLE_DAY), {
            priority: PRIORITY.idle,
            atMost: idleAtMostMs,
          });
        }
      }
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
    };
    const timer = window.setInterval(tick, idleCheckMs);

    return () => {
      window.clearInterval(timer);
      canvas.removeEventListener("pointerenter", handlePointerEnter);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("pointermove", handlePointerMove);
      motionQuery.removeEventListener("change", handleMotionChange);
      player.dispose();
      canvasDraw.dispose();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    bubbleVisibleRef.current = isBubbleVisible;
    if (isBubbleVisible) {
      playerRef.current?.play("RestPose", { cut: true });
    }
  }, [isBubbleVisible]);

  const selectTip = useCallback(() => {
    const now = Date.now();
    if (now - lastDismissTimeRef.current < minIntervalBetweenTipsMs) {
      return;
    }

    const matchingTips = tips.filter((tip) => {
      if (tip.id === "idle" && !isIdle) {
        return false;
      }

      if (!tip.context(openWindowIds)) {
        return false;
      }

      const lastShown = lastShownTimes.get(tip.id);
      if (lastShown && now - lastShown < tip.cooldownMs) {
        return false;
      }

      return true;
    });

    if (matchingTips.length === 0) {
      return;
    }

    const priorityOrder = ["first-visit", "no-windows", "resume-open", "help-open", "idle"];
    const sorted = matchingTips.sort(
      (a, b) => priorityOrder.indexOf(a.id) - priorityOrder.indexOf(b.id),
    );
    return sorted[0];
  }, [openWindowIds, lastShownTimes, isIdle]);

  useEffect(() => {
    if (isBubbleVisible) {
      return;
    }

    const tip = selectTip();
    if (tip) {
      setActiveTipId(tip.id);
    }
  }, [openWindowIds, isIdle, selectTip, isBubbleVisible]);

  const handleDismiss = useCallback(() => {
    if (activeTipId) {
      lastDismissTimeRef.current = Date.now();
      setLastShownTimes((prev) => new Map(prev).set(activeTipId, Date.now()));
      setActiveTipId(null);
    } else if (activeFact) {
      setActiveFact(null);
    }
  }, [activeTipId, activeFact]);

  const handleTipAction = useCallback(() => {
    const tip = tips.find((t) => t.id === activeTipId);
    if (tip?.actionWindow) {
      store.set(addWindowAtom, tip.actionWindow);
    }
    handleDismiss();
  }, [activeTipId, store, handleDismiss]);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLCanvasElement> | KeyboardEvent<HTMLCanvasElement>) => {
      const player = playerRef.current;
      if (
        isBubbleVisible ||
        !player ||
        player.away ||
        (player.current && [...GONE, ...COMES].includes(player.current.name))
      ) {
        return;
      }
      playButtonSoundFor(event.currentTarget);

      const newCount = clickCountRef.current + 1;
      clickCountRef.current = newCount;

      let factText: string;

      if (newCount === 5) {
        factText = t("clippy.milestones.click5");
      } else if (newCount === 10) {
        factText = t("clippy.milestones.click10");
      } else if (newCount > 10) {
        factText = t("clippy.milestones.click11Plus");
      } else {
        const availableFacts = facts.map((_, i) => i).filter((i) => !shownFactsRef.current.has(i));

        if (availableFacts.length === 0) {
          shownFactsRef.current = new Set();
          const randomIndex = Math.floor(Math.random() * facts.length);
          factText = facts[randomIndex];
        } else {
          const randomIndex = availableFacts[Math.floor(Math.random() * availableFacts.length)];
          factText = facts[randomIndex];
          shownFactsRef.current.add(randomIndex);
        }
      }

      setActiveFact(factText);
    },
    [isBubbleVisible, facts, t],
  );

  const activeTip = tips.find((t) => t.id === activeTipId);

  return (
    <div className={styles.container} data-desktop-dance-protect="">
      {isBubbleVisible && activeTip && (
        <ClippyBubble
          text={t(activeTip.i18nKey, {
            action: t(`clippy.action.${isMobile ? "tap" : "doubleClick"}`),
          })}
          actionLabel={activeTip.actionLabelI18nKey ? t(activeTip.actionLabelI18nKey) : undefined}
          onAction={activeTip.actionWindow ? handleTipAction : undefined}
          onDismiss={handleDismiss}
        />
      )}

      {isBubbleVisible && activeFact && (
        <ClippyBubble
          text={activeFact}
          onDismiss={handleDismiss}
          autoDismissMs={factAutoDismissMs}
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
