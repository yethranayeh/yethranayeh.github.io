import { useEffect, useRef, type RefObject } from "react";

import type { WinampSignal } from "@/features/Winamp/winampSignal";

import { createCellMap, type DanceMode } from "./cellMap";
import { createGridShader } from "./gridShader";
import { packIconAtlas, type IconAtlas } from "./iconAtlas";
import { animateLiveSurfaces, createDanceMotion, type DanceMix } from "./motion";
import { createStageCapture } from "./stageCapture";
import { affectsStage, readStageLayout } from "./stageLayout";
import { createOcclusionRaster } from "./stageOcclusion";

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

function responseGains(intensity: number, mix: DanceMix): DanceMix {
  const gain = intensity / 100;
  return {
    lift: gain * (mix.lift / 100),
    wave: gain * (mix.wave / 100),
    color: gain * (mix.color / 100),
    depth: gain * (mix.depth / 100),
  };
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
  mix,
  signal,
  zIndex,
}: {
  desktopRef: RefObject<HTMLElement | null>;
  mode: DanceMode;
  intensity: number;
  mix: DanceMix;
  signal: WinampSignal;
  zIndex: number;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const shaderRef = useRef<HTMLCanvasElement>(null);
  const captureRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const iconCaptureRef = useRef<HTMLCanvasElement>(null);
  const iconContentRef = useRef<HTMLDivElement>(null);
  const gains = useRef(responseGains(intensity, mix));

  useEffect(() => {
    gains.current = responseGains(intensity, mix);
  }, [intensity, mix]);

  useEffect(() => {
    const desktop = desktopRef.current;
    const stage = stageRef.current;
    const shaderCanvas = shaderRef.current;
    const captureCanvas = captureRef.current;
    const captureContent = contentRef.current;
    const iconCanvas = iconCaptureRef.current;
    const iconContent = iconContentRef.current;
    if (!desktop || !stage || !shaderCanvas || !captureCanvas || !captureContent) {
      return;
    }

    const params = new URLSearchParams(location.search);
    const captureMode = params.get("desktopDanceCapture");
    const liveCapture = captureMode === "live";
    const metrics = params.get("desktopDancePerf") === "1" ? measureFrames(stage) : undefined;
    stage.dataset.captureMode = liveCapture ? "live" : "snapshot";

    let shader: ReturnType<typeof createGridShader> = null;
    let occlusion: ReturnType<typeof createOcclusionRaster> = null;
    let capture: ReturnType<typeof createStageCapture> = null;
    let iconCapture: ReturnType<typeof createStageCapture> = null;
    let atlas: IconAtlas | undefined;
    let liveMotion: ReturnType<typeof animateLiveSurfaces> | undefined;
    let capturedSource: HTMLCanvasElement | undefined;
    let capturedIcons: HTMLCanvasElement | undefined;
    let scheduledRefresh: number | undefined;
    let captureTimeout: number | undefined;
    let pointerId: number | undefined;
    let sceneReady = false;
    let acceptingCapture = false;
    let disposed = false;
    const motion = createDanceMotion();
    const iconGrid = desktop.querySelector("[data-desktop-icons]");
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
      capturedIcons = undefined;
      iconGrid?.removeAttribute("data-avs-sprites");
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
      iconCapture?.dispose();
      iconCapture = null;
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

      if (!capture || !shader || !occlusion) {
        motion.setIcons(
          mode === "windows"
            ? []
            : layout.liveSurfaces.filter(({ kind }) => kind === "icons").map(({ id }) => id),
        );
        liveMotion = animateLiveSurfaces(layout.liveSurfaces, mode);
        showStage();
        return;
      }

      const map = createCellMap(width, height, layout.regions, mode);
      motion.setIcons(map.iconIds);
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
      const background = getComputedStyle(document.body).backgroundColor;
      shader.setCellMap(map, width, height, background);
      occlusion.draw(layout.occlusion, pixelWidth, pixelHeight, width, height);
      shader.setOcclusion(occlusion.mask, occlusion.shadows);
      acceptingCapture = true;
      atlas = iconCapture ? packIconAtlas(layout.iconSources) : undefined;
      const sceneSources = atlas
        ? layout.sources.filter(({ element }) => element !== iconGrid)
        : layout.sources;
      capture.setScene(width, height, scale, atlas ? null : background, sceneSources);
      if (atlas && iconCapture) {
        iconCapture.setScene(
          atlas.width,
          atlas.height,
          scale,
          null,
          atlas.tiles.map(({ source }) => source),
        );
      }
      if (capture) {
        captureTimeout = window.setTimeout(fallBack, captureTimeoutMs);
        capture.request();
        iconCapture?.request();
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
          capturedSource = source;
          metrics?.capture(cost);
        },
        fallBack,
      );
      if (capture) {
        if (mode !== "windows" && iconCanvas && iconContent) {
          iconCapture = createStageCapture(
            iconCanvas,
            iconContent,
            (source, cost) => {
              if (acceptingCapture) {
                capturedIcons = source;
                metrics?.capture(cost);
              }
            },
            fallBack,
          );
        }
        occlusion = createOcclusionRaster();
        shader =
          occlusion && (mode === "windows" || iconCapture)
            ? createGridShader(shaderCanvas, mode)
            : null;
        if (!shader) {
          capture.dispose();
          capture = null;
          iconCapture?.dispose();
          iconCapture = null;
        }
      }
    }
    stage.dataset.backend = shader ? "native" : "dom";

    const unsubscribe = signal.subscribe(({ reactions, now }) => {
      const frame = motion.sample(now, reactions, gains.current);
      if (shader && capturedSource && (!iconCapture || sceneReady || capturedIcons)) {
        try {
          shader.setScene(capturedSource);
          if (capturedIcons && atlas) {
            shader.setIconAtlas(capturedIcons, atlas);
            capturedIcons = undefined;
          }
          window.clearTimeout(captureTimeout);
          showStage();
        } catch {
          fallBack();
        }
        capturedSource = undefined;
      }
      if (!sceneReady) {
        return;
      }
      if (shader) {
        const inspectMask =
          stage.dataset.debug === "true" ||
          document.documentElement.matches('[data-debug~="avs"], [data-debug~="all"]');
        try {
          iconGrid?.toggleAttribute("data-avs-sprites", shader.draw(frame, inspectMask));
        } catch {
          fallBack();
          return;
        }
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
      iconCapture?.dispose();
      shader?.dispose();
      liveMotion?.dispose();
      iconGrid?.removeAttribute("data-avs-sprites");
      stage.removeAttribute("data-ready");
    };
  }, [desktopRef, mode, signal]);

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      style={{ zIndex }}
      data-desktop-dance=""
      aria-hidden="true"
    >
      <canvas ref={captureRef} className={styles.capture}>
        <div ref={contentRef} />
      </canvas>
      {mode !== "windows" && (
        <canvas ref={iconCaptureRef} className={styles.capture} data-avs-atlas="">
          <div ref={iconContentRef} />
        </canvas>
      )}
      <canvas ref={shaderRef} className={styles.shader} data-dance-shader="" />
      <div className={styles.debugLegend} data-avs-debug-legend="">
        <span>Protected shape</span>
        <span>Shadow hatching</span>
        <span>Motion coverage</span>
      </div>
    </div>
  );
}
