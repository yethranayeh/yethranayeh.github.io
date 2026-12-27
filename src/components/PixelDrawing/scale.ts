// Whole-pixel display sizes for a drawing.

export type PixelScale = 1 | 2 | 3;

export function wholePixelScale(scale: number): PixelScale {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(3, Math.max(1, Math.round(scale))) as PixelScale;
}

export function scaledSize(
  drawing: { width: number; height: number },
  scale: number,
): { width: number; height: number } {
  const factor = wholePixelScale(scale);
  return { width: drawing.width * factor, height: drawing.height * factor };
}
