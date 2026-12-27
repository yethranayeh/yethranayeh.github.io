// The raw text of Clippy's memory, kept in step with this tab and other tabs.
import { useEffect, useState, useSyncExternalStore } from "react";

import { loadNotes, subscribeNotes } from "./answers/loader";
import { readClippyMemoryText, subscribeClippyMemory } from "./clippyMemory";

const getSnapshot = () => readClippyMemoryText();
const getServerSnapshot = () => null;

export function useClippyNotesSnapshot(): string | null {
  return useSyncExternalStore(subscribeClippyMemory, getSnapshot, getServerSnapshot);
}

/** Loads the answer note texts of a language and re-renders when they arrive. */
export function useClippyAnswerNotes(lang: string, on: boolean): void {
  const [, setRevision] = useState(0);
  useEffect(() => {
    if (!on) return;
    let active = true;
    const unsubscribe = subscribeNotes(() => {
      if (active) setRevision((n) => n + 1);
    });
    void loadNotes(lang).then(
      () => {
        if (active) setRevision((n) => n + 1);
      },
      () => {},
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [lang, on]);
}
