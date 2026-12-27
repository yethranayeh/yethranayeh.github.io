import { useEffect, useRef, type MouseEventHandler } from "react";

import { pausedPlayback, pause, play, playbackFrame } from "./playback";
import { scaledSize } from "./scale";
import type { Drawing } from "./types";

import styles from "./PixelDrawing.module.scss";

export function PixelDrawing<T>({
  drawing,
  data,
  scale = 1,
  label,
  title,
  href,
  target,
  onClick,
}: {
  drawing: Drawing<T>;
  data: T;
  scale?: number;
  label: string;
  title?: string;
  href?: string;
  target?: "_blank";
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = scaledSize(drawing, scale);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }
    const surface = canvas;
    const view = context;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let playback = pausedPlayback();
    let shown = -1;
    let inViewport = false;
    let request = 0;

    function paint(frame: number) {
      if (frame === shown) {
        return;
      }
      shown = frame;
      view.clearRect(0, 0, surface.width, surface.height);
      drawing.draw(view, frame, data);
    }

    function tick(now: number) {
      paint(playbackFrame(playback, now, drawing.delayMs, drawing.frames));
      request = window.requestAnimationFrame(tick);
    }

    function stop() {
      if (!request) {
        return;
      }
      window.cancelAnimationFrame(request);
      request = 0;
      playback = pause(playback, performance.now());
    }

    function sync() {
      stop();
      if (reducedMotion.matches) {
        paint(drawing.stillFrame);
        return;
      }
      if (!inViewport || document.hidden) {
        return;
      }
      playback = play(playback, performance.now());
      request = window.requestAnimationFrame(tick);
    }

    paint(reducedMotion.matches ? drawing.stillFrame : 0);

    const intersection = new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    });
    intersection.observe(surface);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);

    return () => {
      stop();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
    };
  }, [drawing, data]);

  const picture = (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      width={drawing.width}
      height={drawing.height}
      role="img"
      aria-label={label}
      title={href ? undefined : (title ?? label)}
      style={{ width: size.width, height: size.height }}
    />
  );

  if (href) {
    return (
      <a
        className={styles.link}
        href={href}
        target={target}
        rel={target === "_blank" ? "noopener" : undefined}
        onClick={onClick}
        title={title ?? label}
      >
        {picture}
      </a>
    );
  }
  return picture;
}
