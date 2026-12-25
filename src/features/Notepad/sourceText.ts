import { atom, getDefaultStore } from "jotai";
import { sourceTextUrl } from "virtual:source-files";

/** Number of in-flight `loadSourceText` waits. */
export const sourceTextLoadingAtom = atom(0);

let texts: Record<string, string> | undefined;
let download: Promise<Record<string, string>> | undefined;

async function fetchTexts(): Promise<Record<string, string>> {
  const response = await fetch(sourceTextUrl);
  if (!response.ok) throw new Error(`Source text: HTTP ${response.status}`);
  return response.json();
}

/** The text of a source file, if the download has already finished. */
export function loadedSourceText(path: string) {
  return texts?.[path];
}

/**
 * Downloads the text of all source files, once. It is fetched instead of imported because browsers
 * may remember a failed `import()`, and a retry must be able to succeed.
 */
export async function loadSourceText(path: string) {
  const store = getDefaultStore();
  store.set(sourceTextLoadingAtom, (count) => count + 1);
  try {
    download ??= fetchTexts();
    try {
      texts = await download;
    } catch (error) {
      download = undefined;
      throw error;
    }
    const text = texts[path];
    if (text === undefined) throw new Error(`No source text for ${path}`);
    return text;
  } finally {
    store.set(sourceTextLoadingAtom, (count) => count - 1);
  }
}
