import type { ChangeEvent, KeyboardEvent } from "react";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, TextInput } from "react95-tailwind";

import { AudioButton } from "@/components/AudioButton";
import { Flex } from "@/components/Styled";

import type { ClippyChatActions, ClippyChatState } from "./useClippy";
import { splitEmphasis } from "./words";
import styles from "./ClippyDialog.module.scss";

// Reading time: a base wait plus time per character.
const READ_BASE_MS = 3500;
const READ_PER_CHAR_MS = 65;

// Longest message list before it scrolls inside its own inset field.
const LOG_MAX_PX = 150;
// Border, outer padding and inner padding around the message list.
const LOG_CHROME_PX = 24;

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
  onClose?: () => void;
  className: string;
}

export function ClippyRemarkActions({
  followLabelKey,
  onFollow,
  onSendAway,
  onDismiss,
  onClose,
  className,
}: ClippyRemarkActionsProps) {
  const { t } = useTranslation("clippy");
  return (
    <div
      className={className}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "Escape" || !onClose) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {followLabelKey && onFollow && (
        <AudioButton className={styles.button} onClick={onFollow}>
          {t(`actions.${followLabelKey}`)}
        </AudioButton>
      )}

      {onSendAway && (
        <AudioButton className={styles.button} onClick={onSendAway}>
          {t("actions.sendAway")}
        </AudioButton>
      )}

      <AudioButton className={styles.button} onClick={onDismiss}>
        {t("actions.dismiss")}
      </AudioButton>
    </div>
  );
}

interface ClippyComposerProps {
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur?: () => void;
  onSubmit: () => void;
  showClose: boolean;
  onClose?: () => void;
}

function ClippyComposer({
  value,
  busy,
  onChange,
  onFocus,
  onBlur,
  onSubmit,
  showClose,
  onClose,
}: ClippyComposerProps) {
  const { t } = useTranslation("clippy");
  return (
    <Flex
      as="form"
      gap={4}
      align="stretch"
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      onKeyDown={(event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key !== "Escape" || !onClose) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <TextInput
        className={styles.input}
        value={value}
        placeholder={t("actions.ask")}
        aria-label={t("actions.ask")}
        autoComplete="off"
        spellCheck={false}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value)}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      <AudioButton type="submit" className={styles.button} disabled={busy}>
        {t("actions.send")}
      </AudioButton>
      {showClose && onClose && (
        <AudioButton
          type="button"
          className={styles.button}
          aria-label={t("actions.close")}
          title={t("actions.close")}
          onClick={onClose}
        >
          ×
        </AudioButton>
      )}
    </Flex>
  );
}

function ClippyMessageText({ text }: { text: string }) {
  return (
    <>
      {splitEmphasis(text).map((segment, index) => {
        const Tag = segment.stress === "none" ? "span" : segment.stress;
        return <Tag key={index}>{segment.text}</Tag>;
      })}
    </>
  );
}

function ClippyChat({
  chat,
  actions,
  onClose,
}: {
  chat: ClippyChatState;
  actions: ClippyChatActions;
  onClose?: () => void;
}) {
  const { t } = useTranslation("clippy");
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [logHeight, setLogHeight] = useState(0);
  const { messages, offers, busy, failed } = chat;

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.min(el.offsetHeight, LOG_MAX_PX) + LOG_CHROME_PX;
      setLogHeight((previous) => (Math.abs(previous - next) < 1 ? previous : next));
      const scroller = scrollRef.current?.firstElementChild as HTMLElement | null;
      if (scroller) scroller.scrollTo({ top: scroller.scrollHeight });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [messages]);

  // Keep the newest message in view whenever the log, its height or the offers change.
  useLayoutEffect(() => {
    const scroller = scrollRef.current?.firstElementChild as HTMLElement | null;
    if (!scroller) return;
    scroller.scrollTo({ top: scroller.scrollHeight });
  }, [messages, logHeight, offers, busy, failed]);

  const hasOffers =
    offers.buttons.length > 0 || offers.suggestions.length > 0 || offers.change !== null;
  const change = offers.change;

  return (
    <Flex
      direction="column"
      gap={8}
      className={styles.chat}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "Escape" || !onClose) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <ScrollView
        ref={scrollRef}
        scrollbars="drawn"
        style={{ height: logHeight || undefined, flex: "0 1 auto", minHeight: 0 }}
      >
        <div ref={contentRef}>
          <Flex role="log" aria-live="polite" direction="column" gap={4}>
            {messages.map((message) =>
              message.from === "visitor" ? (
                <p key={message.id} className={styles.visitor}>
                  {message.text}
                </p>
              ) : (
                <p key={message.id} className={styles.clippy}>
                  <ClippyMessageText text={message.text} />
                </p>
              ),
            )}
          </Flex>
        </div>
      </ScrollView>

      {failed && (
        <p role="alert" className={styles.error}>
          {t("actions.answerError")}
        </p>
      )}

      {hasOffers && (
        <Flex wrap="wrap" gap={4}>
          {offers.buttons.map((button) => (
            <AudioButton
              key={"button-" + button.id}
              className={styles.button}
              disabled={busy}
              onClick={() => actions.onPress(button)}
            >
              {button.label}
            </AudioButton>
          ))}
          {offers.suggestions.map((suggestion) => (
            <AudioButton
              key={"suggestion-" + suggestion.id}
              className={styles.button}
              disabled={busy}
              onClick={() => actions.onChoose(suggestion.id, suggestion.label)}
            >
              {suggestion.label}
            </AudioButton>
          ))}
          {change && (
            <AudioButton
              key={"change-" + change.lang}
              className={styles.button}
              disabled={busy}
              onClick={() => actions.onChangeLanguage(change.lang)}
            >
              {change.label}
            </AudioButton>
          )}
        </Flex>
      )}
    </Flex>
  );
}

export interface ClippyDialogProps {
  text: string;
  fromClick: boolean;
  followLabelKey?: string;
  onFollow?: () => void;
  onSendAway?: () => void;
  onDismiss: () => void;
  chat: ClippyChatState;
  draft: string;
  actions: ClippyChatActions;
  onFocus: () => void;
  onBlur?: () => void;
  onClose?: () => void;
  textClassName: string;
  actionsClassName: string;
}

export function ClippyDialog({
  text,
  fromClick,
  followLabelKey,
  onFollow,
  onSendAway,
  onDismiss,
  chat,
  draft,
  actions,
  onFocus,
  onBlur,
  onClose,
  textClassName,
  actionsClassName,
}: ClippyDialogProps) {
  return (
    <>
      {chat.active ? (
        <>
          <ClippyChat chat={chat} actions={actions} onClose={onClose} />
          <ClippyComposer
            value={draft}
            busy={chat.busy}
            onChange={actions.onDraft}
            onFocus={onFocus}
            onBlur={onBlur}
            onSubmit={actions.onSubmit}
            showClose
            onClose={onClose}
          />
        </>
      ) : (
        <>
          <ClippyRemarkText text={text} className={textClassName} />
          {fromClick && (
            <ClippyComposer
              value={draft}
              busy={chat.busy}
              onChange={actions.onDraft}
              onFocus={onFocus}
              onBlur={onBlur}
              onSubmit={actions.onSubmit}
              showClose={false}
              onClose={onClose}
            />
          )}
          <ClippyRemarkActions
            className={actionsClassName}
            followLabelKey={followLabelKey}
            onFollow={onFollow}
            onSendAway={onSendAway}
            onDismiss={onDismiss}
            onClose={onClose}
          />
        </>
      )}
    </>
  );
}
