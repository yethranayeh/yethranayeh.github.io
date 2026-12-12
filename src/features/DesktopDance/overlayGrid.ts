import type { createCellMap } from "./cellMap";

export function setOverlayGrid(
  layers: readonly HTMLElement[],
  map: ReturnType<typeof createCellMap>,
) {
  const mask = document.createElement("canvas");
  mask.width = map.width;
  mask.height = map.height;
  const context = mask.getContext("2d");
  if (!context) {
    return false;
  }
  const image = context.createImageData(map.width, map.height);
  for (const [index, layer] of layers.entries()) {
    const band = index + 1;
    for (let offset = 0; offset < map.pixels.length; offset += 4) {
      image.data[offset + 3] = map.pixels[offset] === band ? map.pixels[offset + 1] : 0;
    }
    context.putImageData(image, 0, 0);
    layer.style.maskImage = `url("${mask.toDataURL()}")`;
  }
  return true;
}
