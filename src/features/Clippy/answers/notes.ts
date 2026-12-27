// Answer notes kept in Clippy's memory: their prefix and shape validation. Pure, no storage or DOM.

export const ANSWER_NOTE_PREFIX = "answers.";

export interface ClippyAnswerNote {
  key: string;
  facts: Record<string, unknown>;
}

export function storedAnswerNoteKey(key: string): string {
  return ANSWER_NOTE_PREFIX + key;
}

export function isAnswerNoteKey(key: string): boolean {
  return key.startsWith(ANSWER_NOTE_PREFIX);
}

export function answerNoteOf(note: unknown): ClippyAnswerNote | null {
  if (!note || typeof note !== "object" || Array.isArray(note)) return null;
  const { key, facts } = note as { key?: unknown; facts?: unknown };
  if (typeof key !== "string" || key === "") return null;
  const clean =
    facts && typeof facts === "object" && !Array.isArray(facts)
      ? { ...(facts as Record<string, unknown>) }
      : {};
  return { key, facts: clean };
}
