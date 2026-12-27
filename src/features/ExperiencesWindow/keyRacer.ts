// A small car drives over QWERTYUIOP and pushes the keys down.
import { bevel, rect, sprite, text, textWidth } from "@/components/PixelDrawing/draw";
import { TINY } from "@/components/PixelDrawing/fonts";
import type { Drawing } from "@/components/PixelDrawing/types";

export interface KeyRacerData {
  bestWpm: number;
}

const CAR = [
  ".....KKKKKKK......",
  "....KRWWKWWRK.....",
  "...KRRWWKWWRRK....",
  ".KKRRRRRRRRRRRKKK.",
  "KYRRRRRRRRRRRRRRYK",
  "KRRKKKRRRRRRKKKRRK",
  ".KKKGKKKKKKKKGKKK.",
  "...KKK......KKK...",
];

export const keyRacer: Drawing<KeyRacerData> = {
  width: 88,
  height: 31,
  frames: 8,
  delayMs: 130,
  stillFrame: 4,
  draw(g, f, data) {
    bevel(g, 88, 31, "#ffffff", "#808080", "#000000");
    rect(g, 2, 2, 84, 27, "#000000");
    text(g, "TYPERACER", 4, 3, "#00ffff", { font: TINY, left: true });
    const label = `${Math.round(data.bestWpm)} WPM`;
    text(g, label, 84 - textWidth(label, { font: TINY }), 3, "#ffff00", {
      font: TINY,
      left: true,
    });
    const x = -18 + f * 14;
    const keys = "QWERTYUIOP";
    for (let i = 0; i < 10; i++) {
      const kx = 4 + i * 8;
      const down = [x + 5, x + 14].some((wx) => wx >= kx && wx < kx + 8) ? 1 : 0;
      rect(g, kx, 20 + down, 7, 9 - down, "#808080");
      rect(g, kx, 20 + down, 6, 7, "#c0c0c0");
      text(g, keys[i], kx + (keys[i] === "W" ? 1 : 2), 21 + down, "#000000", {
        font: TINY,
        left: true,
      });
    }
    g.save();
    g.beginPath();
    g.rect(2, 9, 84, 20);
    g.clip();
    sprite(g, CAR, x, 12, { K: "#404040", R: "#ff0000", W: "#00ffff", Y: "#ffff00", G: "#ffffff" });
    for (let i = 0; i < 3; i++) rect(g, x - 4 - i * 3 - (f % 2), 14 + i * 2, 3, 1, "#ffffff");
    g.restore();
  },
};
