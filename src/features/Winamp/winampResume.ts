type ResumePosition = { trackId: string; seconds: number };

const storageKey = "portfolio-winamp-resume";
let unsaved: ResumePosition | undefined;

export function loadWinampResume(): ResumePosition | undefined {
  if (unsaved) {
    return unsaved;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as ResumePosition | null;
    if (
      typeof saved?.trackId === "string" &&
      Number.isFinite(saved.seconds) &&
      saved.seconds >= 0
    ) {
      return saved;
    }
  } catch {
    // The default track is available even when stored data cannot be read.
  }
}

export function saveWinampResume(position: ResumePosition) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(position));
    unsaved = undefined;
  } catch {
    // Keep progress within this tab when browser storage is unavailable.
    unsaved = position;
  }
}
