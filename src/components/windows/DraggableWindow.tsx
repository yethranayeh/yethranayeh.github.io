import type { ButtonProps } from "react95";
import type {
  CSSProperties,
  ComponentProps,
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  PropsWithChildren,
} from "react";

import clsx from "clsx";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Draggable from "react-draggable";
import { Window, WindowHeader } from "react95";

import type { WindowLayout } from "@/config/windows";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Flex } from "../Styled";
import { WindowTitleText } from "./WindowTitleText";
import { MinimizeButton } from "./MinimizeButton";
import { CloseButton } from "./CloseButton";
import { HelpButton } from "./HelpButton";
import { HelpBubble } from "./HelpBubble";

import styles from "./Window.module.scss";
import { WindowContext } from "./WindowContext";

export type DraggableWindowProps = PropsWithChildren<{
  chrome?: "shell" | "app";
  title: string;
  windowId?: string;
  isActive?: boolean;
  isMinimized?: boolean;
  focusRequestVersion?: number;
  onActivate?: (requestFocus: boolean) => void;
  /** The ? button only shows when there is text. */
  helpText?: string;
  minimizable?: boolean;
  layout?: WindowLayout;
  fillHeightOnMobile?: boolean;
  defaultPosition?: { x: number; y: number };
  slotProps?: {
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

function layoutVariables(layout: WindowLayout) {
  if (layout.kind === "fullscreen") {
    return undefined;
  }
  return {
    "--window-width": layout.width,
    ...(layout.kind === "sized" && {
      "--window-height": layout.height,
      "--window-min-width": layout.minWidth && `${layout.minWidth}px`,
      "--window-min-height": layout.minHeight && `${layout.minHeight}px`,
    }),
  } as CSSProperties;
}

export const DraggableWindow = ({
  title,
  chrome = "shell",
  windowId,
  isActive,
  isMinimized = false,
  focusRequestVersion = 0,
  onActivate,
  helpText,
  minimizable = true,
  layout = { kind: "auto" },
  fillHeightOnMobile = false,
  defaultPosition = { x: 50, y: 100 },
  slotProps,
  children,
}: DraggableWindowProps) => {
  const { t } = useTranslation("content");
  const windowContext = useContext(WindowContext);
  const windowRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedElementRef = useRef<HTMLElement | null>(null);
  const handledFocusRequestRef = useRef(0);
  const headerPointerDownRef = useRef(false);
  const dragStartedRef = useRef(false);
  const isMobile = useIsMobile();
  const isAppChrome = chrome === "app";
  const [showHelp, setShowHelp] = useState(false);
  const [appPosition, setAppPosition] = useState(defaultPosition);
  const trackAppPosition = isAppChrome && !isMobile;
  const isFixed = isMobile || layout.kind === "fullscreen";
  const headerIsActive = isActive ?? slotProps?.header?.active ?? true;

  useLayoutEffect(() => {
    const root = windowRef.current;
    const boundary = root?.closest("main");
    if (!trackAppPosition || isMinimized || !root || !boundary) {
      return;
    }

    // A client-drawn frame can change its outer dimensions without a drag.
    const observer = new ResizeObserver(() => {
      if (dragStartedRef.current) {
        return;
      }
      const maxX = Math.max(0, boundary.clientWidth - root.offsetWidth);
      const maxY = Math.max(0, boundary.clientHeight - root.offsetHeight);
      setAppPosition((position) => {
        const x = Math.min(position.x, maxX);
        const y = Math.min(position.y, maxY);
        return x === position.x && y === position.y ? position : { x, y };
      });
    });
    observer.observe(root);
    observer.observe(boundary);
    return () => observer.disconnect();
  }, [trackAppPosition, isMinimized]);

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
    const startedOnHeader =
      event.target instanceof Element &&
      event.target.closest(isAppChrome ? "[data-window-drag-handle]" : `.${styles.header}`) !==
        null;
    headerPointerDownRef.current = startedOnHeader;
    if (!startedOnHeader) {
      onActivate?.(true);
    }
  };

  const handlePointerUpCapture = () => {
    if (!headerPointerDownRef.current) {
      return;
    }

    headerPointerDownRef.current = false;
    if (!dragStartedRef.current) {
      onActivate?.(true);
    }
  };

  const handleFocusCapture = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target !== windowRef.current) {
      lastFocusedElementRef.current = event.target;
    }
    onActivate?.(false);
  };

  const handleDragStart = () => {
    dragStartedRef.current = true;
    onActivate?.(true);
  };

  const handleDragStop: NonNullable<ComponentProps<typeof Draggable>["onStop"]> = (
    _event,
    data,
  ) => {
    dragStartedRef.current = false;
    headerPointerDownRef.current = false;
    if (trackAppPosition) {
      setAppPosition({ x: data.x, y: data.y });
    }
  };

  const onMinimize = slotProps?.minimizeButton?.onClick ?? windowContext?.minimize;
  const onClose = slotProps?.closeButton?.onClick ?? windowContext?.close;

  return (
    <Draggable
      defaultPosition={isFixed ? { x: 0, y: 0 } : defaultPosition}
      disabled={isFixed}
      {...(trackAppPosition && { position: appPosition })}
      onStart={handleDragStart}
      onStop={handleDragStop}
      bounds="main"
      handle={isAppChrome ? "[data-window-drag-handle]" : "." + styles.header}
      cancel={
        isAppChrome
          ? "button,input,textarea,select,option,a,[contenteditable='true'],[data-window-drag-cancel]"
          : undefined
      }
      nodeRef={windowRef}
    >
      {isAppChrome ? (
        <div
          ref={windowRef}
          data-testid={`window-${title}`}
          data-desktop-window={windowId ?? ""}
          role="dialog"
          aria-label={title}
          className={clsx(styles.window, styles.appWindow, isMinimized && styles.minimized)}
          onPointerDownCapture={handlePointerDownCapture}
          onPointerUpCapture={handlePointerUpCapture}
          onFocusCapture={handleFocusCapture}
        >
          {children}
        </div>
      ) : (
        <Window
          ref={windowRef}
          data-testid={`window-${title}`}
          data-desktop-window={windowId ?? ""}
          className={clsx(
            styles.window,
            styles[layout.kind],
            layout.kind === "auto" && layout.width && styles.hasWidth,
            layout.kind === "sized" && layout.resizable && styles.resizable,
            fillHeightOnMobile && styles.fillHeight,
            isMinimized && styles.minimized,
          )}
          onPointerDownCapture={handlePointerDownCapture}
          onPointerUpCapture={handlePointerUpCapture}
          onFocusCapture={handleFocusCapture}
          style={layoutVariables(layout)}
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
                {minimizable && (slotProps?.minimizeButton || windowContext) && (
                  <MinimizeButton
                    aria-label={t("windowControls.minimize")}
                    onClick={onMinimize}
                    {...slotProps?.minimizeButton}
                  />
                )}
              </Flex>
              <CloseButton
                aria-label={t("windowControls.close")}
                onClick={onClose}
                {...slotProps?.closeButton}
              />
            </Flex>
          </WindowHeader>

          <div className={styles.body}>{children}</div>
        </Window>
      )}
    </Draggable>
  );
};
