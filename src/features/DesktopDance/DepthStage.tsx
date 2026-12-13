import { useEffect, useRef, type RefObject } from "react";

import type { WinampSignal } from "@/features/Winamp/winampSignal";

import { createDepthMotion, type DanceMix } from "./motion";
import { createStageCapture } from "./stageCapture";
import { getIconBounds } from "./stageLayout";

import styles from "./DanceStage.module.scss";

const depthRange = 0.06;
const atlasGutter = 2;
const captureTimeoutMs = 600;

function readIconAtlas(grid: HTMLElement) {
  const icons = Array.from(grid.querySelectorAll<HTMLElement>("[data-desktop-icon]")).flatMap(
    (element) => {
      const bounds = getIconBounds(element);
      return bounds ? [{ element, bounds }] : [];
    },
  );
  const columns = Math.max(1, Math.ceil(Math.sqrt(icons.length)));
  const rows = Math.max(1, Math.ceil(icons.length / columns));
  const cellWidth =
    Math.ceil(Math.max(1, ...icons.map(({ bounds }) => bounds.width))) + 2 * atlasGutter;
  const cellHeight =
    Math.ceil(Math.max(1, ...icons.map(({ bounds }) => bounds.height))) + 2 * atlasGutter;
  const sprites = icons.map(({ element, bounds }, index) => ({
    bounds,
    approach: index % 2 === 0,
    source: {
      element,
      x: (index % columns) * cellWidth + atlasGutter,
      y: Math.floor(index / columns) * cellHeight + atlasGutter,
      width: bounds.width,
      height: bounds.height,
    },
  }));
  return { width: columns * cellWidth, height: rows * cellHeight, sprites };
}

function depthScale(approaches: boolean, approach: number, retreat: number) {
  return 1 + depthRange * (approaches ? approach : -retreat);
}

export default function DepthStage({
  desktopRef,
  intensity,
  mix,
  signal,
}: {
  desktopRef: RefObject<HTMLElement>;
  intensity: number;
  mix: DanceMix;
  signal: WinampSignal;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const captureRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const displayRef = useRef<HTMLCanvasElement>(null);
  const gains = useRef({ intensity, mix });

  useEffect(() => {
    gains.current = { intensity, mix };
  }, [intensity, mix]);

  useEffect(() => {
    const grid = desktopRef.current?.querySelector<HTMLElement>("[data-desktop-icons]");
    const stage = stageRef.current;
    const captureCanvas = captureRef.current;
    const content = contentRef.current;
    const display = displayRef.current;
    const context = display?.getContext("2d");
    if (!grid || !stage || !captureCanvas || !content || !display || !context) {
      return;
    }

    const motion = createDepthMotion();
    let atlas: ReturnType<typeof readIconAtlas>;
    let snapshot: HTMLCanvasElement | undefined;
    let refreshFrame = 0;
    let captureTimeout = 0;
    let showingSprites = false;
    let displayWidth = 0;
    let displayHeight = 0;
    let animations: { animation: Animation; effect: KeyframeEffect; approach: boolean }[] = [];

    function showSprites(show: boolean) {
      if (showingSprites !== show) {
        showingSprites = show;
        grid!.toggleAttribute("data-depth-sprites", show);
        stage!.toggleAttribute("data-ready", show);
      }
    }

    function fallBack() {
      window.clearTimeout(captureTimeout);
      capture?.dispose();
      capture = null;
      stage!.dataset.backend = "dom";
      scheduleRefresh();
    }

    let capture = createStageCapture(
      captureCanvas,
      content,
      (source) => {
        window.clearTimeout(captureTimeout);
        snapshot = source;
      },
      fallBack,
    );
    stage.dataset.backend = capture ? "native" : "dom";

    function clearAnimations() {
      for (const { animation } of animations) {
        animation.cancel();
      }
      animations = [];
    }

    function refresh() {
      refreshFrame = 0;
      snapshot = undefined;
      showSprites(false);
      clearAnimations();
      window.clearTimeout(captureTimeout);
      atlas = readIconAtlas(grid!);
      if (!capture) {
        animations = atlas.sprites.map(({ source, approach }) => {
          const effect = new KeyframeEffect(source.element, [], { duration: 1, fill: "both" });
          return { effect, animation: new Animation(effect, document.timeline), approach };
        });
        return;
      }

      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(width, height));
      displayWidth = width;
      displayHeight = height;
      display!.width = Math.max(1, Math.round(width * scale));
      display!.height = Math.max(1, Math.round(height * scale));
      context!.setTransform(display!.width / width, 0, 0, display!.height / height, 0, 0);
      capture.setScene(
        atlas.width,
        atlas.height,
        scale,
        null,
        atlas.sprites.map(({ source }) => source),
      );
      if (capture) {
        captureTimeout = window.setTimeout(fallBack, captureTimeoutMs);
        capture.request();
      }
    }

    function scheduleRefresh() {
      if (!refreshFrame) {
        refreshFrame = requestAnimationFrame(refresh);
      }
    }

    const resizeObserver = new ResizeObserver(scheduleRefresh);
    resizeObserver.observe(grid);
    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(grid, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "src"],
    });
    grid.addEventListener("load", scheduleRefresh, true);
    window.addEventListener("resize", scheduleRefresh);
    document.fonts.addEventListener("loadingdone", scheduleRefresh);
    scheduleRefresh();

    const unsubscribe = signal.subscribe(({ now, reactions }) => {
      const response = motion(now, reactions);
      const { intensity, mix } = gains.current;
      const approach = (response.approach * intensity * mix.lift) / 10000;
      const retreat = (response.retreat * intensity * mix.wave) / 10000;
      const moving = Math.max(approach, retreat) > 0.008;
      if (capture) {
        if (!snapshot || !moving) {
          showSprites(false);
          return;
        }
        const xScale = snapshot.width / atlas.width;
        const yScale = snapshot.height / atlas.height;
        context.clearRect(0, 0, displayWidth, displayHeight);
        for (const sprite of atlas.sprites) {
          const { bounds, source } = sprite;
          const scale = depthScale(sprite.approach, approach, retreat);
          context.drawImage(
            snapshot,
            source.x * xScale,
            source.y * yScale,
            source.width * xScale,
            source.height * yScale,
            bounds.x + (bounds.width * (1 - scale)) / 2,
            bounds.y + (bounds.height * (1 - scale)) / 2,
            bounds.width * scale,
            bounds.height * scale,
          );
        }
        showSprites(true);
      } else {
        for (const { animation, effect, approach: approaches } of animations) {
          if (moving) {
            effect.setKeyframes([
              { scale: String(depthScale(approaches, approach, retreat)), offset: 0 },
            ]);
            animation.currentTime = 0;
          } else if (animation.currentTime !== null) {
            animation.cancel();
          }
        }
      }
    });

    return () => {
      unsubscribe();
      cancelAnimationFrame(refreshFrame);
      window.clearTimeout(captureTimeout);
      observer.disconnect();
      resizeObserver.disconnect();
      grid.removeEventListener("load", scheduleRefresh, true);
      window.removeEventListener("resize", scheduleRefresh);
      document.fonts.removeEventListener("loadingdone", scheduleRefresh);
      capture?.dispose();
      clearAnimations();
      showSprites(false);
    };
  }, [desktopRef, signal]);

  return (
    <div ref={stageRef} className={styles.depthStage} data-desktop-dance="depth" aria-hidden="true">
      <canvas ref={captureRef} className={styles.capture}>
        <div ref={contentRef} />
      </canvas>
      <canvas ref={displayRef} className={styles.depthSprites} data-depth-sprites="" />
    </div>
  );
}
