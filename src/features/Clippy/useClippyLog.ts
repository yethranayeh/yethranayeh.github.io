// The raw text of Clippy's memory, kept in step with this tab and other tabs.
import { useSyncExternalStore } from "react";

import { readClippyMemoryText, subscribeClippyMemory } from "./clippyMemory";

const getSnapshot = () => readClippyMemoryText();
const getServerSnapshot = () => null;

export function useClippyNotesSnapshot(): string | null {
  return useSyncExternalStore(subscribeClippyMemory, getSnapshot, getServerSnapshot);
}
