import type { ReactNode } from "react";

import { Frame } from "react95-tailwind";

import { Flex } from "@/components/Styled";

import styles from "./WindowBars.module.scss";

/** Links under a window's content, spread over its width. */
export function WindowFooter({ children }: { children: ReactNode }) {
  return (
    <Frame variant="well" className={styles.footer} data-window-footer="">
      <Flex gap={12} justify="space-between">
        {children}
      </Flex>
    </Frame>
  );
}
