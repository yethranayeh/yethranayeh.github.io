import type { ReactNode } from "react";
import { useRef } from "react";

import clsx from "clsx";
import { WindowContent } from "react95-tailwind";

import { ScrollArea } from "./ScrollArea";
import styles from "./WindowBody.module.scss";

/** Padded content region that scrolls when its window reaches the viewport cap. */
export function WindowBody({
  as,
  className,
  children,
}: {
  as?: "article";
  className?: string;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <ScrollArea target={contentRef} className={styles.bodyArea}>
      <WindowContent ref={contentRef} as={as} className={clsx(styles.body, className)}>
        {children}
      </WindowContent>
    </ScrollArea>
  );
}
