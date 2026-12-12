import type { StageRect, StageRegion } from "./cellMap";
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

export function readStageLayout(desktop: HTMLElement) {
  const sources: StageCaptureSource[] = [];
  const regions: StageRegion[] = [];
  const observed = [desktop];
  const icons = desktop.querySelector<HTMLElement>("[data-desktop-icons]");
  const iconBounds = icons && visibleRect(icons);
  if (icons && iconBounds) {
    sources.push({ element: icons, ...iconBounds });
    observed.push(icons);
    for (const icon of icons.querySelectorAll<HTMLElement>("[data-desktop-icon]")) {
      const rect = visibleRect(icon);
      if (rect) {
        regions.push({ id: icon.dataset.desktopIcon ?? "", kind: "icons", rect });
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

  return { sources, regions, observed };
}

export function affectsStage(mutation: MutationRecord) {
  const target = mutation.target;
  const element = target instanceof Element ? target : target.parentElement;
  const player = element?.closest("[data-desktop-window='winamp']");
  return !player || target === player || element?.matches("[data-winamp-modern]") === true;
}
