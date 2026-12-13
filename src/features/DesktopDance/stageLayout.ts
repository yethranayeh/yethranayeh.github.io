import type { StageRect, StageRegion } from "./cellMap";
import type { LiveSurface } from "./motion";
import type { StageCaptureSource } from "./stageCapture";
import { playerOverlaySelector, readOcclusion, type OcclusionLayer } from "./stageOcclusion";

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
  const iconSources: StageCaptureSource[] = [];
  const regions: StageRegion[] = [];
  const occlusion: OcclusionLayer[] = [];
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
        iconSources.push({ element: icon, ...rect });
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
    occlusion.push(readOcclusion(visualRoot, rect, protectedWindow));
    if (!protectedWindow) {
      regions.push({ id, kind: "window", rect });
      sources.push({ element, ...rect });
      liveSurfaces.push({ element, id, kind: "window" });
    }
  }

  for (const layer of desktop.querySelectorAll<HTMLElement>(protectedSelector)) {
    observed.push(layer);
    for (const child of layer.children) {
      if (child instanceof HTMLElement) {
        const rect = visibleRect(child);
        if (rect) {
          occlusion.push(readOcclusion(child, rect, true));
        }
      }
    }
  }

  return { sources, iconSources, regions, occlusion, observed, liveSurfaces };
}

export function affectsStage(mutation: MutationRecord) {
  const target = mutation.target;
  const element = target instanceof Element ? target : target.parentElement;
  const player = element?.closest("[data-desktop-window='winamp']");
  if (
    !player ||
    target === player ||
    element?.matches(`[data-winamp-modern], ${playerOverlaySelector}`)
  ) {
    return true;
  }
  return (
    mutation.type === "childList" &&
    [...mutation.addedNodes, ...mutation.removedNodes].some(
      (node) => node instanceof Element && node.matches(playerOverlaySelector),
    )
  );
}
