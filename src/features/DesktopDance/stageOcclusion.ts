import type { StageRect } from "./cellMap";

type Radius = { x: number; y: number };
type Shape = StageRect & { radii: [Radius, Radius, Radius, Radius] };
type Shadow = { color: string; x: number; y: number; blur: number; spread: number };
export type OcclusionLayer = {
  covered: boolean;
  shapes: Shape[];
  clip?: Shape;
  shadow?: { shape: Shape; effects: Shadow[] };
};

export const playerOverlaySelector = ".winamp-menu-popup, .winamp-feedback";

function boxShape(element: HTMLElement, rect: StageRect, style = getComputedStyle(element)): Shape {
  function radius(value: string) {
    const [horizontal, vertical = horizontal] = value.split(" ");
    const resolve = (length: string, size: number, layoutSize: number) =>
      length.endsWith("%")
        ? (Number.parseFloat(length) / 100) * size
        : (Number.parseFloat(length) * size) / Math.max(1, layoutSize);
    return {
      x: resolve(horizontal, rect.width, element.offsetWidth),
      y: resolve(vertical, rect.height, element.offsetHeight),
    };
  }
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    radii: [
      radius(style.borderTopLeftRadius),
      radius(style.borderTopRightRadius),
      radius(style.borderBottomRightRadius),
      radius(style.borderBottomLeftRadius),
    ],
  };
}

function readShadow(element: HTMLElement) {
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const scale = rect.width / Math.max(1, element.offsetWidth);
  const effects: Shadow[] = [];
  for (const [layer, color, lengths] of style.boxShadow.matchAll(/(rgba?\([^)]+\))([^,]*)/g)) {
    if (layer.includes("inset")) {
      continue;
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = [...lengths.matchAll(/(-?[\d.]+)px/g)].map(
      ([, value]) => Number(value) * scale,
    );
    effects.unshift({ color, x, y, blur, spread });
  }
  return effects.length ? { shape: boxShape(element, rect, style), effects } : undefined;
}

export function readOcclusion(
  element: HTMLElement,
  rect: StageRect,
  covered: boolean,
): OcclusionLayer {
  const outline = element.querySelector<SVGRectElement>("[data-avs-outline]");
  if (!outline) {
    return {
      covered,
      shapes: [boxShape(element, rect)],
      shadow: covered ? readShadow(element) : undefined,
    };
  }

  const bounds = outline.getBoundingClientRect();
  const radius = {
    x: (outline.rx.baseVal.value * bounds.width) / outline.width.baseVal.value,
    y: (outline.ry.baseVal.value * bounds.height) / outline.height.baseVal.value,
  };
  const shapes: Shape[] = [
    {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      radii: [radius, radius, radius, radius],
    },
  ];
  for (const overlay of element.querySelectorAll<HTMLElement>(playerOverlaySelector)) {
    const bounds = overlay.getBoundingClientRect();
    if (bounds.width && bounds.height) {
      shapes.push(boxShape(overlay, bounds));
    }
  }
  const viewport = element.querySelector<HTMLElement>(".winamp-viewport");
  const clip =
    viewport && element.hasAttribute("data-shaded")
      ? boxShape(viewport, viewport.getBoundingClientRect())
      : undefined;
  const shadowPlate = element.querySelector<HTMLElement>(".winamp-shadow-plate");
  return { covered, shapes, clip, shadow: shadowPlate ? readShadow(shadowPlate) : undefined };
}

function path(context: CanvasRenderingContext2D, shape: Shape, spread = 0, shift = 0) {
  context.beginPath();
  context.roundRect(
    shape.x - spread - shift,
    shape.y - spread,
    Math.max(0, shape.width + 2 * spread),
    Math.max(0, shape.height + 2 * spread),
    shape.radii.map(({ x, y }) => ({ x: Math.max(0, x + spread), y: Math.max(0, y + spread) })),
  );
}

export function createOcclusionRaster() {
  const mask = document.createElement("canvas").getContext("2d");
  const shadows = document.createElement("canvas").getContext("2d");
  if (!mask || !shadows) {
    return null;
  }
  return {
    mask: mask.canvas,
    shadows: shadows.canvas,
    draw(
      layers: OcclusionLayer[],
      pixelWidth: number,
      pixelHeight: number,
      width: number,
      height: number,
    ) {
      const scaleX = pixelWidth / width;
      const scaleY = pixelHeight / height;
      for (const context of [mask, shadows]) {
        if (context.canvas.width !== pixelWidth || context.canvas.height !== pixelHeight) {
          context.canvas.width = pixelWidth;
          context.canvas.height = pixelHeight;
        }
        context.resetTransform();
        context.clearRect(0, 0, pixelWidth, pixelHeight);
        context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      }

      for (const { covered, shapes, clip, shadow } of layers) {
        for (const context of [mask, shadows]) {
          context.save();
          if (clip) {
            path(context, clip);
            context.clip();
          }
        }
        if (shadow) {
          // Place the caster off-canvas while its shadow lands at the live coordinates.
          const shift =
            Math.max(width, shadow.shape.x + shadow.shape.width) +
            Math.max(...shadow.effects.map(({ spread }) => spread)) +
            1;
          for (const { color, x, y, blur, spread } of shadow.effects) {
            shadows.shadowColor = color;
            shadows.shadowOffsetX = (shift + x) * scaleX;
            shadows.shadowOffsetY = y * scaleY;
            shadows.shadowBlur = blur * scaleX;
            path(shadows, shadow.shape, spread, shift);
            shadows.fill();
          }
        }
        mask.globalCompositeOperation = covered ? "source-over" : "destination-out";
        for (const shape of shapes) {
          path(mask, shape);
          mask.fill();
          if (!covered) {
            shadows.globalCompositeOperation = "destination-out";
            path(shadows, shape);
            shadows.fill();
          }
        }
        mask.restore();
        shadows.restore();
      }
    },
  };
}
