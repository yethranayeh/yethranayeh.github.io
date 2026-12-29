import { useEffect, useRef } from "react";
import { createEngine } from "@sarmal/core";

const TWO_PI = Math.PI * 2;
const SIZE = 100; // internal canvas resolution (px)
const COLS = 20;
const ROWS = 20;
const CELL = SIZE / COLS;

const STEP = 1 / 60; // simulation step (s)
const WARM_TICKS = 126; // ticks to fill one full trail
const TRAIL_LENGTH = 126; // one turn at 60 ticks a second
const RING_SPEED = 3;
const RING_ANGLES = [0, Math.PI / 3, (2 * Math.PI) / 3] as const;

// How open a ring looks: height divided by width. The remaining depth becomes z.
const RING_FLATTEN = 0.37;
const RING_RADIUS = 9.2; // grid units in the 20 x 20 grid
const BALL_RADIUS = 2.9; // grid units
const ROLL_START = 0.3; // initial roll of the whole atom (rad)
const ROLL_SPEED = 0.15; // roll rate (rad/s)

// A ring must pass this close to a cell's centre for its dot to light.
const LINE_THRESHOLD = 0.52;
// Trails within this depth difference compare by proximity to the cell centre.
const DEPTH_TIE = 0.35;
// A trail crossing this close to a cell's centre counts as a strong hit.
const STRONG_HIT = 0.35;
const EMPTY_DEPTH = -9;

const RAMP_STEPS = 32;
type Rgb = readonly [number, number, number];

// Colours, from far to near: orbit trails and the lit nucleus ball.
const PALETTE = {
  trail: [
    [60, 160, 225],
    [84, 206, 250],
    [225, 250, 255],
  ],
  core: [
    [20, 120, 175],
    [97, 218, 251],
    [255, 255, 255],
  ],
} as const satisfies Record<string, readonly Rgb[]>;

const CIRCLE = {
  name: "circle",
  period: TWO_PI,
  speed: RING_SPEED,
  fn: (phase: number) => ({ x: Math.cos(phase), y: Math.sin(phase) }),
};

function clamp01(value: number) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function buildRamp(stops: readonly Rgb[]): string[] {
  return Array.from({ length: RAMP_STEPS }, (_, i) => {
    const t = (i / (RAMP_STEPS - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    const from = stops[k]!;
    const to = stops[k + 1]!;
    return `rgb(${Math.round(mix(from[0], to[0], f))},${Math.round(mix(from[1], to[1], f))},${Math.round(
      mix(from[2], to[2], f),
    )})`;
  });
}

const TRAIL_COLORS = buildRamp(PALETTE.trail);
const CORE_COLORS = buildRamp(PALETTE.core);

function pickColor(ramp: readonly string[], t: number) {
  return ramp[Math.round(clamp01(t) * (ramp.length - 1))]!;
}

// ── Rings ─────────────────────────────────────────────────────────────────────

type RingVisitor = (x: number, y: number, z: number, trailPosition: number) => void;

/**
 * Three circle engines rolled around the view axis. Each point is flattened on
 * screen and given a z from its other axis; the middle ring tilts the other way.
 */
function createRings() {
  const engines = RING_ANGLES.map((_, i) => {
    const engine = createEngine(CIRCLE, TRAIL_LENGTH);
    engine.seek((i * TWO_PI) / 3, { wrap: true, step: STEP });
    return engine;
  });
  const tilt = Math.sqrt(1 - RING_FLATTEN * RING_FLATTEN);
  let elapsed = 0;
  let trails: Array<Array<{ x: number; y: number }>> = [];

  return {
    tick(dt: number) {
      elapsed += dt;
      trails = engines.map((engine) => engine.tick(dt));
    },
    each(visit: RingVisitor) {
      const roll = ROLL_START + elapsed * ROLL_SPEED;
      for (let ring = 0; ring < RING_ANGLES.length; ring++) {
        const angle = RING_ANGLES[ring]! + roll;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const trail = trails[ring]!;
        const zScale = ring === 1 ? -tilt : tilt;
        for (let i = 0; i < TRAIL_LENGTH; i++) {
          const point = trail[i]!;
          const px = point.x;
          const py = point.y * RING_FLATTEN;
          const pz = point.y * zScale;
          const x = px * cos - py * sin;
          const y = px * sin + py * cos;
          visit(x, y, pz, (i + 1) / TRAIL_LENGTH);
        }
      }
    },
  };
}

// ── Depth field ───────────────────────────────────────────────────────────────

type BallCell = {
  z: number;
  light: number;
  edge: number;
};

type DepthField = ReturnType<typeof createDepthField>;

/**
 * Grid occupancy for the three tilted rings. The nearest trail to a cell's
 * centre wins, dots behind the nucleus ball are dropped, and the ball's own
 * lighting is precomputed once.
 */
function createDepthField() {
  const rings = createRings();
  const near = new Float32Array(COLS * ROWS);
  const depth = new Float32Array(COLS * ROWS);
  const level = new Float32Array(COLS * ROWS);
  const half = (COLS - 1) / 2;

  const ball: Array<BallCell | null> = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = (col - half) / BALL_RADIUS;
      const y = (row - half) / BALL_RADIUS;
      const d = x * x + y * y;
      ball.push(
        d < 1
          ? {
              z: (Math.sqrt(1 - d) * BALL_RADIUS) / RING_RADIUS,
              light: Math.max(0, -0.5 * x - 0.6 * y + 0.62 * Math.sqrt(1 - d)),
              edge: Math.min(1, (1 - Math.sqrt(d)) * BALL_RADIUS + 0.45),
            }
          : null,
      );
    }
  }

  return {
    near,
    depth,
    level,
    ball,
    tick(dt: number) {
      rings.tick(dt);
    },
    scan() {
      near.fill(0);
      depth.fill(EMPTY_DEPTH);
      level.fill(0);

      rings.each((x, y, z, trailPosition) => {
        const gx = half + x * RING_RADIUS;
        const gy = half + y * RING_RADIUS;
        const c0 = Math.floor(gx);
        const r0 = Math.floor(gy);
        for (let row = r0; row < r0 + 2; row++) {
          for (let col = c0; col < c0 + 2; col++) {
            if (row < 0 || col < 0 || row >= ROWS || col >= COLS) {
              continue;
            }
            const d = Math.hypot(gx - col, gy - row);
            if (d >= 1) {
              continue;
            }
            const idx = row * COLS + col;
            const cell = ball[idx];
            if (cell && z < cell.z) {
              continue;
            }
            const weight = 1 - d * d;
            const sameDepth = Math.abs(z - depth[idx]!) < DEPTH_TIE;
            const wins = sameDepth
              ? weight > near[idx]!
              : z > depth[idx]!
                ? weight > STRONG_HIT || weight > near[idx]!
                : near[idx]! < STRONG_HIT && weight > near[idx]!;
            if (wins) {
              near[idx] = weight;
              depth[idx] = z;
              level[idx] = trailPosition;
            }
          }
        }
      });
    },
  };
}

function drawDot(ctx: CanvasRenderingContext2D, index: number, radius: number) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  ctx.beginPath();
  ctx.arc((col + 0.5) * CELL, (row + 0.5) * CELL, radius, 0, TWO_PI);
  ctx.fill();
}

function drawFrame(field: DepthField, ctx: CanvasRenderingContext2D) {
  field.scan();
  ctx.clearRect(0, 0, SIZE, SIZE);

  for (let i = 0; i < COLS * ROWS; i++) {
    const cell = field.ball[i];
    const weight = field.near[i]!;
    if (weight > LINE_THRESHOLD) {
      const nearness = clamp01((field.depth[i]! + 1) / 2);
      const along = field.level[i]!;
      ctx.globalAlpha = mix(0.62, 1, nearness) * mix(0.5, 1, along);
      ctx.fillStyle = pickColor(TRAIL_COLORS, nearness * 0.45 + along * along * along * 0.55);
      drawDot(ctx, i, mix(1.15, 2.5, nearness) * mix(0.6, 1, weight) * mix(0.75, 1, along));
    } else if (cell) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = pickColor(CORE_COLORS, cell.light);
      drawDot(ctx, i, mix(1.3, 2.4, cell.light) * cell.edge * (weight > 0.2 ? 0.4 : 1));
    }
  }

  ctx.globalAlpha = 1;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Dot-matrix React atom with tilted rings and depth.
 *
 * Three circle engines orbit a lit nucleus ball; the nearest trail wins each
 * cell and dot size, brightness and colour follow depth. Motion is simulated at
 * 60 ticks a second, and reduced-motion visitors see one warmed still frame.
 *
 * @param size - CSS display size in pixels (canvas internal resolution is always SIZE×SIZE).
 */
export function DotMatrixAtom({ size = SIZE }: { size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const context = canvas.getContext("2d")!;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let field: DepthField;
    let rafId = 0;
    let last = 0;
    let accumulator = 0;

    function frame(now: number) {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(now - last, 50) / 1000;
      last = now;
      accumulator += dt;
      let moved = false;
      while (accumulator >= STEP - 1e-4) {
        field.tick(STEP);
        accumulator -= STEP;
        moved = true;
      }
      if (moved) {
        drawFrame(field, context);
      }
    }

    function showStill() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      field = createDepthField();
      for (let i = 0; i < WARM_TICKS; i++) {
        field.tick(STEP);
      }
      drawFrame(field, context);
    }

    function play() {
      cancelAnimationFrame(rafId);
      field = createDepthField();
      field.tick(STEP);
      drawFrame(field, context);
      last = performance.now();
      accumulator = 0;
      rafId = requestAnimationFrame(frame);
    }

    function sync() {
      if (motionQuery.matches) {
        showStill();
      } else {
        play();
      }
    }

    motionQuery.addEventListener("change", sync);
    sync();

    return () => {
      cancelAnimationFrame(rafId);
      motionQuery.removeEventListener("change", sync);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={SIZE}
      height={SIZE}
      style={{ width: size, height: size, display: "block" }}
    />
  );
}
