import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button, Window, WindowHeader } from "react95-tailwind";

import { WindowTitleText } from "./WindowTitleText";

import styles from "./MessageBox.module.scss";

interface MessageBoxProps {
  title: string;
  children: ReactNode;
  /** The first one gets the focus. */
  buttons: { label: string; onClick: () => void }[];
  /** Escape. */
  onCancel: () => void;
}

/**
 * A question that covers the content of one window and leaves the rest of the desktop usable. The
 * parent must be positioned, and makes its other content `inert`.
 */
export function MessageBox({ title, children, buttons, onCancel }: MessageBoxProps) {
  const id = useId();
  const buttonsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    buttonsRef.current?.querySelector("button")?.focus();
  }, []);

  return (
    <div className={styles.cover}>
      <Window
        className={styles.box}
        role="alertdialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          onCancel();
        }}
      >
        <WindowHeader id={`${id}-title`}>
          <WindowTitleText>{title}</WindowTitleText>
        </WindowHeader>
        <div className={styles.message}>
          <img src="/icon/dialog_warning.ico" alt="" />
          <p id={`${id}-message`}>{children}</p>
        </div>
        <div ref={buttonsRef} className={styles.buttons}>
          {buttons.map((button) => (
            <Button key={button.label} onClick={button.onClick}>
              {button.label}
            </Button>
          ))}
        </div>
      </Window>
    </div>
  );
}
