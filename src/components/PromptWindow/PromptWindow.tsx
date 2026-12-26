import { Window, WindowHeader } from "react95-tailwind";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { CloseButton } from "@/components/windows/CloseButton";

import styles from "./PromptWindow.module.scss";

export type PromptLine = {
  text: string;
  /** Delay before this line appears, ms. */
  delay: number;
  tone?: "warn" | "dim";
};

const HANDOVER_MS = 620;

type PromptWindowProps = {
  lines: PromptLine[];
  onDone: () => void;
  onCancel: () => void;
  waitForLastLine?: Promise<unknown>;
  showAllAtOnce?: boolean;
};

export function PromptWindow({
  lines,
  onDone,
  onCancel,
  waitForLastLine,
  showAllAtOnce = false,
}: PromptWindowProps) {
  const { t } = useTranslation("content");
  const [visible, setVisible] = useState(() => (showAllAtOnce ? lines.length : 0));
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (visible >= lines.length) {
      if (waitForLastLine) {
        let cancelled = false;
        let timer: number | undefined;
        const proceed = () => {
          if (cancelled) return;
          timer = window.setTimeout(onDone, HANDOVER_MS);
        };
        waitForLastLine.then(proceed, proceed);
        return () => {
          cancelled = true;
          if (timer !== undefined) window.clearTimeout(timer);
        };
      }

      const timer = window.setTimeout(onDone, HANDOVER_MS);
      return () => window.clearTimeout(timer);
    }

    if (visible === lines.length - 1 && waitForLastLine) {
      let cancelled = false;
      let timer: number | undefined;
      const proceed = () => {
        if (cancelled) return;
        timer = window.setTimeout(() => setVisible((count) => count + 1), lines[visible].delay);
      };
      waitForLastLine.then(proceed, proceed);
      return () => {
        cancelled = true;
        if (timer !== undefined) window.clearTimeout(timer);
      };
    }

    const timer = window.setTimeout(() => setVisible((count) => count + 1), lines[visible].delay);
    return () => window.clearTimeout(timer);
  }, [visible, lines, waitForLastLine, onDone]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [visible]);

  return (
    <Window className={styles.window} style={{ width: "min(620px, calc(100vw - 32px))" }}>
      <WindowHeader className={styles.header}>
        <span>MS-DOS Prompt</span>
        <CloseButton onClick={onCancel} aria-label={t("windowControls.close")} />
      </WindowHeader>

      <div ref={bodyRef} className={styles.body} role="log" aria-live="polite">
        {lines.slice(0, visible).map((line, index) => (
          <div
            key={index}
            className={
              line.tone === "warn" ? styles.warn : line.tone === "dim" ? styles.dim : undefined
            }
          >
            {line.text || "\u00a0"}
          </div>
        ))}
        <span className={styles.caret} aria-hidden>
          _
        </span>
      </div>
    </Window>
  );
}
