import { useRef, type ChangeEvent, type KeyboardEvent } from "react";

import { playTypingEdit, playTypingSound, prepareTypingSound } from "@/utils/interactionSounds";

/** Typing and click-preparation sounds for Winamp's text fields, mirroring the Explorer address bar. */
export function useWinampTypingSounds() {
  // A key press heard on keydown sets this so the input event that follows stays quiet.
  const keySoundPlayed = useRef(false);

  return {
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      keySoundPlayed.current = false;
      const { key } = event;
      const shortcut =
        event.metaKey || ((event.ctrlKey || event.altKey) && !event.getModifierState("AltGraph"));
      const editingKey =
        (key.length === 1 || key === "Backspace" || key === "Delete") &&
        !shortcut &&
        !event.nativeEvent.isComposing;
      if (!editingKey) return;
      playTypingSound(key === " ");
      keySoundPlayed.current = true;
    },

    onChange(event: ChangeEvent<HTMLInputElement>) {
      if (keySoundPlayed.current) {
        keySoundPlayed.current = false;
        return;
      }
      playTypingEdit(event.nativeEvent);
    },

    onPointerDown() {
      keySoundPlayed.current = false;
      void prepareTypingSound();
    },
  };
}
