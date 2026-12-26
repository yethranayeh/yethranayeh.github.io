// The storage side of Clippy's memory: one key, safe reads, and small events for other tabs and the page.
// No page code and no imports from brain, data, cDrive or words.

export const CLIPPY_KEY = "portfolio-clippy";
export const CLIPPY_MEMORY_EVENT = "clippy-memory-changed";
export const CLIPPY_SAVE_EVENT = "clippy-notes-save";

export type ClippyNoteEntry = [number, string, Record<string, unknown>];

export interface ClippyMemoryReader {
  getItem(key: string): string | null;
}

function defaultStorage(): ClippyMemoryReader | null {
  try {
    const store = (globalThis as { localStorage?: ClippyMemoryReader | null }).localStorage;
    return store ?? null;
  } catch {
    return null;
  }
}

/** Reads the raw memory text. A missing, blocked or throwing localStorage is just no memory. */
export function readClippyMemoryText(storage?: ClippyMemoryReader | null): string | null {
  try {
    const store = storage === undefined ? defaultStorage() : storage;
    return store ? store.getItem(CLIPPY_KEY) : null;
  } catch {
    return null;
  }
}

/** The notes in a raw memory text: only well-formed [number, string, object] entries are kept. */
export function clippyNotesFromMemory(raw: string | null): ClippyNoteEntry[] {
  if (typeof raw !== "string" || raw === "") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const notes = (parsed as { notes?: unknown }).notes;
  if (!Array.isArray(notes)) return [];
  const out: ClippyNoteEntry[] = [];
  for (const entry of notes) {
    if (!Array.isArray(entry) || entry.length !== 3) continue;
    const [at, key, facts] = entry;
    if (typeof at !== "number" || !Number.isFinite(at)) continue;
    if (typeof key !== "string") continue;
    if (!facts || typeof facts !== "object" || Array.isArray(facts)) continue;
    out.push([at, key, facts as Record<string, unknown>]);
  }
  return out;
}

export function readClippyNotes(storage?: ClippyMemoryReader | null): ClippyNoteEntry[] {
  return clippyNotesFromMemory(readClippyMemoryText(storage));
}

export function hasClippyNotes(storage?: ClippyMemoryReader | null): boolean {
  return readClippyNotes(storage).length > 0;
}

function getWindow(): Window | null {
  try {
    return typeof window === "undefined" ? null : window;
  } catch {
    return null;
  }
}

export function notifyClippyMemoryChanged(): void {
  const w = getWindow();
  if (!w || typeof w.dispatchEvent !== "function") return;
  try {
    w.dispatchEvent(new Event(CLIPPY_MEMORY_EVENT));
  } catch {
    /* nothing to tell */
  }
}

export function requestClippyNotesSaved(text: string, shown: string): void {
  const w = getWindow();
  if (!w || typeof w.dispatchEvent !== "function") return;
  try {
    w.dispatchEvent(new CustomEvent(CLIPPY_SAVE_EVENT, { detail: { text, shown } }));
  } catch {
    /* nothing to tell */
  }
}

export function subscribeClippyMemory(listener: () => void): () => void {
  const w = getWindow();
  if (!w || typeof w.addEventListener !== "function") return () => {};
  const onMemory = () => listener();
  const onStorage = (event: Event) => {
    const key = (event as StorageEvent).key;
    if (key === CLIPPY_KEY || key === null) listener();
  };
  w.addEventListener(CLIPPY_MEMORY_EVENT, onMemory);
  w.addEventListener("storage", onStorage);
  return () => {
    if (typeof w.removeEventListener !== "function") return;
    w.removeEventListener(CLIPPY_MEMORY_EVENT, onMemory);
    w.removeEventListener("storage", onStorage);
  };
}
