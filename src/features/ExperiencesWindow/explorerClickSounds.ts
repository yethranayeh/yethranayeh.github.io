import type { DOMAttributes } from "react";

import { playButtonSound } from "@/utils/interactionSounds";

// The address bar is the only untyped text field the browser renders; the quiz
// pages only add radio inputs.
const addressInput = "input:not([type])";
const clickSurface = `button, a[href], ${addressInput}, input[type="radio"]`;
const disabledSurface = ":disabled, [aria-disabled='true']";

type ClickSoundHandlers = Pick<DOMAttributes<HTMLDivElement>, "onClickCapture" | "onKeyDown">;

export const explorerClickSoundHandlers: ClickSoundHandlers = {
  onClickCapture(event) {
    const surface = event.target instanceof Element && event.target.closest(clickSurface);
    if (!surface || surface.matches(disabledSurface)) {
      return;
    }
    playButtonSound();
  },

  onKeyDown(event) {
    // An activation that prevents its default still deserves the click sound;
    // a native one fires a click event, which the capture handler already covers.
    if (!event.defaultPrevented || event.repeat || !(event.target instanceof Element)) {
      return;
    }
    const target = event.target;
    const activated = (event.key === "Enter" || event.key === " ") && target.matches(clickSurface);
    if (activated && !target.matches(disabledSurface)) {
      playButtonSound();
    }
  },
};
