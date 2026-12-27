// An animated 468x60 ad banner, with a 234x60 half version for narrow pages.
import { bevel, rect, text } from "@/components/PixelDrawing/draw";
import { TINY } from "@/components/PixelDrawing/fonts";
import type { Drawing } from "@/components/PixelDrawing/types";

export interface AdSlide {
  head: string;
  sub: string;
}

export interface AdBannerData {
  locale: string;
  slides: readonly [AdSlide, AdSlide, AdSlide];
  label: string;
  newStamp: string;
  wowStamp: string;
}

const BACKGROUNDS = ["#000080", "#800000", "#000000"];

function headColor(slideIndex: number, tick: number): string {
  if (slideIndex === 0) {
    return tick % 2 ? "#ff00ff" : "#ffff00";
  }
  if (slideIndex === 1) {
    return tick % 2 ? "#ffffff" : "#ffff00";
  }
  return tick % 2 ? "#00ffff" : "#00ff00";
}

function drawBanner(g: CanvasRenderingContext2D, f: number, data: AdBannerData): void {
  const W = g.canvas.width;
  const wide = W > 300;
  const slideIndex = Math.floor(f / 4) % 3;
  const tick = f % 4;
  const slide = data.slides[slideIndex];

  bevel(g, W, 60, "#ffffff", "#808080", "#000000");
  rect(g, 2, 2, W - 4, 56, BACKGROUNDS[slideIndex]);

  // Marching lights, evenly inset from both ends.
  const lamps = Math.floor((W - 12) / 8);
  const x0 = Math.floor((W - (lamps * 8 - 5)) / 2);
  for (let i = 0; i < lamps; i++) {
    const color = (i + tick) % 3 === 0 ? "#ffff00" : "#808000";
    rect(g, x0 + i * 8, 4, 3, 3, color);
    rect(g, x0 + i * 8, 53, 3, 3, color);
  }

  text(g, slide.head, W / 2, 12, headColor(slideIndex, tick), {
    scale: 2,
    bold: wide,
    shadow: "#808080",
    max: W - 10,
    locale: data.locale,
  });
  text(g, slide.sub, W / 2, 32, "#ffffff", { max: W - 8, locale: data.locale });
  text(g, data.label, W / 2, 44, "#c0c0c0", { font: TINY, locale: data.locale });

  if (wide) {
    for (const x of [40, W - 41]) {
      // A burst of rays behind the corner stamp.
      for (let a = 0; a < 8; a++) {
        const diagonal = a % 2;
        const len = ((a + tick) % 2 ? 18 : 13) * (diagonal ? 0.7 : 1);
        const dx = [1, 1, 0, -1, -1, -1, 0, 1][a];
        const dy = [0, 1, 1, 1, 0, -1, -1, -1][a];
        for (let r = 0; r < len; r++) rect(g, x + dx * r, 29 + dy * r, 2, 2, "#ff8000");
      }
      rect(g, x - 11, 24, 25, 13, "#ffff00");
      text(g, slideIndex === 2 ? data.wowStamp : data.newStamp, x + 2, 28, "#ff0000", {
        font: TINY,
        locale: data.locale,
      });
    }
  }
}

export const adBannerWide: Drawing<AdBannerData> = {
  width: 468,
  height: 60,
  frames: 12,
  delayMs: 500,
  stillFrame: 4,
  draw: drawBanner,
};

export const adBannerNarrow: Drawing<AdBannerData> = {
  width: 234,
  height: 60,
  frames: 12,
  delayMs: 500,
  stillFrame: 4,
  draw: drawBanner,
};
