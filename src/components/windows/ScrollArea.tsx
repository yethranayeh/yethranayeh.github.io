import type { ReactNode, RefObject } from "react";

import clsx from "clsx";
import { Scrollbars, type ScrollbarsVariant } from "react95-tailwind";

import styles from "./ScrollArea.module.scss";

/**
 * Positioned wrapper that draws Windows 95 scrollbars over its scrolling child.
 * The wrapper adds no frame, padding or background; callers pass the layout class.
 */
export function ScrollArea({
  target,
  variant = "default",
  className,
  children,
}: {
  target: RefObject<HTMLElement | null>;
  variant?: ScrollbarsVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={clsx(styles.scrollArea, className)}>
      {children}
      <Scrollbars target={target} variant={variant} />
    </div>
  );
}
