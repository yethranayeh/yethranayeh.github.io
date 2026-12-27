// The text of Clippy's log, rendered from the saved notes in any language, and a pure helper
// for updating the visible log while it is being edited.
import i18next from "i18next";

import deClippy from "@/i18n/de/clippy.json";
import enClippy from "@/i18n/en/clippy.json";
import trClippy from "@/i18n/tr/clippy.json";

import { ANSWER_NOTE_PREFIX, isAnswerNoteKey } from "./answers/notes";
import {
  clippyNotesFromMemory,
  readClippyMemoryText,
  type ClippyMemoryReader,
} from "./clippyMemory";
import { clippyNames } from "./data";
import { createWords, type ClippyTexts, type NoteEntry } from "./words";

export type ClippyLang = "en" | "de" | "tr";

export const CLIPPY_TEXTS: ClippyTexts = { en: enClippy, de: deClippy, tr: trClippy };

export type ClippyAnswerNoteText = (
  key: string,
  facts: Record<string, unknown>,
  lang: ClippyLang,
) => string | null;

export function clippyLanguage(raw: string | undefined): ClippyLang {
  return raw === "de" || raw === "tr" ? raw : "en";
}

export function currentClippyLanguage(): ClippyLang {
  return clippyLanguage(i18next.resolvedLanguage ?? i18next.language);
}

export function renderClippyNotes(
  notes: readonly NoteEntry[],
  lang: ClippyLang,
  answerNote?: ClippyAnswerNoteText,
): string {
  if (notes.length === 0) return "";
  const kept: NoteEntry[] = [];
  const answerTexts: string[] = [];
  for (const entry of notes) {
    const [, key, facts] = entry;
    if (isAnswerNoteKey(key)) {
      if (!answerNote) continue;
      const text = answerNote(key.slice(ANSWER_NOTE_PREFIX.length), facts, lang);
      if (text === null) continue;
      answerTexts.push(text);
    }
    kept.push(entry);
  }
  if (kept.length === 0) return "";
  let at = 0;
  const words = createWords({
    texts: CLIPPY_TEXTS,
    names: clippyNames,
    lang: () => lang,
    noteText: (key) => {
      if (!isAnswerNoteKey(key)) return null;
      return answerTexts[at++] ?? null;
    },
  });
  return words.log(kept);
}

export function renderClippyLogFromRaw(
  raw: string | null,
  lang: ClippyLang,
  answerNote?: ClippyAnswerNoteText,
): string {
  return renderClippyNotes(clippyNotesFromMemory(raw), lang, answerNote);
}

export function renderClippyLog(
  lang: ClippyLang,
  storage?: ClippyMemoryReader | null,
  answerNote?: ClippyAnswerNoteText,
): string {
  return renderClippyLogFromRaw(readClippyMemoryText(storage), lang, answerNote);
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
