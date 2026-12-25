import type { RefObject } from "react";

import { useLayoutEffect, useRef, useState } from "react";

import { malwareIcon } from "@/config/desktop";
import type { WindowPlacement } from "@/config/windows";
import type { WindowArea, WindowBounds, WindowLimits } from "@/utils/windowBounds";
import { clampWindowPlace, windowBounds } from "@/utils/windowBounds";

import styles from "./Window.module.scss";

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

function findTitleBar(root: HTMLElement, isAppChrome: boolean) {
  return root.querySelector<HTMLElement>(
    isAppChrome ? "[data-window-drag-handle]" : `.${styles.header}`,
  );
}

function measureLimits(root: HTMLElement, isAppChrome: boolean): WindowLimits | undefined {
  const grid = findIconGrid(root);
  if (!grid) {
    return undefined;
  }
  const area = grid.getBoundingClientRect();
  const header = findTitleBar(root, isAppChrome);
  return {
    area: { left: area.left, top: area.top, right: area.right, bottom: area.bottom },
    size: { width: root.offsetWidth, height: root.offsetHeight },
    titleBarHeight: header
      ? header.getBoundingClientRect().bottom - root.getBoundingClientRect().top
      : 0,
    staysInside: isAppChrome,
  };
}

function sameBounds(current: WindowBounds | undefined, next: WindowBounds) {
  return (
    current !== undefined &&
    current.left === next.left &&
    current.top === next.top &&
    current.right === next.right &&
    current.bottom === next.bottom
  );
}

function cascadeStart(grid: HTMLElement, area: WindowArea): Point {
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

/** Opens with the whole window inside, then keeps the place within the drag bounds too. */
function openingPosition(
  root: HTMLElement,
  placement: WindowPlacement,
  cascadeIndex: number,
  limits: WindowLimits,
): Point {
  const grid = findIconGrid(root);
  if (!grid) {
    return { x: 0, y: 0 };
  }
  const area = limits.area;
  const inside = { ...limits, staysInside: true };
  if (placement === "center") {
    const centered = {
      x: Math.round(area.left + (area.right - area.left - limits.size.width) / 2),
      y: Math.round(area.top + (area.bottom - area.top - limits.size.height) / 2),
    };
    return clampWindowPlace(clampWindowPlace(centered, inside), limits);
  }
  const start = cascadeStart(grid, area);
  const offset = (cascadeIndex % cascadeLength) * cascadeOffset;
  const wanted = { x: start.x + offset, y: start.y + offset };
  return clampWindowPlace(clampWindowPlace(wanted, inside), limits);
}

/**
 * Where a window is on the desktop. It is placed once, when `ready` says that it has its size, and
 * `position` is undefined until then. After that the visitor moves it within `bounds`, except that
 * when the desktop or the window resizes the window is moved back just enough to keep its title bar
 * reachable (`windowBounds.ts`):
 * - "always" and unmoved "until-moved" windows keep the whole window inside, for example when an
 *   image loads or the viewport shrinks.
 * - moved "until-moved" and "never" windows only keep the title bar reachable.
 */
export function useWindowPlacement(
  windowRef: RefObject<HTMLElement | null>,
  {
    placement,
    cascadeIndex,
    ready,
    enabled,
    keepInside,
    isAppChrome,
  }: {
    placement: WindowPlacement;
    cascadeIndex: number;
    ready: boolean;
    /** False while the window is minimized or CSS alone positions it. */
    enabled: boolean;
    keepInside: "always" | "until-moved" | "never";
    isAppChrome: boolean;
  },
) {
  const [position, setPosition] = useState<Point>();
  const [bounds, setBounds] = useState<WindowBounds>();
  const [moved, setMoved] = useState(false);
  const draggingRef = useRef(false);
  const draggedToRef = useRef<Point | undefined>(undefined);
  const placed = position !== undefined;
  const keepsWhole = keepInside === "always" || (keepInside === "until-moved" && !moved);

  useLayoutEffect(() => {
    if (enabled && ready && !placed && windowRef.current) {
      const root = windowRef.current;
      const limits = measureLimits(root, isAppChrome);
      setPosition(limits ? openingPosition(root, placement, cascadeIndex, limits) : { x: 0, y: 0 });
      if (limits) {
        setBounds(windowBounds(limits));
      }
    }
  }, [enabled, ready, placed, windowRef, placement, cascadeIndex, isAppChrome]);

  useLayoutEffect(() => {
    const root = windowRef.current;
    const grid = root && findIconGrid(root);
    if (!enabled || !placed || !root || !grid) {
      return;
    }

    const refresh = () => {
      const limits = measureLimits(root, isAppChrome);
      if (!limits) {
        return;
      }
      const nextBounds = windowBounds(limits);
      setBounds((current) => (sameBounds(current, nextBounds) ? current : nextBounds));
      if (draggingRef.current) {
        return;
      }
      setPosition((current) => {
        if (!current) {
          return current;
        }
        const next = clampWindowPlace(current, { ...limits, staysInside: keepsWhole });
        return next.x === current.x && next.y === current.y ? current : next;
      });
    };

    const header = findTitleBar(root, isAppChrome);
    const observer = new ResizeObserver(refresh);
    observer.observe(root);
    observer.observe(grid);
    if (header) {
      observer.observe(header);
    }
    refresh();
    return () => observer.disconnect();
  }, [enabled, placed, keepsWhole, isAppChrome, windowRef]);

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
    const draggedTo = draggedToRef.current;
    draggedToRef.current = undefined;
    if (!draggedTo || (position && position.x === draggedTo.x && position.y === draggedTo.y)) {
      return;
    }
    setPosition(draggedTo);
    setMoved(true);
  };

  return { position, bounds, startDrag, drag, endDrag };
}
