import type { ReactNode } from "react";

import clsx from "clsx";

import styles from "./WindowBars.module.scss";

export function StatusBar({ multiline, children }: { multiline?: boolean; children: ReactNode }) {
  return (
    <div className={clsx(styles.statusBar, multiline && styles.multiline)} data-window-status="">
      {children}
    </div>
  );
}

interface CellProps {
  id?: string;
  role?: "status";
  "aria-live"?: "polite";
  /** Takes the free width. */
  grow?: boolean;
  /** Fixes the width and centres the content. */
  width?: number;
  maxWidth?: number;
  /** Text gets a tooltip with its full length. A cell with an empty string draws no box. */
  children: ReactNode;
}

function Cell({ grow, width, maxWidth, children, ...props }: CellProps) {
  return (
    <span
      className={clsx(styles.statusCell, grow && styles.grow, width !== undefined && styles.fixed)}
      style={{ width, maxWidth }}
      title={typeof children === "string" ? children.trim() || undefined : undefined}
      {...props}
    >
      <span className={styles.statusText}>{children}</span>
    </span>
  );
}

StatusBar.Cell = Cell;
