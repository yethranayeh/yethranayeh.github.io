// Pixel helpers: every mark is a fillRect on whole pixels.
import { BIG, TINY, glyph, type PixelFont } from "./fonts";

export interface TextOptions {
  font?: PixelFont;
  scale?: number;
  bold?: boolean;
  left?: boolean;
  shadow?: string;
  outline?: string;
  max?: number;
  locale?: string;
}

export function rect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string,
): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function textWidth(
  s: string,
  { font = BIG, scale = 1, bold = false }: TextOptions = {},
): number {
  let w = 0;
  for (const ch of s) {
    const [rows, extra] = glyph(font, ch, bold);
    w += (rows[0].length + extra + 1) * scale;
  }
  return w - scale;
}

// x is the centre unless left is true. Shrinks, then drops bold, when a longer number would not fit.
export function text(
  g: CanvasRenderingContext2D,
  s: string | number,
  x: number,
  y: number,
  color: string,
  options: TextOptions = {},
): void {
  let { font = BIG, scale = 1, bold = false, left = false, shadow, outline, max, locale } = options;
  const label = locale ? String(s).toLocaleUpperCase(locale) : String(s).toUpperCase();
  const limit = max || g.canvas.width - 4;
  while (textWidth(label, { font, scale, bold }) > limit && scale > 1) scale--;
  if (textWidth(label, { font, scale, bold }) > limit) bold = false;
  if (textWidth(label, { font, scale, bold }) > limit) font = TINY;
  const start = left ? x : Math.round(x - textWidth(label, { font, scale, bold }) / 2);
  const paint = (dx: number, dy: number, c: string) => {
    let cx = start + dx;
    for (const ch of label) {
      const [rows, extra] = glyph(font, ch, bold);
      rows.forEach((row, r) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === "1")
            rect(g, cx + i * scale, y + dy + r * scale, scale + extra * scale, scale, c);
      });
      cx += (rows[0].length + extra + 1) * scale;
    }
  };
  if (outline)
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
    ])
      paint(dx, dy, outline);
  if (shadow) paint(1, 1, shadow);
  paint(0, 0, color);
}

// A checkerboard is the only gradient.
export function dither(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string,
): void {
  for (let j = 0; j < h; j++)
    for (let i = (x + y + j) % 2; i < w; i += 2) rect(g, x + i, y + j, 1, 1, c);
}

// Two pixels on every side: an edge, then light top/left and dark bottom/right.
export function bevel(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  light: string,
  dark: string,
  edge: string,
): void {
  rect(g, 0, 0, w, h, edge);
  rect(g, 1, 1, w - 2, h - 2, dark);
  rect(g, 1, 1, w - 3, 1, light);
  rect(g, 1, 1, 1, h - 3, light);
}

export function sprite(
  g: CanvasRenderingContext2D,
  rows: string[],
  x: number,
  y: number,
  colors: Record<string, string>,
): void {
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (colors[ch]) rect(g, x + i, y + j, 1, 1, colors[ch]);
    }),
  );
}
