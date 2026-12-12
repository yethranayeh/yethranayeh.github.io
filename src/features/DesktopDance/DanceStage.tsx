import { useEffect, useRef, type RefObject } from "react";

import type { WinampSignal } from "@/features/Winamp/winampSignal";

import { createCellMap, type DanceMode } from "./cellMap";
import { createGridShader } from "./gridShader";
import { animateLiveSurfaces, release, stagger, type DanceFrame } from "./motion";
import { createStageCapture } from "./stageCapture";
import { affectsStage, readStageLayout } from "./stageLayout";

import styles from "./DanceStage.module.scss";

const settleMs = 120;
const captureTimeoutMs = 600;
const maxRenderEdge = 1600;

function isDesktopInput(target: EventTarget | null, desktop: HTMLElement) {
  return (
    target instanceof Element &&
    desktop.contains(target) &&
    !target.closest("[data-desktop-window='winamp']")
  );
}

function measureFrames(element: HTMLElement) {
  const captureTimes: number[] = [];
  let startTime: number | undefined;
  let lastFrame = 0;
  let frames = 0;
  let slowFrames = 0;
  return {
    capture(costMs: number) {
      captureTimes.push(costMs);
    },
    frame(now: number) {
      startTime ??= now;
      if (lastFrame && now - lastFrame > 25) {
        slowFrames += 1;
      }
      lastFrame = now;
      frames += 1;
      const elapsed = now - startTime;
      if (elapsed < 1000) {
        return;
      }
      element.dataset.performance = JSON.stringify({
        fps: Math.round(((frames - 1) * 1000) / elapsed),
        slowFrames,
        captures: captureTimes.length,
        captureMeanMs: captureTimes.length
          ? captureTimes.reduce((total, cost) => total + cost, 0) / captureTimes.length
          : null,
        captureMaxMs: captureTimes.length ? Math.max(...captureTimes) : null,
      });
      startTime = now;
      frames = 1;
      slowFrames = 0;
      captureTimes.length = 0;
    },
  };
}

export default function DanceStage({
  desktopRef,
  mode,
  intensity,
  signal,
}: {
  desktopRef: RefObject<HTMLElement>;
  mode: DanceMode;
  intensity: number;
  signal: WinampSignal;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const shaderRef = useRef<HTMLCanvasElement>(null);
  const captureRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const intensityRef = useRef(intensity);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    const desktop = desktopRef.current;
    const stage = stageRef.current;
    const shaderCanvas = shaderRef.current;
    const captureCanvas = captureRef.current;
    const captureContent = contentRef.current;
    if (!desktop || !stage || !shaderCanvas || !captureCanvas || !captureContent) {
      return;
    }

    const params = new URLSearchParams(location.search);
    const captureMode = params.get("desktopDanceCapture");
    const liveCapture = captureMode === "live";
    const metrics = params.get("desktopDancePerf") === "1" ? measureFrames(stage) : undefined;
    stage.dataset.captureMode = liveCapture ? "live" : "snapshot";

    let shader: ReturnType<typeof createGridShader> = null;
    let capture: ReturnType<typeof createStageCapture> = null;
    let liveMotion: ReturnType<typeof animateLiveSurfaces> | undefined;
    let capturedSource: HTMLCanvasElement | undefined;
    let scheduledRefresh: number | undefined;
    let captureTimeout: number | undefined;
    let pointerId: number | undefined;
    let sceneReady = false;
    let acceptingCapture = false;
    let disposed = false;
    let lastTimestamp: number | undefined;
    let lastOnset = -Infinity;
    let previousOnset = -Infinity;
    const bands: [number, number, number] = [0, 0, 0];
    const observed = new Set<Element>();
    const resizeObserver = new ResizeObserver(() => invalidateScene());

    function showStage() {
      sceneReady = true;
      stage!.dataset.ready = "";
    }

    function invalidateScene() {
      sceneReady = false;
      acceptingCapture = false;
      capturedSource = undefined;
      liveMotion?.dispose();
      liveMotion = undefined;
      stage!.removeAttribute("data-ready");
      window.clearTimeout(scheduledRefresh);
      window.clearTimeout(captureTimeout);
      if (!disposed && pointerId === undefined) {
        scheduledRefresh = window.setTimeout(refreshScene, liveCapture ? 0 : settleMs);
      }
    }

    function fallBack() {
      capture?.dispose();
      capture = null;
      shader?.dispose();
      shader = null;
      capturedSource = undefined;
      stage!.dataset.backend = "dom";
      invalidateScene();
    }

    function refreshScene() {
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      if (width <= 0 || height <= 0) {
        return;
      }
      const layout = readStageLayout(desktop!);
      const targets = new Set<Element>(layout.observed);
      for (const element of observed) {
        if (!targets.has(element)) {
          resizeObserver.unobserve(element);
          observed.delete(element);
        }
      }
      for (const element of targets) {
        if (!observed.has(element)) {
          resizeObserver.observe(element);
          observed.add(element);
        }
      }

      if (!capture || !shader) {
        liveMotion = animateLiveSurfaces(layout.liveSurfaces, mode);
        showStage();
        return;
      }

      const map = createCellMap(width, height, layout.regions, mode);
      const scale = Math.min(
        window.devicePixelRatio || 1,
        1.5,
        maxRenderEdge / Math.max(width, height),
      );
      const pixelWidth = Math.max(1, Math.round(width * scale));
      const pixelHeight = Math.max(1, Math.round(height * scale));
      if (shaderCanvas!.width !== pixelWidth || shaderCanvas!.height !== pixelHeight) {
        shaderCanvas!.width = pixelWidth;
        shaderCanvas!.height = pixelHeight;
      }
      capturedSource = undefined;
      shader.setCellMap(map, width, height);
      acceptingCapture = true;
      capture.setScene(
        width,
        height,
        scale,
        getComputedStyle(document.body).backgroundColor,
        layout.sources,
      );
      if (capture) {
        capture.request();
        captureTimeout = window.setTimeout(fallBack, captureTimeoutMs);
      }
    }

    if (captureMode !== "overlay") {
      capture = createStageCapture(
        captureCanvas,
        captureContent,
        (source, cost) => {
          if (!acceptingCapture) {
            return;
          }
          window.clearTimeout(captureTimeout);
          capturedSource = source;
          metrics?.capture(cost);
        },
        fallBack,
      );
      if (capture) {
        shader = createGridShader(shaderCanvas, mode);
        if (!shader) {
          capture.dispose();
          capture = null;
        }
      }
    }
    stage.dataset.backend = shader ? "native" : "dom";

    const unsubscribe = signal.subscribe(({ levels, onset, now }) => {
      const time = now / 1000;
      const elapsed = Math.min(0.1, time - (lastTimestamp ?? time - 1 / 60));
      lastTimestamp = time;
      if (onset) {
        previousOnset = lastOnset;
        lastOnset = time;
      }
      const targets = [levels.bass, (levels.lowMid + levels.mid) / 2, levels.high];
      for (let index = 0; index < bands.length; index += 1) {
        const response = targets[index] > bands[index] ? 0.04 : 0.18;
        bands[index] += (targets[index] - bands[index]) * (1 - Math.exp(-elapsed / response));
      }

      if (shader && capturedSource) {
        try {
          shader.setScene(capturedSource);
          showStage();
        } catch {
          fallBack();
        }
        capturedSource = undefined;
      }
      if (!sceneReady) {
        return;
      }
      const expired = release + stagger;
      const frame: DanceFrame = {
        bands,
        beats: [Math.min(expired, time - lastOnset), Math.min(expired, time - previousOnset)],
        intensity: intensityRef.current,
      };
      if (shader) {
        shader.draw(frame);
        if (liveCapture) {
          capture?.request();
        }
      } else {
        liveMotion?.draw(frame);
      }
      metrics?.frame(now);
    });

    const observer = new MutationObserver((mutations) => {
      if (mutations.some(affectsStage)) {
        invalidateScene();
      }
    });
    observer.observe(desktop, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "aria-pressed", "aria-selected", "src", "open"],
    });

    function onPointerDown(event: PointerEvent) {
      if (isDesktopInput(event.target, desktop!)) {
        pointerId = event.pointerId;
        invalidateScene();
      }
    }

    function onPointerEnd(event: PointerEvent) {
      if (pointerId === event.pointerId) {
        pointerId = undefined;
        invalidateScene();
      }
    }

    function onDesktopChange(event: Event) {
      if (isDesktopInput(event.target, desktop!)) {
        invalidateScene();
      }
    }

    function onContextLost(event: Event) {
      event.preventDefault();
      fallBack();
    }

    desktop.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerEnd, true);
    window.addEventListener("pointercancel", onPointerEnd, true);
    for (const event of ["load", "scroll", "input", "change", "focusin", "focusout"]) {
      desktop.addEventListener(event, onDesktopChange, true);
    }
    window.addEventListener("resize", invalidateScene);
    shaderCanvas.addEventListener("webglcontextlost", onContextLost);
    invalidateScene();
    return () => {
      disposed = true;
      unsubscribe();
      window.clearTimeout(scheduledRefresh);
      window.clearTimeout(captureTimeout);
      observer.disconnect();
      resizeObserver.disconnect();
      desktop.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerEnd, true);
      window.removeEventListener("pointercancel", onPointerEnd, true);
      for (const event of ["load", "scroll", "input", "change", "focusin", "focusout"]) {
        desktop.removeEventListener(event, onDesktopChange, true);
      }
      window.removeEventListener("resize", invalidateScene);
      shaderCanvas.removeEventListener("webglcontextlost", onContextLost);
      capture?.dispose();
      shader?.dispose();
      liveMotion?.dispose();
      stage.removeAttribute("data-ready");
    };
  }, [desktopRef, mode, signal]);

  return (
    <div ref={stageRef} className={styles.stage} data-desktop-dance="" aria-hidden="true">
      <canvas ref={captureRef} className={styles.capture}>
        <div ref={contentRef} />
      </canvas>
      <canvas ref={shaderRef} className={styles.shader} data-dance-shader="" />
    </div>
  );
}
