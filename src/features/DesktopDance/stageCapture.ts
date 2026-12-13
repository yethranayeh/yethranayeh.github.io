import {
  drawHtmlInCanvas,
  isHtmlInCanvasBlocked,
  prepareHtmlInCanvas,
} from "@/vendor/canvasui/html-in-canvas";

type DrawableCanvas = HTMLCanvasElement & {
  onpaint?: (() => void) | null;
  requestPaint?: () => void;
};

export type StageCaptureSource = {
  element: HTMLElement;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type StageCapture = {
  setScene(
    width: number,
    height: number,
    scale: number,
    background: string | null,
    sources: readonly StageCaptureSource[],
  ): void;
  request(): void;
  dispose(): void;
};

type DrawableContext = CanvasRenderingContext2D & {
  drawElementImage?: (element: Element, x: number, y: number) => DOMMatrix | void;
};

/** Copy mutable form and scroll state that cloneNode does not preserve. */
function copyLiveState(source: Element, clone: Element) {
  clone.removeAttribute("data-desktop-window");
  clone.removeAttribute("data-desktop-icon");
  clone.removeAttribute("data-testid");
  if (source instanceof HTMLInputElement && clone instanceof HTMLInputElement) {
    if (source.type !== "file") {
      clone.value = source.value;
    }
    clone.checked = source.checked;
    clone.indeterminate = source.indeterminate;
  } else if (source instanceof HTMLTextAreaElement && clone instanceof HTMLTextAreaElement) {
    clone.value = source.value;
    clone.textContent = source.value;
  } else if (source instanceof HTMLSelectElement && clone instanceof HTMLSelectElement) {
    clone.selectedIndex = source.selectedIndex;
  }

  if (source instanceof HTMLElement && clone instanceof HTMLElement) {
    clone.scrollTop = source.scrollTop;
    clone.scrollLeft = source.scrollLeft;
  }

  const sourceChildren = source.children;
  const cloneChildren = clone.children;
  for (let index = 0; index < sourceChildren.length; index += 1) {
    const sourceChild = sourceChildren.item(index);
    const cloneChild = cloneChildren.item(index);
    if (sourceChild && cloneChild) copyLiveState(sourceChild, cloneChild);
  }
}

function makeMirror(source: StageCaptureSource) {
  const clone = source.element.cloneNode(true) as HTMLElement;

  clone.inert = true;
  clone.setAttribute("aria-hidden", "true");
  clone.removeAttribute("autofocus");
  clone.style.setProperty("position", "absolute", "important");
  clone.style.setProperty("left", `${source.x}px`, "important");
  clone.style.setProperty("top", `${source.y}px`, "important");
  clone.style.setProperty("right", "auto", "important");
  clone.style.setProperty("bottom", "auto", "important");
  clone.style.setProperty("box-sizing", "border-box", "important");
  clone.style.setProperty("width", `${source.width}px`, "important");
  if (source.element.hasAttribute("data-desktop-icons")) {
    clone.style.setProperty("height", `${source.height}px`, "important");
  }
  if (source.element.hasAttribute("data-desktop-icon")) {
    clone.style.setProperty("background", "transparent", "important");
  }
  // Preserve window auto-height so percentage-sized panes lay out as they do live.
  clone.style.setProperty("clip-path", "inset(0)", "important");
  clone.style.setProperty("margin", "0", "important");
  clone.style.setProperty("transform", "none", "important");
  clone.style.setProperty("translate", "none", "important");
  clone.style.setProperty("z-index", "auto", "important");
  clone.style.setProperty("pointer-events", "none", "important");

  return clone;
}

/**
 * Creates a drawable canvas that snapshots an inert visual mirror. The live
 * desktop is only read and cloned; it is never moved into or remounted by this
 * helper. Callers decide which sources are safe and when a new snapshot is due.
 */
export function createStageCapture(
  canvas: HTMLCanvasElement,
  content: HTMLDivElement,
  onCapture: (canvas: HTMLCanvasElement, costMs: number) => void,
  onError: () => void,
): StageCapture | null {
  if (isHtmlInCanvasBlocked()) return null;

  const context = canvas.getContext("2d") as DrawableContext | null;
  const paintable = canvas as DrawableCanvas;
  if (
    !context ||
    typeof context.drawElementImage !== "function" ||
    typeof paintable.requestPaint !== "function"
  ) {
    return null;
  }

  const originalCanvasStyle = canvas.getAttribute("style");
  const originalContentStyle = content.getAttribute("style");
  const originalCanvasContent = canvas.getAttribute("content");
  const originalCanvasLayoutSubtree = canvas.getAttribute("layoutsubtree");
  const originalContentDrawable = content.getAttribute("drawable");
  const originalAriaHidden = canvas.getAttribute("aria-hidden");
  let disposed = false;
  let captureRequested = false;
  let sceneBackground: string | null = "#000";

  canvas.style.position = "fixed";
  // Chrome culls drawable children of a canvas placed outside the viewport.
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.width = "1px";
  canvas.style.height = "1px";
  canvas.style.opacity = "0";
  canvas.style.pointerEvents = "none";
  canvas.setAttribute("aria-hidden", "true");
  prepareHtmlInCanvas(canvas, content);
  content.dataset.stageMirror = "";
  content.style.position = "relative";
  content.style.display = "block";
  content.style.margin = "0";
  content.style.padding = "0";
  content.style.overflow = "hidden";
  content.style.boxSizing = "border-box";

  paintable.onpaint = () => {
    if (disposed || !captureRequested) return;
    captureRequested = false;

    try {
      const captureStartedAt = performance.now();
      context.reset();
      if (sceneBackground !== null) {
        context.fillStyle = sceneBackground;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      drawHtmlInCanvas(canvas, context, content);
      const costMs = performance.now() - captureStartedAt;
      onCapture(canvas, costMs);
    } catch {
      onError();
    }
  };

  return {
    setScene(width, height, scale, background, sources) {
      if (disposed) return;
      try {
        sceneBackground = background;
        const pixelWidth = Math.max(1, Math.round(width * scale));
        const pixelHeight = Math.max(1, Math.round(height * scale));
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        content.replaceChildren();
        content.style.width = `${width}px`;
        content.style.height = `${height}px`;
        for (const source of sources) {
          const clone = makeMirror(source);
          content.append(clone);
          copyLiveState(source.element, clone);
        }
      } catch {
        onError();
      }
    },
    request() {
      if (disposed || captureRequested) return;
      captureRequested = true;
      try {
        paintable.requestPaint?.();
      } catch {
        captureRequested = false;
        onError();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      paintable.onpaint = null;
      content.replaceChildren();
      if (originalCanvasStyle === null) canvas.removeAttribute("style");
      else canvas.setAttribute("style", originalCanvasStyle);
      if (originalContentStyle === null) content.removeAttribute("style");
      else content.setAttribute("style", originalContentStyle);
      content.removeAttribute("data-stage-mirror");
      if (originalCanvasContent === null) canvas.removeAttribute("content");
      else canvas.setAttribute("content", originalCanvasContent);
      if (originalCanvasLayoutSubtree === null) canvas.removeAttribute("layoutsubtree");
      else canvas.setAttribute("layoutsubtree", originalCanvasLayoutSubtree);
      if (originalContentDrawable === null) content.removeAttribute("drawable");
      else content.setAttribute("drawable", originalContentDrawable);
      if (originalAriaHidden === null) canvas.removeAttribute("aria-hidden");
      else canvas.setAttribute("aria-hidden", originalAriaHidden);
    },
  };
}
