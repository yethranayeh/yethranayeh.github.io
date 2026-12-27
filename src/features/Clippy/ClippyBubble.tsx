import type { CSSProperties, Ref } from "react";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AudioButton } from "@/components/AudioButton";

import type { BubbleSide } from "./place";
import { splitEmphasis } from "./words";
import styles from "./ClippyBubble.module.scss";

// Reading time: a base wait plus time per character.
const READ_BASE_MS = 3500;
const READ_PER_CHAR_MS = 65;

// Starts the reading-time wait and pauses or resumes it on hover and on a tap.
export function useReadingTime(text: string, onRead?: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onReadRef = useRef(onRead);
  // The wait belongs to the remark as it appeared; another language does not restart it.
  const [wait] = useState(() => READ_BASE_MS + text.length * READ_PER_CHAR_MS);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  const start = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => onReadRef.current?.(), wait);
  }, [wait]);

  const pause = useCallback(() => {
    clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    start();
    return () => clearTimeout(timerRef.current);
  }, [start]);

  return { start, pause };
}

export function ClippyRemarkText({ text, className }: { text: string; className: string }) {
  return (
    <p className={className} role="status" aria-live="polite">
      {splitEmphasis(text).map((segment, index) => {
        const Tag = segment.stress === "none" ? "span" : segment.stress;
        return <Tag key={index}>{segment.text}</Tag>;
      })}
    </p>
  );
}

interface ClippyRemarkActionsProps {
  /** Key under clippy.json `actions`, such as "openIt". */
  followLabelKey?: string;
  onFollow?: () => void;
  onSendAway?: () => void;
  onDismiss: () => void;
  className: string;
}

export function ClippyRemarkActions({
  followLabelKey,
  onFollow,
  onSendAway,
  onDismiss,
  className,
}: ClippyRemarkActionsProps) {
  const { t } = useTranslation("clippy");
  return (
    <div className={className}>
      {followLabelKey && onFollow && (
        <AudioButton className={styles.tipButton} onClick={onFollow}>
          {t(`actions.${followLabelKey}`)}
        </AudioButton>
      )}

      {onSendAway && (
        <AudioButton className={styles.tipButton} onClick={onSendAway}>
          {t("actions.sendAway")}
        </AudioButton>
      )}

      <AudioButton className={styles.tipButton} onClick={onDismiss}>
        {t("actions.dismiss")}
      </AudioButton>
    </div>
  );
}

interface ClippyBubbleProps {
  text: string;
  followLabelKey?: string;
  onFollow?: () => void;
  /** Closes the bubble. */
  onDismiss: () => void;
  /** Sends him away. Only there while the visitor dismisses one remark after another. */
  onSendAway?: () => void;
  /** Called when the reading time is over. */
  onRead?: () => void;
  boxRef?: Ref<HTMLDivElement>;
  side?: BubbleSide;
  small?: boolean;
  style?: CSSProperties;
}

export function ClippyBubble({
  text,
  followLabelKey,
  onFollow,
  onDismiss,
  onSendAway,
  onRead,
  boxRef,
  side,
  small,
  style,
}: ClippyBubbleProps) {
  const { start, pause } = useReadingTime(text, onRead);

  return (
    <div
      ref={boxRef}
      className={styles.bubble}
      data-side={side}
      data-small={small ? "true" : undefined}
      style={style}
      onPointerEnter={pause}
      onPointerLeave={start}
    >
      <ClippyRemarkText text={text} className={styles.text} />

      <ClippyRemarkActions
        className={styles.actions}
        followLabelKey={followLabelKey}
        onFollow={onFollow}
        onSendAway={onSendAway}
        onDismiss={onDismiss}
      />
    </div>
  );
}
