// The text of Clippy's log, rendered from the saved notes in any language, and a pure helper
// for updating the visible log while it is being edited.
import i18next from "i18next";

import deClippy from "@/i18n/de/clippy.json";
import enClippy from "@/i18n/en/clippy.json";
import trClippy from "@/i18n/tr/clippy.json";

import {
  clippyNotesFromMemory,
  readClippyMemoryText,
  type ClippyMemoryReader,
} from "./clippyMemory";
import { clippyNames } from "./data";
import { createWords, type ClippyTexts, type NoteEntry } from "./words";

export type ClippyLang = "en" | "de" | "tr";

export const CLIPPY_TEXTS: ClippyTexts = { en: enClippy, de: deClippy, tr: trClippy };

export function clippyLanguage(raw: string | undefined): ClippyLang {
  return raw === "de" || raw === "tr" ? raw : "en";
}

export function currentClippyLanguage(): ClippyLang {
  return clippyLanguage(i18next.resolvedLanguage ?? i18next.language);
}

export function renderClippyNotes(notes: readonly NoteEntry[], lang: ClippyLang): string {
  if (notes.length === 0) return "";
  const words = createWords({ texts: CLIPPY_TEXTS, names: clippyNames, lang: () => lang });
  return words.log([...notes]);
}

export function renderClippyLogFromRaw(raw: string | null, lang: ClippyLang): string {
  return renderClippyNotes(clippyNotesFromMemory(raw), lang);
}

export function renderClippyLog(
  lang: ClippyLang,
  storage?: ClippyMemoryReader | null,
): string {
  return renderClippyLogFromRaw(readClippyMemoryText(storage), lang);
}

export interface ClippyLogUpdate {
  shown: string;
  draft: string;
  changed: boolean;
}

export function nextClippyLogUpdate({
  shown,
  draft,
  next,
  replace,
}: {
  shown: string;
  draft: string;
  next: string;
  replace?: boolean;
}): ClippyLogUpdate {
  if (next === shown) return { shown, draft, changed: false };
  const dirty = draft !== shown;
  let nextDraft: string;
  if (replace || !dirty) nextDraft = next;
  else if (next.startsWith(shown)) nextDraft = draft + next.slice(shown.length);
  else nextDraft = draft;
  return { shown: next, draft: nextDraft, changed: true };
}
