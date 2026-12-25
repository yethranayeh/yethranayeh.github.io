import type { ButtonProps } from "react95-tailwind";
import type {
  CSSProperties,
  ComponentProps,
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  PropsWithChildren,
  RefObject,
} from "react";

import clsx from "clsx";
import { Suspense, useContext, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Draggable from "react-draggable";
import { Window, WindowHeader } from "react95-tailwind";

import type { WindowLayout, WindowPlacement } from "@/config/windows";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Loader } from "@/components/Loader";
import { Flex } from "../Styled";
import { WindowTitleText } from "./WindowTitleText";
import { MinimizeButton } from "./MinimizeButton";
import { CloseButton } from "./CloseButton";
import { HelpButton } from "./HelpButton";
import { HelpBubble } from "./HelpBubble";

import styles from "./Window.module.scss";
import { useWindowPlacement } from "./useWindowPlacement";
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
  placement?: WindowPlacement;
  /** How many windows were open before this one. */
  cascadeIndex?: number;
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

/** Reports, before the browser paints, that the lazy content beside it is on the page. */
function ContentMounted({ onMount }: { onMount: (mounted: true) => void }) {
  useLayoutEffect(() => onMount(true), [onMount]);
  return null;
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
  placement = "cascade",
  cascadeIndex = 0,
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
  const [contentMounted, setContentMounted] = useState(false);
  const isSized = layout.kind === "sized";
  const isFixed = isMobile || layout.kind === "fullscreen";
  const { position, bounds, startDrag, drag, endDrag } = useWindowPlacement(windowRef, {
    placement,
    cascadeIndex,
    ready: contentMounted || isSized,
    enabled: !isFixed && !isMinimized,
    keepInside: isAppChrome ? "always" : isSized ? "never" : "until-moved",
    isAppChrome,
  });
  const isPlacing = !isFixed && !position;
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
    startDrag();
    onActivate?.(true);
  };

  const handleDragStop = () => {
    dragStartedRef.current = false;
    headerPointerDownRef.current = false;
    endDrag();
  };

  const onMinimize = slotProps?.minimizeButton?.onClick ?? windowContext?.minimize;
  const onClose = slotProps?.closeButton?.onClick ?? windowContext?.close;

  const content = (
    <Suspense fallback={<Loader />}>
      {children}
      <ContentMounted onMount={setContentMounted} />
    </Suspense>
  );

  return (
    <Draggable
      position={isFixed || !position ? { x: 0, y: 0 } : position}
      disabled={isFixed}
      onStart={handleDragStart}
      onDrag={(_event, data) => drag(data)}
      onStop={handleDragStop}
      bounds={bounds}
      handle={isAppChrome ? "[data-window-drag-handle]" : "." + styles.header}
      cancel={
        isAppChrome
          ? "button,input,textarea,select,option,a,[contenteditable='true'],[data-window-drag-cancel]"
          : undefined
      }
      // The types of react-draggable 4.4 do not know React 19's nullable refs yet.
      nodeRef={windowRef as RefObject<HTMLElement>}
    >
      {isAppChrome ? (
        <div
          ref={windowRef}
          data-testid={`window-${title}`}
          data-desktop-window={windowId ?? ""}
          role="dialog"
          aria-label={title}
          className={clsx(
            styles.window,
            styles.appWindow,
            isPlacing && styles.placing,
            isMinimized && styles.minimized,
          )}
          onPointerDownCapture={handlePointerDownCapture}
          onPointerUpCapture={handlePointerUpCapture}
          onFocusCapture={handleFocusCapture}
        >
          {content}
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
            isPlacing && styles.placing,
            isMinimized && styles.minimized,
          )}
          onPointerDownCapture={handlePointerDownCapture}
          onPointerUpCapture={handlePointerUpCapture}
          onFocusCapture={handleFocusCapture}
          style={layoutVariables(layout)}
        >
          <WindowHeader className={styles.header} {...slotProps?.header} active={headerIsActive}>
            <WindowTitleText>{title}</WindowTitleText>
            <Flex gap={4} className={styles.headerButtons}>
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

          <div className={styles.body}>{content}</div>
        </Window>
      )}
    </Draggable>
  );
};
