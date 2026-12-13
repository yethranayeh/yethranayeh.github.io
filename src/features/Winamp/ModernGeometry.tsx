import type { PointerEvent as ReactPointerEvent } from "react";

import { useRef, useSyncExternalStore } from "react";

const logicalWidth = 927;
const mobileLogicalWidth = 580;
const logicalHeight = 442;
const compactWidth = 496;
const compactScale = compactWidth / logicalWidth;
const fullWidth = 760;
const fullHeight = 560;

function subscribeToViewport(update: () => void) {
  window.addEventListener("resize", update);
  return () => window.removeEventListener("resize", update);
}

export type WinampSize = { width: number; height: number };
type VisualizerPane = "audio" | "video" | "videoAndAmbient" | null;

export function useModernGeometry(
  full: boolean,
  doubleSize: boolean,
  customSize: WinampSize | null,
  visualizerPane: VisualizerPane,
) {
  const viewportWidth = useSyncExternalStore(subscribeToViewport, () => window.innerWidth);
  const viewportHeight = useSyncExternalStore(subscribeToViewport, () => window.innerHeight);
  const mobile = viewportWidth <= 560;
  const maxWidth = viewportWidth - 24;
  const maxHeight = Math.max(130, viewportHeight - 78);
  const preferredWidth = full ? fullWidth : compactWidth;
  const requestedScale = compactScale * (doubleSize ? 2 : 1);
  const width = mobile
    ? Math.min(420, maxWidth)
    : Math.min(maxWidth, customSize?.width ?? preferredWidth * (doubleSize ? 2 : 1));
  const scale = mobile
    ? width / mobileLogicalWidth
    : Math.min(requestedScale, width / logicalWidth);
  const compactHeight = Math.round(logicalHeight * scale);
  const fullViewHeight = full ? fullHeight * (doubleSize ? 2 : 1) : 0;
  const mobileBayHeight = visualizerPane === "audio" ? 350 : 250;
  const desiredHeight = mobile
    ? compactHeight + (full ? mobileBayHeight : 0)
    : Math.max(compactHeight, customSize?.height ?? fullViewHeight);
  const videoHeight =
    visualizerPane === "video" || visualizerPane === "videoAndAmbient"
      ? compactHeight + 366 + (mobile && visualizerPane === "videoAndAmbient" ? 108 : 0)
      : 0;
  const height = Math.min(maxHeight, Math.max(desiredHeight, videoHeight));

  return {
    mobile,
    scale,
    width,
    height,
    // Preserve a usable bay on short viewports, then scroll its body inside the chassis.
    widthDelta: mobile ? 0 : Math.max(0, width / scale - logicalWidth),
    heightDelta: Math.max(0, height / scale - logicalHeight),
    compactHeight,
    maxWidth,
    maxHeight,
  };
}

export function ModernResizeGrip({
  label,
  size,
  onResize,
}: {
  label: string;
  size: WinampSize;
  onResize: (next: WinampSize) => void;
}) {
  const start = useRef<{ id: number; x: number; y: number; size: WinampSize } | null>(null);

  function begin(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) {
      return;
    }
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, size };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  return (
    <button
      type="button"
      className="winamp-resize-grip"
      aria-label={label}
      title={label}
      onPointerDown={begin}
      onPointerMove={(event) => {
        const drag = start.current;
        if (drag?.id === event.pointerId) {
          onResize({
            width: drag.size.width + event.clientX - drag.x,
            height: drag.size.height + event.clientY - drag.y,
          });
        }
      }}
      onLostPointerCapture={() => {
        start.current = null;
      }}
      onKeyDown={(event) => {
        const delta = event.shiftKey ? 40 : 10;
        const directions: Record<string, [number, number]> = {
          ArrowLeft: [-delta, 0],
          ArrowRight: [delta, 0],
          ArrowUp: [0, -delta],
          ArrowDown: [0, delta],
        };
        const direction = directions[event.key];
        if (direction) {
          event.preventDefault();
          onResize({ width: size.width + direction[0], height: size.height + direction[1] });
        }
      }}
    />
  );
}
