import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AudioButton } from "@/components/AudioButton";

import { splitEmphasis } from "./words";
import styles from "./ClippyBubble.module.scss";

interface ClippyBubbleProps {
  text: string;
  /** Key under clippy.json `actions`, such as "openIt". */
  followLabelKey?: string;
  onFollow?: () => void;
  onDismiss: () => void;
  /** Called when the reading time is over, like the prototype's `read`. */
  onRead?: () => void;
}

// The prototype's reading time: a base wait plus time per character.
const READ_BASE_MS = 3500;
const READ_PER_CHAR_MS = 65;

export function ClippyBubble({
  text,
  followLabelKey,
  onFollow,
  onDismiss,
  onRead,
}: ClippyBubbleProps) {
  const { t } = useTranslation("clippy");
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onReadRef = useRef(onRead);
  // The wait belongs to the bubble as it appeared; another language does not restart it.
  const [wait] = useState(() => READ_BASE_MS + text.length * READ_PER_CHAR_MS);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  const start = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => onReadRef.current?.(), wait);
  }, [wait]);

  useEffect(() => {
    start();
    return () => clearTimeout(timerRef.current);
  }, [start]);

  const pause = useCallback(() => {
    clearTimeout(timerRef.current);
  }, []);

  return (
    <div
      className={styles.bubble}
      onPointerEnter={pause}
      onPointerLeave={start}
    >
      <p className={styles.text} role="status" aria-live="polite">
        {splitEmphasis(text).map((segment, index) => {
          const Tag = segment.stress === "none" ? "span" : segment.stress;
          return <Tag key={index}>{segment.text}</Tag>;
        })}
      </p>

      <div className={styles.actions}>
        {followLabelKey && onFollow && (
          <AudioButton className={styles.tipButton} onClick={onFollow}>
            {t(`actions.${followLabelKey}`)}
          </AudioButton>
        )}

        <AudioButton className={styles.tipButton} onClick={onDismiss}>
          {t("actions.dismiss")}
        </AudioButton>
      </div>
    </div>
  );
}
