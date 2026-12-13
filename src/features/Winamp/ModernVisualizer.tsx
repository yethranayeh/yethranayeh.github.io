import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { WinampSignal, WinampSignalFrame } from "./winampSignal";
import { createCanvasRenderer } from "./visualizer/canvasRenderer";
import {
  ambientModes,
  isReactive,
  reactiveModes,
  usesWebGL,
  type VisualizerMode,
} from "./visualizer/modes";
import type { VisualizerRenderer } from "./visualizer/renderer";

import styles from "./visualizer/Visualizer.module.scss";

type VisibleMode = VisualizerMode | "video";
const GravityVisualizer = lazy(() => import("./visualizer/gravity/GravityVisualizer"));

export function VisualizerPicker({
  mode,
  ambientOnly,
  videoOption = false,
  onChange,
}: {
  mode: VisibleMode;
  ambientOnly: boolean;
  videoOption?: boolean;
  onChange(mode: VisibleMode): void;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp.visualizer" });
  return (
    <select
      aria-label={t("mode")}
      className={styles.picker}
      data-avs-mode-select=""
      value={mode}
      onChange={(event) => onChange(event.target.value as VisibleMode)}
    >
      {videoOption && <option value="video">{t("video")}</option>}
      {!ambientOnly && (
        <optgroup label={t("reactive")}>
          {reactiveModes.map((name) => (
            <option key={name} value={name}>
              {t(name)}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label={t("ambient")}>
        {ambientModes.map((name) => (
          <option key={name} value={name}>
            {t(name)}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

type SurfaceProps = {
  mode: VisualizerMode;
  signal: WinampSignal | null;
  visible: boolean;
};

export function ModernVisualizer({ mode, signal, visible }: SurfaceProps) {
  if (mode === "gravity") {
    return (
      <Suspense fallback={<div className={styles.surface} aria-hidden="true" />}>
        <GravityVisualizer visible={visible} />
      </Suspense>
    );
  }
  return (
    <VisualizerCanvas
      key={mode}
      mode={mode}
      signal={isReactive(mode) ? signal : null}
      visible={visible}
    />
  );
}

function VisualizerCanvas({
  mode,
  signal,
  visible,
}: SurfaceProps & { mode: Exclude<VisualizerMode, "gravity"> }) {
  const { t } = useTranslation("content", { keyPrefix: "winamp.visualizer" });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visible || unavailable) {
      return;
    }
    const surface = canvas;
    const reactive = isReactive(mode);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: VisualizerRenderer | null = null;
    let disposed = false;
    let inViewport = false;
    let timestamp: number | undefined;
    let seconds = 0;
    let request = 0;
    let sized = false;
    let unsubscribe: (() => void) | undefined;

    function stop() {
      window.cancelAnimationFrame(request);
      unsubscribe?.();
      request = 0;
      unsubscribe = undefined;
      timestamp = undefined;
    }

    function fail() {
      stop();
      setUnavailable(true);
    }

    function paint(now: number, frame?: WinampSignalFrame) {
      if (!renderer) {
        return;
      }
      const elapsed = timestamp === undefined ? 0 : Math.min(0.06, (now - timestamp) / 1000);
      seconds += elapsed;
      timestamp = now;
      renderer.draw(seconds, elapsed, frame);
    }

    function tick(now: number) {
      paint(now);
      request = window.requestAnimationFrame(tick);
    }

    function sync() {
      stop();
      if (!renderer || !inViewport || document.hidden || !resize()) {
        return;
      }
      // Quiet reactive modes get one resting frame. The audio signal owns their clock.
      if (reactive && signal) {
        unsubscribe = signal.subscribe((frame) => paint(frame.now, frame));
      } else if (!reactive && !reducedMotion.matches) {
        request = window.requestAnimationFrame(tick);
      } else {
        paint(performance.now());
      }
    }

    function resize() {
      const { width, height } = surface.getBoundingClientRect();
      if (!renderer || !width || !height) {
        return false;
      }
      const maxPixels = mode === "maze" ? 260_000 : 600_000;
      const scale = Math.min(
        window.devicePixelRatio || 1,
        1.5,
        Math.sqrt(maxPixels / (width * height)),
      );
      const nextWidth = Math.max(1, Math.round(width * scale));
      const nextHeight = Math.max(1, Math.round(height * scale));
      if (surface.width !== nextWidth || surface.height !== nextHeight) {
        surface.width = nextWidth;
        surface.height = nextHeight;
        sized = false;
      }
      if (!sized) {
        try {
          renderer.resize();
          sized = true;
        } catch {
          fail();
          return false;
        }
      }
      return true;
    }

    const intersection = new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    });
    const dimensions = new ResizeObserver(sync);
    intersection.observe(surface);
    dimensions.observe(surface);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    surface.addEventListener("webglcontextlost", fail);

    const pending = usesWebGL(mode)
      ? import("./visualizer/glRenderer").then(({ createGlRenderer }) => {
          return disposed ? null : createGlRenderer(surface, mode);
        })
      : Promise.resolve(createCanvasRenderer(surface, mode));

    void pending
      .then((result) => {
        if (disposed) {
          result?.dispose?.();
        } else if (result) {
          renderer = result;
          sync();
        } else {
          fail();
        }
      })
      .catch(() => {
        if (!disposed) {
          fail();
        }
      });

    return () => {
      disposed = true;
      stop();
      renderer?.dispose?.();
      intersection.disconnect();
      dimensions.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
      surface.removeEventListener("webglcontextlost", fail);
    };
  }, [mode, signal, unavailable, visible]);

  return (
    <div className={styles.surface} data-avs-mode={mode}>
      {unavailable ? (
        <p className={styles.message} role="status">
          {t("unavailable")}
        </p>
      ) : (
        <canvas
          className={styles.canvas}
          ref={canvasRef}
          width={1}
          height={1}
          role="img"
          aria-label={t(mode)}
        />
      )}
    </div>
  );
}
