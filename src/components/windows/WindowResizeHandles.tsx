import type { PointerEvent as ReactPointerEvent } from "react";

import clsx from "clsx";

import type { ResizeHandle } from "@/utils/windowResize";

import styles from "./Window.module.scss";

const resizeHandles: ReadonlyArray<ResizeHandle> = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

const handleClasses: Record<ResizeHandle, string | undefined> = {
  n: styles.handleN,
  s: styles.handleS,
  e: styles.handleE,
  w: styles.handleW,
  ne: styles.handleNe,
  nw: styles.handleNw,
  se: styles.handleSe,
  sw: styles.handleSw,
};

export type WindowResizeHandlesProps = {
  onHandlePointerDown: (handle: ResizeHandle, event: ReactPointerEvent<HTMLDivElement>) => void;
};

/** Decorative strips on the window frame that pull the window's edges and corners. */
export function WindowResizeHandles({ onHandlePointerDown }: WindowResizeHandlesProps) {
  return (
    <>
      {resizeHandles.map((handle) => (
        <div
          key={handle}
          data-resize-handle={handle}
          aria-hidden="true"
          className={clsx(styles.handle, handleClasses[handle])}
          onPointerDown={(event) => onHandlePointerDown(handle, event)}
        />
      ))}
    </>
  );
}
