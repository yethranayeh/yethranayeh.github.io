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
import { Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Draggable from "react-draggable";
import { Window, WindowHeader } from "react95-tailwind";

import type { WindowLayout, WindowPlacement } from "@/config/windows";
import type { WindowSize } from "@/utils/windowBounds";
import type { ResizeHandle, WindowRect, WindowResizeLimits } from "@/utils/windowResize";
import { resizeWindowRect } from "@/utils/windowResize";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Loader } from "@/components/Loader";
import { Flex } from "../Styled";
import { WindowTitleText } from "./WindowTitleText";
import { MinimizeButton } from "./MinimizeButton";
import { CloseButton } from "./CloseButton";
import { HelpButton } from "./HelpButton";
import { HelpBubble } from "./HelpBubble";

import styles from "./Window.module.scss";
import { WindowResizeHandles } from "./WindowResizeHandles";
import { measureLimits, useWindowPlacement } from "./useWindowPlacement";
import { WindowContext } from "./WindowContext";

export type DraggableWindowProps = PropsWithChildren<{
  chrome?: "shell" | "app";
  title: string;
  windowId?: string;
  isActive?: boolean;
  isMinimized?: boolean;
  zIndex?: number;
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

function layoutVariables(layout: WindowLayout, frozenSize: WindowSize | undefined) {
  if (layout.kind === "fullscreen") {
    return undefined;
  }
  const width = frozenSize ? `${frozenSize.width}px` : layout.width;
  const height = frozenSize
    ? `${frozenSize.height}px`
    : layout.kind === "sized"
      ? layout.height
      : undefined;
  return {
    ...(width !== undefined && { "--window-width": width }),
    ...(height !== undefined && { "--window-height": height }),
    ...(layout.minWidth !== undefined && { "--window-min-width": `${layout.minWidth}px` }),
    ...(layout.minHeight !== undefined && { "--window-min-height": `${layout.minHeight}px` }),
  } as CSSProperties;
}

type Point = { x: number; y: number };

type ResizePull = {
  pointerId: number;
  handle: ResizeHandle;
  handleElement: HTMLDivElement;
  startRect: WindowRect;
  pointerStart: Point;
  /** Place before the pull, restored on Escape. */
  startPosition: Point;
  /** Explicit size before the pull; undefined means the layout's own CSS size. */
  previousSize: WindowSize | undefined;
  limits: WindowResizeLimits;
  moved: boolean;
};

export const DraggableWindow = ({
  title,
  chrome = "shell",
  windowId,
  isActive,
  isMinimized = false,
  zIndex,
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
  const [frozenSize, setFrozenSize] = useState<WindowSize>();
  const [isPulling, setIsPulling] = useState(false);
  const pullRef = useRef<ResizePull | null>(null);
  const isSized = layout.kind === "sized" || frozenSize !== undefined;
  const isFixed = isMobile || layout.kind === "fullscreen";
  const supportsResize = layout.kind !== "fullscreen" && layout.resizable === true;
  const canResize = supportsResize && !isMobile && !isAppChrome;
  const { position, bounds, startDrag, drag, endDrag, startResize, resizeTo, endResize } =
    useWindowPlacement(windowRef, {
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

  const handleResizePointerDown = (
    handle: ResizeHandle,
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0 || layout.kind === "fullscreen" || !canResize) {
      return;
    }
    const root = windowRef.current;
    if (!root) {
      return;
    }
    const measured = measureLimits(root, isAppChrome);
    if (!measured) {
      return;
    }
    event.preventDefault();
    const rect = root.getBoundingClientRect();
    const resolvedStyle = getComputedStyle(root);
    const maxWidth = Number.parseFloat(resolvedStyle.maxWidth);
    const maxHeight = Number.parseFloat(resolvedStyle.maxHeight);
    const handleElement = event.currentTarget;
    handleElement.setPointerCapture(event.pointerId);
    pullRef.current = {
      pointerId: event.pointerId,
      handle,
      handleElement,
      startRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      pointerStart: { x: event.clientX, y: event.clientY },
      startPosition: position ?? { x: rect.left, y: rect.top },
      previousSize: frozenSize,
      limits: {
        area: measured.area,
        minWidth: layout.minWidth ?? 340,
        minHeight: layout.minHeight ?? 0,
        titleBarHeight: measured.titleBarHeight,
        ...(Number.isFinite(maxWidth) && { maxWidth }),
        ...(Number.isFinite(maxHeight) && { maxHeight }),
      },
      moved: false,
    };
    startResize();
    setIsPulling(true);
  };

  const handleResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pull = pullRef.current;
    if (!pull || pull.pointerId !== event.pointerId) {
      return;
    }
    const current = { x: event.clientX, y: event.clientY };
    if (
      !pull.moved &&
      current.x === pull.pointerStart.x &&
      current.y === pull.pointerStart.y
    ) {
      return;
    }
    const next = resizeWindowRect(
      pull.startRect,
      pull.handle,
      { start: pull.pointerStart, current },
      pull.limits,
    );
    pull.moved = true;
    setFrozenSize({ width: next.width, height: next.height });
    resizeTo({
      x: pull.startPosition.x + (next.x - pull.startRect.x),
      y: pull.startPosition.y + (next.y - pull.startRect.y),
    });
  };

  // A pointerup, pointercancel or unexpected capture loss keeps the current place and size.
  const finishResizePull = (event: ReactPointerEvent<HTMLDivElement>, release: boolean) => {
    const pull = pullRef.current;
    if (!pull || pull.pointerId !== event.pointerId) {
      return;
    }
    pullRef.current = null;
    if (release && pull.handleElement.hasPointerCapture(pull.pointerId)) {
      pull.handleElement.releasePointerCapture(pull.pointerId);
    }
    setIsPulling(false);
    endResize(pull.moved);
  };

  useEffect(() => {
    if (!isPulling) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      const pull = pullRef.current;
      if (!pull) {
        return;
      }
      event.preventDefault();
      pullRef.current = null;
      if (pull.handleElement.hasPointerCapture(pull.pointerId)) {
        pull.handleElement.releasePointerCapture(pull.pointerId);
      }
      setFrozenSize(pull.previousSize);
      resizeTo(pull.startPosition);
      setIsPulling(false);
      endResize(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPulling, resizeTo, endResize]);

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
          style={zIndex === undefined ? undefined : { zIndex }}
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
            layout.kind === "fullscreen"
              ? styles.fullscreen
              : isSized
                ? styles.sized
                : styles.auto,
            layout.kind === "auto" && frozenSize === undefined && layout.width && styles.hasWidth,
            supportsResize && styles.resizable,
            fillHeightOnMobile && styles.fillHeight,
            isPulling && styles.pulling,
            isPlacing && styles.placing,
            isMinimized && styles.minimized,
          )}
          onPointerDownCapture={handlePointerDownCapture}
          onPointerUpCapture={handlePointerUpCapture}
          onPointerMove={handleResizePointerMove}
          onPointerUp={(event) => finishResizePull(event, true)}
          onPointerCancel={(event) => finishResizePull(event, false)}
          onLostPointerCapture={(event) => finishResizePull(event, false)}
          onFocusCapture={handleFocusCapture}
          style={{
            ...layoutVariables(layout, frozenSize),
            ...(zIndex === undefined ? {} : { zIndex }),
          }}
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

          {canResize && (
            <WindowResizeHandles onHandlePointerDown={handleResizePointerDown} />
          )}
        </Window>
      )}
    </Draggable>
  );
};
