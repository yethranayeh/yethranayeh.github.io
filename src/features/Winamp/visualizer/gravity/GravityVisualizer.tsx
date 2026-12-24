import { useStore } from "jotai";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { snapshotInterval } from "./protocol";
import { createGravityRenderer } from "./render";
import { attachGravitySurface } from "./session";

import styles from "../Visualizer.module.scss";

const source =
  "https://github.com/EelcoHoogendoorn/numga/blob/748b4fa1a776fbefb7a3f0c23283fbcace3a70b3/examples/relativity/dynamical_gravity/dynamical_gravity.ipynb";

export default function GravityVisualizer({ visible }: { visible: boolean }) {
  const { t } = useTranslation("content", { keyPrefix: "winamp.visualizer" });
  const store = useStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setVisibility = useRef<((visible: boolean) => void) | undefined>(undefined);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || unavailable) {
      return;
    }
    const renderer = createGravityRenderer(canvas);
    if (!renderer) {
      const request = requestAnimationFrame(() => setUnavailable(true));
      return () => cancelAnimationFrame(request);
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let activeWindow = false;
    let inViewport = false;
    let canPaint = false;
    let arrival = -Infinity;
    let lastPaint = -Infinity;
    let request = 0;

    function schedule() {
      if (canPaint && !request) {
        request = requestAnimationFrame(paint);
      }
    }

    function paint(now: number) {
      request = 0;
      if (now - lastPaint + 0.6 < 1000 / 60) {
        schedule();
        return;
      }
      lastPaint = now;
      const blend = Math.max(0, Math.min(1, (now - arrival) / snapshotInterval));
      renderer?.draw(blend);
      if (blend < 1) {
        schedule();
      }
    }

    let surface: ReturnType<typeof attachGravitySurface>;
    try {
      surface = attachGravitySurface(store, {
        receive(snapshot) {
          renderer.push(snapshot);
          arrival = performance.now();
          schedule();
        },
        fail() {
          setUnavailable(true);
        },
      });
    } catch {
      const failed = requestAnimationFrame(() => setUnavailable(true));
      return () => cancelAnimationFrame(failed);
    }

    function sync() {
      const { width, height } = canvas!.getBoundingClientRect();
      canPaint = activeWindow && inViewport && !document.hidden && width > 0 && height > 0;
      surface.setVisible(canPaint && !reducedMotion.matches);
      if (canPaint) {
        const scale = Math.min(
          window.devicePixelRatio || 1,
          1.5,
          Math.sqrt(600_000 / (width * height)),
        );
        const nextWidth = Math.max(1, Math.round(width * scale));
        const nextHeight = Math.max(1, Math.round(height * scale));
        if (canvas!.width !== nextWidth || canvas!.height !== nextHeight) {
          canvas!.width = nextWidth;
          canvas!.height = nextHeight;
        }
        schedule();
      } else {
        cancelAnimationFrame(request);
        request = 0;
      }
    }

    setVisibility.current = (value) => {
      activeWindow = value;
      sync();
    };
    const intersection = new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    });
    const dimensions = new ResizeObserver(sync);
    intersection.observe(canvas);
    dimensions.observe(canvas);
    window.addEventListener("resize", sync);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);
    return () => {
      setVisibility.current = undefined;
      cancelAnimationFrame(request);
      surface.dispose();
      intersection.disconnect();
      dimensions.disconnect();
      window.removeEventListener("resize", sync);
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
    };
  }, [store, unavailable]);

  useEffect(() => {
    setVisibility.current?.(visible);
  }, [visible]);

  return (
    <div className={styles.surface} data-avs-mode="gravity">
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
          aria-label={t("gravityDescription")}
        />
      )}
      <a
        className={styles.credit}
        href={source}
        target="_blank"
        rel="noopener noreferrer"
        title={t("gravityCredit")}
        aria-label={t("gravityCredit")}
      >
        numga
      </a>
    </div>
  );
}
