// Connects the rain engine to the running desktop: one stage element, the open windows,
// the taskbar, Clippy under his sheet and the rain sound.
import i18next from "i18next";
import { getDefaultStore } from "jotai";

import {
  clippyRoofAtom,
  getRainClippyControl,
  type RainMoment,
} from "@/features/Clippy/rainControl";
import { visibleWindowStackingOrderAtom, windowsAtom } from "@/stores/window.atom";
import type { RainDesk, RainGroup, RainLines, Rect } from "./desk";
import { startRain } from "./rain";
import { createRainSound, type RainSound } from "./sound";

export type RainRunHandle = { stopCalm(): void };

const PIXEL = 2;
const CLIPPY_TITLE = 'canvas[title="Clippy"]';
const TASKBAR_SELECTOR = "[data-desktop-taskbar]";
const FALLBACK_BAR = { y: 0, left: 0, h: 56 };

let starts = 0;

// Animation frames while the rain lasts. It only runs while a task is registered.
class DesktopGroup implements RainGroup {
  paint: ((now: number, dt: number) => void) | null = null;
  private tasks = new Set<(dt: number, now: number) => void>();
  private frame: number | null = null;
  private last = 0;
  private alive = true;

  each(fn: (dt: number, now: number) => void): () => void {
    this.tasks.add(fn);
    this.schedule();
    return () => {
      this.tasks.delete(fn);
    };
  }

  stop(): void {
    this.alive = false;
    this.tasks.clear();
    this.paint = null;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  private schedule(): void {
    if (!this.alive || this.frame !== null || this.tasks.size === 0) return;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.frame = null;
    if (!this.alive) return;
    const dt = this.last ? Math.min(0.05, Math.max(0, (now - this.last) / 1000)) : 1 / 60;
    this.last = now;
    for (const fn of [...this.tasks]) {
      if (!this.alive) break;
      fn(dt, now / 1000);
    }
    if (this.alive && this.paint) this.paint(now / 1000, dt);
    this.schedule();
  };
}

function clippyCanvas(): HTMLElement | null {
  return document.querySelector<HTMLElement>(CLIPPY_TITLE);
}

function restoreClippy(): void {
  const canvas = clippyCanvas();
  if (canvas && canvas.style.visibility === "hidden") canvas.style.visibility = "";
}

export function startRainRun(options: {
  stage: HTMLElement;
  onEnd: () => void;
}): RainRunHandle | null {
  const store = getDefaultStore();
  const stage = options.stage;
  const origin = () => stage.getBoundingClientRect();
  const text = (key: string): string => String(i18next.t(key));
  const lines: RainLines = {
    rain: [text("clippy:lines.rain.start"), text("clippy:lines.rain.startAgain")],
    rainRoof: text("clippy:lines.rain.roof"),
    rainSoak: text("clippy:lines.rain.soak"),
    rainDry: text("clippy:lines.rain.dry"),
  };

  let sound: RainSound | null = null;
  const ensureSound = (): RainSound => (sound ??= createRainSound());

  const clippyBox: RainDesk["clippyBox"] = {
    get offsetLeft() {
      const canvas = clippyCanvas();
      const container = canvas?.parentElement;
      if (!canvas || !container) return 0;
      return container.getBoundingClientRect().left - origin().left;
    },
    get offsetTop() {
      const canvas = clippyCanvas();
      const container = canvas?.parentElement;
      if (!canvas || !container) return 0;
      return container.getBoundingClientRect().top - origin().top;
    },
    get offsetHeight() {
      const canvas = clippyCanvas();
      if (!canvas) return 0;
      const container = canvas.parentElement ?? canvas;
      return container.getBoundingClientRect().height;
    },
    get firstElementChild() {
      return clippyCanvas();
    },
  };

  const desk: RainDesk = {
    S: PIXEL,
    Art: {
      make(w, h) {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        return canvas;
      },
      box(c, color, x, y, w, h) {
        c.fillStyle = color;
        c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      },
    },
    stage,
    cw: Math.ceil(stage.clientWidth / PIXEL),
    ch: Math.ceil(stage.clientHeight / PIXEL),
    still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    game: false,
    idle: true,
    Group: DesktopGroup,
    clippy: {
      play(name, playOptions) {
        getRainClippyControl()?.play(name, playOptions);
      },
    },
    say(line) {
      const control = getRainClippyControl();
      if (!control) return;
      const moment: RainMoment | null =
        line === lines.rain[0]
          ? "start"
          : line === lines.rain[1]
            ? "startAgain"
            : line === lines.rainRoof
              ? "roof"
              : line === lines.rainSoak
                ? "soak"
                : line === lines.rainDry
                  ? "dry"
                  : null;
      if (moment) control.say(moment);
    },
    get said() {
      return getRainClippyControl()?.said() ?? "";
    },
    get windows(): Rect[] {
      const frame = origin();
      const open = store.get(windowsAtom).filter((win) => !win.minimized);
      const order = store.get(visibleWindowStackingOrderAtom);
      const ids = order.filter((id) => open.some((win) => win.id === id));
      for (const win of open) if (!ids.includes(win.id)) ids.push(win.id);
      const rects: Rect[] = [];
      for (const id of ids) {
        const element = document.querySelector<HTMLElement>(
          `[data-desktop-window="${CSS.escape(id)}"]`,
        );
        if (!element) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        rects.push({
          id,
          x: rect.left - frame.left,
          y: rect.top - frame.top,
          w: rect.width,
          h: rect.height,
        });
      }
      return rects;
    },
    get bar() {
      const element = document.querySelector<HTMLElement>(TASKBAR_SELECTOR);
      if (!element) return FALLBACK_BAR;
      const frame = origin();
      const rect = element.getBoundingClientRect();
      return { y: rect.top - frame.top, left: rect.left - frame.left, h: rect.height };
    },
    get clippyBox() {
      return clippyBox;
    },
    roof: 0,
    placeBubble() {
      store.set(clippyRoofAtom, desk.roof);
    },
    sound: {
      set(frequency, loudness) {
        ensureSound().set(frequency, loudness);
      },
      stop() {
        sound?.stop();
        sound = null;
      },
    },
    paper(loudness) {
      if (!loudness && !sound) return;
      // The drops on the sheet are heard from where Clippy stands.
      const canvas = clippyCanvas();
      const middle = canvas ? clippyBox.offsetLeft + canvas.clientWidth / 2 : stage.clientWidth / 2;
      ensureSound().paper(loudness, (middle / stage.clientWidth) * 2 - 1);
    },
    lines,
  };

  const run = startRain(desk, {
    onEnd: () => {
      store.set(clippyRoofAtom, 0);
      restoreClippy();
      options.onEnd();
    },
  });
  if (!run) {
    store.set(clippyRoofAtom, 0);
    return null;
  }
  if (!desk.still) {
    const moment: RainMoment = starts % 2 === 0 ? "start" : "startAgain";
    starts += 1;
    getRainClippyControl()?.say(moment);
  }
  return {
    stopCalm() {
      run.stopCalm();
    },
  };
}
