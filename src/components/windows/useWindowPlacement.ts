import type { RefObject } from "react";

import { useLayoutEffect, useRef, useState } from "react";

import { malwareIcon } from "@/config/desktop";
import type { WindowPlacement } from "@/config/windows";

type Point = { x: number; y: number };

const edgeGap = 16;
const cascadeOffset = 24;
const cascadeLength = 8;
/** With less room than this beside several icon columns, windows start beside the first one. */
const minRoomBesideIcons = 340;

/** The icon grid fills the desktop under the navbar. */
function findIconGrid(root: HTMLElement) {
  return root.closest("main")?.querySelector<HTMLElement>("[data-desktop-icons]");
}

function cascadeStart(grid: HTMLElement, area: DOMRect): Point {
  // Layout offsets, because Winamp's desktop effects move the icons on screen. The malware icon
  // sits alone at the right edge.
  const icons = [...grid.querySelectorAll<HTMLElement>("[data-desktop-icon]")]
    .filter((icon) => icon.dataset.desktopIcon !== malwareIcon.id)
    .map((icon) => icon.offsetLeft + icon.offsetWidth);
  const beside = (iconEdge: number) => area.left + iconEdge + edgeGap;
  const besideBlock = beside(Math.max(...icons));
  return {
    x: area.right - besideBlock < minRoomBesideIcons ? beside(Math.min(...icons)) : besideBlock,
    y: area.top + edgeGap,
  };
}

/** Moves the window left and up until it fits. One that is too large starts at the top left. */
function fitInside({ x, y }: Point, root: HTMLElement, area: DOMRect): Point {
  return {
    x: Math.max(area.left, Math.min(x, Math.floor(area.right - root.offsetWidth))),
    y: Math.max(area.top, Math.min(y, Math.floor(area.bottom - root.offsetHeight))),
  };
}

function openingPosition(root: HTMLElement, placement: WindowPlacement, cascadeIndex: number) {
  const grid = findIconGrid(root);
  if (!grid) {
    return { x: 0, y: 0 };
  }
  const area = grid.getBoundingClientRect();
  if (placement === "center") {
    const centered = {
      x: Math.round(area.left + (area.width - root.offsetWidth) / 2),
      y: Math.round(area.top + (area.height - root.offsetHeight) / 2),
    };
    return fitInside(centered, root, area);
  }
  const start = cascadeStart(grid, area);
  const offset = (cascadeIndex % cascadeLength) * cascadeOffset;
  return fitInside({ x: start.x + offset, y: start.y + offset }, root, area);
}

/**
 * Where a window is on the desktop. It is placed once, when `ready` says that it has its size, and
 * `position` is undefined until then. After that only the visitor moves it, except that a window
 * which grows past the edge of the desktop is moved back inside:
 * - "auto" windows until the visitor first moves them, for example when an image loads.
 * - "app" windows always, because they set their own size, also when the viewport shrinks.
 */
export function useWindowPlacement(
  windowRef: RefObject<HTMLElement | null>,
  {
    placement,
    cascadeIndex,
    ready,
    enabled,
    keepInside,
  }: {
    placement: WindowPlacement;
    cascadeIndex: number;
    ready: boolean;
    /** False while the window is minimized or CSS alone positions it. */
    enabled: boolean;
    keepInside: "always" | "until-moved" | "never";
  },
) {
  const [position, setPosition] = useState<Point>();
  const [moved, setMoved] = useState(false);
  const draggingRef = useRef(false);
  const draggedToRef = useRef<Point | undefined>(undefined);
  const placed = position !== undefined;

  useLayoutEffect(() => {
    if (enabled && ready && !placed && windowRef.current) {
      setPosition(openingPosition(windowRef.current, placement, cascadeIndex));
    }
  }, [enabled, ready, placed, windowRef, placement, cascadeIndex]);

  const followsSize = keepInside === "always" || (keepInside === "until-moved" && !moved);
  useLayoutEffect(() => {
    const root = windowRef.current;
    const grid = root && findIconGrid(root);
    if (!enabled || !placed || !followsSize || !root || !grid) {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (draggingRef.current) {
        return;
      }
      setPosition((current) => {
        if (!current) {
          return current;
        }
        const next = fitInside(current, root, grid.getBoundingClientRect());
        return next.x === current.x && next.y === current.y ? current : next;
      });
    });
    observer.observe(root);
    if (keepInside === "always") {
      observer.observe(grid);
    }
    return () => observer.disconnect();
  }, [enabled, placed, followsSize, keepInside, windowRef]);

  const startDrag = () => {
    draggingRef.current = true;
    draggedToRef.current = undefined;
  };

  const drag = ({ x, y }: Point) => {
    draggedToRef.current = { x, y };
  };

  // Uses the last move, because the position that react-draggable reports on release can be older.
  const endDrag = () => {
    draggingRef.current = false;
    if (draggedToRef.current) {
      setPosition(draggedToRef.current);
      setMoved(true);
    }
  };

  return { position, startDrag, drag, endDrag };
}
