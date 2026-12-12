import type { StageRect, StageRegion } from "./cellMap";
import type { LiveSurface } from "./motion";
import type { StageCaptureSource } from "./stageCapture";

const windowSelector = "[data-desktop-window]";
const specialContent = "canvas, iframe, video, object, embed";
const protectedSelector = "[data-desktop-dance-protect]";

function visibleRect(element: HTMLElement): StageRect | undefined {
  const { x, y, width, height } = element.getBoundingClientRect();
  if (width > 0 && height > 0 && getComputedStyle(element).visibility === "visible") {
    return { x, y, width, height };
  }
}

function getStackingLevel(element: HTMLElement) {
  return Number(getComputedStyle(element).zIndex) || 0;
}

function getIconBounds(icon: HTMLElement) {
  const bounds = visibleRect(icon);
  if (!bounds) {
    return;
  }
  // Long desktop captions can extend past the grid item's nominal height.
  let { x, y } = bounds;
  let right = x + bounds.width;
  let bottom = y + bounds.height;
  for (const child of icon.children) {
    if (child instanceof HTMLElement) {
      const rect = visibleRect(child);
      if (rect) {
        x = Math.min(x, rect.x);
        y = Math.min(y, rect.y);
        right = Math.max(right, rect.x + rect.width);
        bottom = Math.max(bottom, rect.y + rect.height);
      }
    }
  }
  return { x, y, width: right - x, height: bottom - y };
}

export function readStageLayout(desktop: HTMLElement) {
  const sources: StageCaptureSource[] = [];
  const regions: StageRegion[] = [];
  const liveSurfaces: LiveSurface[] = [];
  const observed = [desktop];
  const icons = desktop.querySelector<HTMLElement>("[data-desktop-icons]");
  const iconBounds = icons && visibleRect(icons);
  if (icons && iconBounds) {
    sources.push({ element: icons, ...iconBounds });
    observed.push(icons);
    for (const icon of icons.querySelectorAll<HTMLElement>("[data-desktop-icon]")) {
      const rect = getIconBounds(icon);
      if (rect) {
        const id = icon.dataset.desktopIcon ?? "";
        regions.push({ id, kind: "icons", rect });
        liveSurfaces.push({ element: icon, id, kind: "icons" });
      }
    }
  }

  const windows = Array.from(desktop.querySelectorAll<HTMLElement>(windowSelector));
  const orderedWindows = windows
    .map((element) => ({ element, level: getStackingLevel(element) }))
    .sort((left, right) => left.level - right.level);
  for (const [index, { element }] of orderedWindows.entries()) {
    if (!visibleRect(element)) {
      continue;
    }
    const player = element.querySelector<HTMLElement>("[data-winamp-modern]");
    const visualRoot = player ?? element;
    const rect = visibleRect(visualRoot);
    if (!rect) {
      continue;
    }
    observed.push(visualRoot);
    const protectedWindow =
      element.dataset.desktopWindow === "winamp" || Boolean(element.querySelector(specialContent));
    const id = element.dataset.desktopWindow || element.dataset.testid || `window-${index}`;
    regions.push({ id, kind: protectedWindow ? "protected" : "window", rect });
    if (!protectedWindow) {
      sources.push({ element, ...rect });
      liveSurfaces.push({ element, id, kind: "window" });
    }
  }

  for (const [index, layer] of Array.from(
    desktop.querySelectorAll<HTMLElement>(protectedSelector),
  ).entries()) {
    observed.push(layer);
    for (const [childIndex, child] of Array.from(layer.children).entries()) {
      if (child instanceof HTMLElement) {
        const rect = visibleRect(child);
        if (rect) {
          regions.push({ id: `overlay-${index}-${childIndex}`, kind: "protected", rect });
        }
      }
    }
  }

  return { sources, regions, observed, liveSurfaces };
}

export function affectsStage(mutation: MutationRecord) {
  const target = mutation.target;
  const element = target instanceof Element ? target : target.parentElement;
  const player = element?.closest("[data-desktop-window='winamp']");
  return !player || target === player || element?.matches("[data-winamp-modern]") === true;
}
