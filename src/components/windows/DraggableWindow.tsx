import type { ButtonProps } from "react95";
import type {
  CSSProperties,
  ComponentProps,
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  PropsWithChildren,
} from "react";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Draggable from "react-draggable";
import { Window, WindowHeader } from "react95";

import { useIsMobile } from "@/hooks/useIsMobile";
import { Flex } from "../Styled";
import { WindowTitleText } from "./WindowTitleText";
import { MinimizeButton } from "./MinimizeButton";
import { CloseButton } from "./CloseButton";
import { HelpButton } from "./HelpButton";
import { HelpBubble } from "./HelpBubble";

import styles from "./Window.module.scss";

export type DraggableWindowProps = PropsWithChildren<{
  title: string;
  windowId?: string;
  isActive?: boolean;
  isMinimized?: boolean;
  focusRequestVersion?: number;
  onActivate?: (requestFocus: boolean) => void;
  helpText?: string;
  slotProps?: {
    draggable?: ComponentProps<typeof Draggable>;
    window?: ComponentProps<typeof Window>;
    header?: ComponentProps<typeof WindowHeader>;
    minimizeButton?: ButtonProps;
    closeButton?: ButtonProps;
    helpButton?: ButtonProps;
  };
}>;

function focusTaskbarButton(windowId: string) {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-window-taskbar-id]");
  const button = [...buttons].find((candidate) => candidate.dataset.windowTaskbarId === windowId);
  button?.focus();
}

export const DraggableWindow = ({
  title,
  windowId,
  isActive,
  isMinimized = false,
  focusRequestVersion = 0,
  onActivate,
  helpText,
  slotProps,
  children,
}: DraggableWindowProps) => {
  const { t } = useTranslation("content");
  const windowRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedElementRef = useRef<HTMLElement | null>(null);
  const handledFocusRequestRef = useRef(0);
  const headerPointerDownRef = useRef(false);
  const dragStartedRef = useRef(false);
  const isMobile = useIsMobile();
  const [showHelp, setShowHelp] = useState(false);

  const baseStyle: CSSProperties = slotProps?.window?.style ?? {};
  const windowStyle: CSSProperties = isMobile
    ? (({ minWidth: _mw, maxWidth: _xw, width: _w, ...rest }) => rest as CSSProperties)(baseStyle)
    : baseStyle;
  const headerIsActive = isActive ?? slotProps?.header?.active ?? true;

  useLayoutEffect(() => {
    if (!focusRequestVersion || focusRequestVersion === handledFocusRequestRef.current) {
      return;
    }
    handledFocusRequestRef.current = focusRequestVersion;
    if (!isActive) {
      return;
    }

    const windowElement = windowRef.current;
    const currentFocus = document.activeElement;
    if (windowElement && currentFocus && windowElement.contains(currentFocus)) {
      return;
    }

    const lastFocusedElement = lastFocusedElementRef.current;
    if (lastFocusedElement?.isConnected && windowElement?.contains(lastFocusedElement)) {
      lastFocusedElement.focus({ preventScroll: true });
      if (document.activeElement === lastFocusedElement) {
        return;
      }
    }

    if (windowId) {
      focusTaskbarButton(windowId);
    }
  }, [focusRequestVersion, isActive, windowId]);

  const handlePointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    slotProps?.window?.onPointerDownCapture?.(event);

    const startedOnHeader =
      event.target instanceof Element && event.target.closest(`.${styles.header}`) !== null;
    headerPointerDownRef.current = startedOnHeader;
    if (!startedOnHeader) {
      onActivate?.(true);
    }
  };

  const handlePointerUpCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    slotProps?.window?.onPointerUpCapture?.(event);

    if (!headerPointerDownRef.current) {
      return;
    }

    headerPointerDownRef.current = false;
    if (!dragStartedRef.current) {
      onActivate?.(true);
    }
  };

  const handleFocusCapture = (event: ReactFocusEvent<HTMLDivElement>) => {
    slotProps?.window?.onFocusCapture?.(event);
    if (event.target instanceof HTMLElement && event.target !== windowRef.current) {
      lastFocusedElementRef.current = event.target;
    }
    onActivate?.(false);
  };

  const handleDragStart: NonNullable<ComponentProps<typeof Draggable>["onStart"]> = (
    event,
    data,
  ) => {
    const shouldStart = slotProps?.draggable?.onStart?.(event, data);
    if (shouldStart === false) {
      return false;
    }

    dragStartedRef.current = true;
    onActivate?.(true);
    return shouldStart;
  };

  const handleDragStop: NonNullable<ComponentProps<typeof Draggable>["onStop"]> = (event, data) => {
    dragStartedRef.current = false;
    headerPointerDownRef.current = false;
    return slotProps?.draggable?.onStop?.(event, data);
  };

  return (
    <Draggable
      defaultPosition={{ x: 50, y: 100 }}
      {...slotProps?.draggable}
      {...(isMobile && { defaultPosition: { x: 0, y: 0 }, disabled: true })}
      onStart={handleDragStart}
      onStop={handleDragStop}
      bounds="main"
      handle={"." + styles.header}
      nodeRef={windowRef}
    >
      <Window
        ref={windowRef}
        data-testid={`window-${title}`}
        data-desktop-window=""
        {...slotProps?.window}
        className={[styles.window, slotProps?.window?.className, isMinimized && styles.minimized]
          .filter(Boolean)
          .join(" ")}
        onPointerDownCapture={handlePointerDownCapture}
        onPointerUpCapture={handlePointerUpCapture}
        onFocusCapture={handleFocusCapture}
        style={windowStyle}
      >
        <WindowHeader className={styles.header} {...slotProps?.header} active={headerIsActive}>
          <WindowTitleText>{title}</WindowTitleText>
          <Flex gap={4}>
            {helpText && (
              <div className={styles.helpContainer}>
                <HelpButton
                  aria-label={t("windowControls.help")}
                  onClick={() => setShowHelp((prev) => !prev)}
                  {...slotProps?.helpButton}
                />
                {showHelp && <HelpBubble text={helpText} onDismiss={() => setShowHelp(false)} />}
              </div>
            )}
            <Flex>
              {slotProps?.minimizeButton && (
                <MinimizeButton
                  aria-label={t("windowControls.minimize")}
                  {...slotProps.minimizeButton}
                />
              )}
            </Flex>
            <CloseButton aria-label={t("windowControls.close")} {...slotProps?.closeButton} />
          </Flex>
        </WindowHeader>

        {children}
      </Window>
    </Draggable>
  );
};
