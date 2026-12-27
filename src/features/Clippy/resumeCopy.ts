// The resume lives in a cross-origin iframe (https://resume.aktasalper.com), so it cannot send copy
// events. It posts a message instead: { type: "resume-copy", part: "<name>" }. This checks it.
// No page code, no DOM: the page passes in the origin, whether the source window is the iframe, the
// message data and the passage names it knows.

export const RESUME_ORIGIN = "https://resume.aktasalper.com";

export function resumeCopyPart(input: {
  origin: string;
  sourceMatches: boolean;
  data: unknown;
  parts: readonly string[];
}): string | null {
  if (input.origin !== RESUME_ORIGIN) return null;
  if (input.sourceMatches !== true) return null;
  const data = input.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const message = data as { type?: unknown; part?: unknown };
  if (message.type !== "resume-copy") return null;
  if (typeof message.part !== "string") return null;
  return input.parts.includes(message.part) ? message.part : null;
}

// The resume iframe also reports that its window is scrolling: { type: "resume-scroll" }.
export function resumeScrollMessage(input: {
  origin: string;
  sourceMatches: boolean;
  data: unknown;
}): boolean {
  if (input.origin !== RESUME_ORIGIN) return false;
  if (input.sourceMatches !== true) return false;
  const data = input.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return (data as { type?: unknown }).type === "resume-scroll";
}
