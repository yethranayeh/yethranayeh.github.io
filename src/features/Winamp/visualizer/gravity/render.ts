import type { GravitySnapshot } from "./protocol";

type FieldFrame = ReturnType<typeof prepareFrame>;

function prepareFrame(snapshot: GravitySnapshot) {
  return { ...snapshot, volume: Float32Array.from(snapshot.volume, Math.log2) };
}

function interpolate(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function rasterAxis(pixels: number, size: number, span: number) {
  return Array.from({ length: pixels }, (_, pixel) => {
    const position = ((pixel + 0.5) / pixels - 0.5) * span + 0.5;
    const cell = (position - Math.floor(position)) * size;
    const from = Math.floor(cell);
    return { from, to: (from + 1) % size, offset: cell - from };
  });
}

function sample(
  field: Float32Array,
  a: number,
  b: number,
  c: number,
  d: number,
  fx: number,
  fy: number,
) {
  return interpolate(interpolate(field[a], field[b], fx), interpolate(field[c], field[d], fx), fy);
}

export function createGravityRenderer(canvas: HTMLCanvasElement) {
  const layer = document.createElement("canvas");
  const display = canvas.getContext("2d", { alpha: false });
  const raster = layer.getContext("2d", { alpha: false });
  if (!display || !raster) {
    return null;
  }

  let previous: FieldFrame | undefined;
  let current: FieldFrame | undefined;
  let width = 0;
  let height = 0;
  let size = 0;
  let image: ImageData;
  let cols: ReturnType<typeof rasterAxis> = [];
  let rows: ReturnType<typeof rasterAxis> = [];

  return {
    push(snapshot: GravitySnapshot) {
      previous = current?.size === snapshot.size ? current : undefined;
      current = prepareFrame(snapshot);
    },
    draw(blend: number) {
      if (!current) {
        return;
      }
      if (width !== canvas.width || height !== canvas.height || size !== current.size) {
        width = canvas.width;
        height = canvas.height;
        size = current.size;
        const aspect = width / height;
        layer.width = Math.min(256, Math.max(144, Math.round(width / 3.5)));
        layer.height = Math.min(180, Math.max(66, Math.round(layer.width / aspect)));
        image = raster.createImageData(layer.width, layer.height);
        cols = rasterAxis(layer.width, size, Math.max(1, Math.min(2.5, aspect * 0.76)));
        rows = rasterAxis(layer.height, size, Math.max(1, Math.min(2.5, 0.76 / aspect)));
      }

      const old = previous ?? current;
      const pulse = interpolate(old.pulse, current.pulse, blend);
      const exposure = 0.76 + 0.33 * interpolate(old.exposure, current.exposure, blend);
      const pixels = image.data;
      let out = 0;
      for (let y = 0; y < rows.length; y += 1) {
        const row = rows[y];
        for (let x = 0; x < cols.length; x += 1) {
          const col = cols[x];
          const a = col.from * size + row.from;
          const b = col.to * size + row.from;
          const c = col.from * size + row.to;
          const d = col.to * size + row.to;
          const fx = col.offset;
          const fy = row.offset;
          const strain = interpolate(
            sample(old.shear, a, b, c, d, fx, fy),
            sample(current.shear, a, b, c, d, fx, fy),
            blend,
          );
          const dilation = interpolate(
            sample(old.volume, a, b, c, d, fx, fy),
            sample(current.volume, a, b, c, d, fx, fy),
            blend,
          );
          const weight = Math.min(1, Math.abs(strain) * 4.3);
          const level = Math.max(-1, Math.min(1, dilation * 10));
          const bands = strain * 24;
          const lineDistance = Math.abs(bands - Math.round(bands));
          const contour = Math.max(0, 1 - lineDistance / 0.13);
          const light =
            exposure * (0.8 - 0.44 * ((x / cols.length - 0.5) ** 2 + (y / rows.length - 0.5) ** 2));
          const warmth = Math.max(0, Math.min(1, 0.5 + strain * 24));
          // Volume lights the surface. Alternating shear signs give copper and ice-blue contours.
          pixels[out] =
            (18 +
              24 * level +
              (34 + 87 * warmth) * weight +
              (102 + 33 * warmth) * contour +
              pulse * 34 * contour) *
            light;
          pixels[out + 1] =
            (27 +
              22 * level +
              (106 - 49 * warmth) * weight +
              (141 - 58 * warmth) * contour +
              pulse * 20 * contour) *
            light;
          pixels[out + 2] =
            (49 +
              21 * level +
              (133 - 117 * warmth) * weight +
              (144 - 98 * warmth) * contour +
              pulse * 9 * contour) *
            light;
          pixels[out + 3] = 255;
          out += 4;
        }
      }
      raster.putImageData(image, 0, 0);
      display.drawImage(layer, 0, 0, width, height);
    },
  };
}
