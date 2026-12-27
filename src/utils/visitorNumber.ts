let visitorNumber: Promise<number | null> | undefined;

/** Null when there is no number: the request failed, or this is the dev server, which has no worker. */
async function countVisit(): Promise<number | null> {
  if (import.meta.env.DEV) {
    return null;
  }
  try {
    const response = await fetch("/api/visitors", { method: "POST" });
    if (!response.ok) {
      return null;
    }
    const { count } = (await response.json()) as { count?: unknown };
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}

/** Counts once per page load: the first call counts, later ones get the same number. */
export function getVisitorNumber() {
  visitorNumber ??= countVisit();
  return visitorNumber;
}
