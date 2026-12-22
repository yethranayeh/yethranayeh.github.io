// Braille atom for the Terminal startup splash, drawn with 24-bit foreground colour.

type Rgb = readonly [number, number, number];

const DOT_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

const ORBIT_RGB: Rgb = [56, 189, 248];
const ELECTRON_RGB: Rgb = [250, 204, 21];
const NUCLEUS_RGB: Rgb = [244, 114, 182];

const COLUMNS = 34;
const ROWS = 14;
const ROTATIONS = [0, Math.PI / 3, -Math.PI / 3];
const ELECTRON_ANGLE = 0.7;

function createCanvas() {
  return Array.from({ length: ROWS }, () => new Array<number>(COLUMNS).fill(0));
}

function setPixel(canvas: number[][], x: number, y: number) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || px >= COLUMNS * 2 || py < 0 || py >= ROWS * 4) {
    return;
  }
  canvas[Math.floor(py / 4)][Math.floor(px / 2)] |= DOT_BITS[py % 4][px % 2];
}

function drawLine(canvas: number[][], x0: number, y0: number, x1: number, y1: number) {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const sx = ax < bx ? 1 : -1;
  const dy = -Math.abs(by - ay);
  const sy = ay < by ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    setPixel(canvas, ax, ay);
    if (ax === bx && ay === by) {
      return;
    }
    const doubled = 2 * error;
    if (doubled >= dy) {
      error += dy;
      ax += sx;
    }
    if (doubled <= dx) {
      error += dx;
      ay += sy;
    }
  }
}

function drawEllipse(
  canvas: number[][],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotation: number,
) {
  const steps = 240;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  let previous: [number, number] | undefined;
  for (let index = 0; index <= steps; index++) {
    const t = (index / steps) * Math.PI * 2;
    const x = cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin;
    const y = cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos;
    if (previous) {
      drawLine(canvas, previous[0], previous[1], x, y);
    } else {
      setPixel(canvas, x, y);
    }
    previous = [x, y];
  }
}

function drawDisc(canvas: number[][], cx: number, cy: number, radius: number) {
  const squared = radius * radius;
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= squared) {
        setPixel(canvas, x, y);
      }
    }
  }
}

function paint(layers: { canvas: number[][]; rgb: Rgb }[]) {
  const lines: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    let line = "";
    let run = "";
    let runRgb: Rgb | undefined;
    const flush = () => {
      if (runRgb) {
        line += `\x1b[38;2;${runRgb[0]};${runRgb[1]};${runRgb[2]}m${run}\x1b[39m`;
      } else {
        line += run;
      }
      run = "";
      runRgb = undefined;
    };
    for (let column = 0; column < COLUMNS; column++) {
      let mask = 0;
      let active: Rgb | undefined;
      for (const layer of layers) {
        const value = layer.canvas[row][column];
        if (value) {
          mask |= value;
          active = layer.rgb;
        }
      }
      const color = mask ? active : undefined;
      if (color !== runRgb) {
        flush();
        runRgb = color;
      }
      run += mask ? String.fromCodePoint(0x2800 | mask) : " ";
    }
    flush();
    lines.push(`  ${line}`);
  }
  return lines.join("\n");
}

function renderAtom() {
  const cx = COLUMNS;
  const cy = ROWS * 2;
  const rx = 29;
  const ry = 8.5;
  const layers: { canvas: number[][]; rgb: Rgb }[] = [];
  for (const rotation of ROTATIONS) {
    const orbit = createCanvas();
    drawEllipse(orbit, cx, cy, rx, ry, rotation);
    layers.push({ canvas: orbit, rgb: ORBIT_RGB });
  }
  ROTATIONS.forEach((rotation, index) => {
    const angle = ELECTRON_ANGLE + index * ((Math.PI * 2) / 3);
    const x =
      cx + rx * Math.cos(angle) * Math.cos(rotation) - ry * Math.sin(angle) * Math.sin(rotation);
    const y =
      cy + rx * Math.cos(angle) * Math.sin(rotation) + ry * Math.sin(angle) * Math.cos(rotation);
    const electron = createCanvas();
    drawDisc(electron, x, y, 2.1);
    layers.push({ canvas: electron, rgb: ELECTRON_RGB });
  });
  const nucleus = createCanvas();
  drawDisc(nucleus, cx, cy, 2.5);
  layers.push({ canvas: nucleus, rgb: NUCLEUS_RGB });
  return paint(layers);
}

export const splash =
  [
    "",
    renderAtom(),
    "",
    "  \x1b[1mAlper Halil\x1b[22m  \x1b[90msoftware developer\x1b[39m",
    "  \x1b[90mTypeScript · React · a little nostalgia\x1b[39m",
    "  Type \x1b[32mhelp\x1b[39m for commands · \x1b[32mprojects\x1b[39m · \x1b[32mzinn\x1b[39m",
    "  \x1b[32mabout\x1b[39m · \x1b[32mopen resume\x1b[39m",
    "",
  ].join("\n") + "\n";
