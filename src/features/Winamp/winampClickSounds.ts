import type { DOMAttributes } from "react";

import { playButtonSound } from "@/utils/interactionSounds";

const trackRow = ".wa-pl-row, .wa-ml-track-row";
const textField = ".wa-search-input, .wa-youtube-field input";
const clickSurface = `button, a[href], ${trackRow}, ${textField}`;

type ClickSoundHandlers = Pick<
  DOMAttributes<HTMLDivElement>,
  "onClickCapture" | "onDoubleClickCapture" | "onKeyDown"
>;

export const winampClickSoundHandlers: ClickSoundHandlers = {
  onClickCapture(event) {
    const surface = event.target instanceof Element && event.target.closest(clickSurface);
    if (!surface || surface.matches(":disabled, [aria-disabled='true'], .winamp-resize-grip")) {
      return;
    }

    // Both click events precede a track row's play-on-double-click action.
    if (event.detail > 1 && surface.matches(trackRow)) {
      return;
    }
    playButtonSound();
  },

  onDoubleClickCapture(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(".winamp-titlebar") && !target.closest(clickSurface)) {
      playButtonSound();
    }
  },

  onKeyDown(event) {
    // Track Enter and tab arrow activation prevent their native click or navigation behavior.
    if (!event.defaultPrevented || event.repeat || !(event.target instanceof Element)) {
      return;
    }
    const target = event.target;
    const activatedTrack = event.key === "Enter" && target.matches(trackRow);
    const changedTab = event.key.startsWith("Arrow") && target.matches("[role='tab']");
    if (activatedTrack || changedTab) {
      playButtonSound();
    }
  },
};
