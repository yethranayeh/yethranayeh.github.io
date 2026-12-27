import type { CSSProperties, Ref } from "react";

import { useEffect, useRef } from "react";

import type { BubbleSide } from "./place";
import type { ClippyChatActions, ClippyChatState } from "./useClippy";
import { ClippyDialog, useReadingTime } from "./ClippyDialog";
import styles from "./ClippyBubble.module.scss";

interface ClippyBubbleProps {
  text: string;
  fromClick?: boolean;
  followLabelKey?: string;
  onFollow?: () => void;
  /** Closes the bubble. */
  onDismiss: () => void;
  /** Sends him away. Only there while the visitor dismisses one remark after another. */
  onSendAway?: () => void;
  /** Called when the reading time is over. */
  onRead?: () => void;
  chat: ClippyChatState;
  draft: string;
  actions: ClippyChatActions;
  /** Closes the typed conversation or the bubble from its field. */
  onClose?: () => void;
  boxRef?: Ref<HTMLDivElement>;
  side?: BubbleSide;
  small?: boolean;
  style?: CSSProperties;
}

export function ClippyBubble({
  text,
  fromClick = false,
  followLabelKey,
  onFollow,
  onDismiss,
  onSendAway,
  onRead,
  chat,
  draft,
  actions,
  onClose,
  boxRef,
  side,
  small,
  style,
}: ClippyBubbleProps) {
  const { start, pause } = useReadingTime(text, onRead);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (chat.active) pause();
  }, [chat.active, pause]);

  const handlePointerEnter = () => {
    hoveredRef.current = true;
    pause();
  };

  const handlePointerLeave = () => {
    hoveredRef.current = false;
    if (!chat.active && !focusedRef.current) start();
  };

  const handleFocus = () => {
    focusedRef.current = true;
    pause();
    actions.onFocus();
  };

  const handleBlur = () => {
    focusedRef.current = false;
    if (!chat.active && !hoveredRef.current) start();
  };

  return (
    <div
      ref={boxRef}
      className={styles.bubble}
      data-side={side}
      data-small={small ? "true" : undefined}
      data-chat={fromClick || chat.active ? "true" : undefined}
      style={style}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <ClippyDialog
        text={text}
        fromClick={fromClick}
        followLabelKey={followLabelKey}
        onFollow={onFollow}
        onSendAway={onSendAway}
        onDismiss={onDismiss}
        chat={chat}
        draft={draft}
        actions={actions}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClose={onClose}
        textClassName={styles.text}
        actionsClassName={styles.actions}
      />
    </div>
  );
}
