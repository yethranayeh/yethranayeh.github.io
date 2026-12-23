import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { pageKey, pageUrl, resolveUrl } from "./pages";
import type { Page } from "./pages";

import { homeUrl } from "./experiences";

export type StatusMessage = { key: string; params?: Record<string, unknown> };

type Status = "idle" | "loading";

const HISTORY_KEY = "__explorerHistory";

/** Identifies this live document; a full reload gets a new id. */
const DOC_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

type ExplorerHistoryMarker = { v: 1; doc: string; session: string; index: number };

/**
 * One entry in the browser history branch owned or observed by this window.
 * `index` is the matching IE stack index, or null for a foreign entry
 * (the guard, an older session's entry, or an earlier site entry).
 */
type BrowserSlot = { index: number | null; state: string };

const stateSnapshot = (state: unknown): string => {
  try {
    return JSON.stringify(state) ?? "null";
  } catch {
    return "";
  }
};

const findMarkerSlot = (slots: Array<BrowserSlot>, index: number): number =>
  slots.findIndex((slot) => slot.index === index);

/** Browser slot for an IE index; the guard stands in for index 0 when its marker was truncated. */
const slotForIndex = (slots: Array<BrowserSlot>, index: number): number => {
  const direct = findMarkerSlot(slots, index);
  if (direct >= 0) return direct;
  if (index !== 0) return -1;
  const firstMarker = slots.findIndex((slot) => slot.index !== null);
  if (firstMarker > 0 && slots[firstMarker - 1].index === null) return firstMarker - 1;
  return -1;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const readMarker = (state: unknown): ExplorerHistoryMarker | null => {
  if (!isRecord(state)) return null;
  const marker = state[HISTORY_KEY];
  if (!isRecord(marker)) return null;
  if (
    marker.v !== 1 ||
    typeof marker.doc !== "string" ||
    typeof marker.session !== "string" ||
    typeof marker.index !== "number" ||
    !Number.isInteger(marker.index)
  ) {
    return null;
  }
  return { v: 1, doc: marker.doc, session: marker.session, index: marker.index };
};

const isOwnMarker = (marker: ExplorerHistoryMarker | null): marker is ExplorerHistoryMarker =>
  marker !== null && marker.doc === DOC_ID;

const markerState = (session: string, index: number): Record<string, unknown> => {
  const current: unknown = window.history.state;
  const base = isRecord(current) ? current : {};
  return { ...base, [HISTORY_KEY]: { v: 1, doc: DOC_ID, session, index } };
};

const pushMarker = (session: string, index: number) => {
  try {
    window.history.pushState(markerState(session, index), "");
  } catch {
    // The browser refused an entry; the IE page state still updates in React.
  }
};

const replaceMarker = (session: string, index: number) => {
  try {
    window.history.replaceState(markerState(session, index), "");
  } catch {
    // Same as above.
  }
};

const transferMessage = (): StatusMessage => ({
  key: "explorer.status.transferring",
  params: { host: new URL(homeUrl).host },
});

export function useNavigator(initial: Page, trail: Array<Page> = []) {
  const [entries, setEntries] = useState<Array<Page>>(() => [...trail, initial]);
  const [index, setIndex] = useState(trail.length);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<StatusMessage>({ key: "explorer.status.done" });
  const [loadId, setLoadId] = useState(0);

  const startedAt = useRef<number>(0);
  const consumed = useRef<number>(-1);
  const entriesRef = useRef(entries);
  const indexRef = useRef(index);
  const sessionRef = useRef("");
  const slotsRef = useRef<Array<BrowserSlot>>([]);
  const posRef = useRef(0);
  const restoreRef = useRef<"idle" | "walking" | "done">("idle");

  useEffect(() => {
    startedAt.current = performance.now();
  }, []);

  const finishMount = useCallback((guardState: string) => {
    pushMarker(sessionRef.current, indexRef.current);
    slotsRef.current = [
      { index: null, state: guardState },
      { index: indexRef.current, state: "" },
    ];
    posRef.current = 1;
    restoreRef.current = "done";
  }, []);

  // Mirrors the stack's first entry into the browser history. The entry that
  // was current when the window opened stays behind it as the single guard.
  useLayoutEffect(() => {
    if (!sessionRef.current) {
      sessionRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }
    if (restoreRef.current !== "idle") return;
    const marker = readMarker(window.history.state);
    if (isOwnMarker(marker)) {
      // Stale marker from a closed window of this document: walk back to the
      // guard, then push the new stack from there (truncating the stale forward).
      restoreRef.current = "walking";
      window.history.back();
      return;
    }
    finishMount(stateSnapshot(window.history.state));
  }, [finishMount]);

  const page = entries[index] ?? initial;

  const startLoad = useCallback((next: Page) => {
    startedAt.current = performance.now();
    setLoadId((id) => id + 1);
    setStatus(next.kind === "home" ? "idle" : "loading");
    setMessage(next.kind === "home" ? { key: "explorer.status.done" } : transferMessage());
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const marker = readMarker(event.state);
      if (restoreRef.current === "walking") {
        if (isOwnMarker(marker)) {
          window.history.back();
          return;
        }
        finishMount(stateSnapshot(event.state));
        return;
      }
      const currentEntries = entriesRef.current;
      if (currentEntries.length === 0) return;
      if (isOwnMarker(marker) && marker.session === sessionRef.current) {
        const rawIndex = marker.index;
        const next = Math.min(Math.max(rawIndex, 0), currentEntries.length - 1);
        const slots = slotsRef.current;
        let slotPos = findMarkerSlot(slots, rawIndex);
        if (slotPos < 0 && next !== rawIndex) slotPos = findMarkerSlot(slots, next);
        if (slotPos < 0) {
          slotsRef.current = [{ index: next, state: "" }];
          slotPos = 0;
        } else if (slots[slotPos].index !== next) {
          slots[slotPos] = { index: next, state: "" };
        }
        posRef.current = slotPos;
        if (next !== rawIndex) {
          replaceMarker(sessionRef.current, next);
        }
        if (next === indexRef.current) return;
        const target = currentEntries[next];
        if (!target) return;
        indexRef.current = next;
        setIndex(next);
        startLoad(target);
        return;
      }

      // Foreign entry: the guard, a stale session's marker, or an earlier
      // portfolio entry. Find which tracked browser position it is.
      const snapshot = stateSnapshot(event.state);
      const slots = slotsRef.current;
      const matchesForeign = (slot: BrowserSlot | undefined) =>
        slot !== undefined && slot.index === null && slot.state === snapshot;
      let pos = posRef.current;
      if (!matchesForeign(slots[pos])) {
        if (matchesForeign(slots[pos - 1])) {
          pos -= 1;
        } else if (matchesForeign(slots[pos + 1])) {
          pos += 1;
        } else {
          slotsRef.current = [{ index: null, state: snapshot }, ...slots];
          pos = 0;
        }
      }
      posRef.current = pos;

      if (indexRef.current > 0) {
        const first = currentEntries[0];
        indexRef.current = 0;
        setIndex(0);
        if (first) startLoad(first);
        replaceMarker(sessionRef.current, 0);
        slotsRef.current[pos] = { index: 0, state: "" };
      }
      // Already on the first page: absorb the Back and leave the browser there.
      // Do not push another entry, so a further Back can still leave the site.
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [finishMount, startLoad]);

  const navigate = useCallback(
    (next: Page) => {
      const currentEntries = entriesRef.current;
      const currentIndex = indexRef.current;
      const current = currentEntries[currentIndex];
      if (current && pageKey(current) === pageKey(next)) {
        startLoad(next);
        return;
      }
      const updated = [...currentEntries.slice(0, currentIndex + 1), next];
      const nextIndex = updated.length - 1;
      const slots = slotsRef.current.slice(0, posRef.current + 1);
      slots.push({ index: nextIndex, state: "" });
      slotsRef.current = slots;
      posRef.current = slots.length - 1;
      entriesRef.current = updated;
      indexRef.current = nextIndex;
      setEntries(updated);
      setIndex(nextIndex);
      pushMarker(sessionRef.current, nextIndex);
      startLoad(next);
    },
    [startLoad],
  );

  const go = useCallback(
    (nextIndex: number) => {
      const target = entriesRef.current[nextIndex];
      if (!target) return;
      const slot = slotForIndex(slotsRef.current, nextIndex);
      indexRef.current = nextIndex;
      setIndex(nextIndex);
      startLoad(target);
      if (slot >= 0) {
        const delta = slot - posRef.current;
        posRef.current = slot;
        if (delta !== 0) {
          window.history.go(delta);
        }
      }
    },
    [startLoad],
  );

  const back = useCallback(() => go(index - 1), [go, index]);
  const forward = useCallback(() => go(index + 1), [go, index]);
  const home = useCallback(() => navigate({ kind: "home" }), [navigate]);

  const reload = useCallback(() => {
    startedAt.current = performance.now();
    setLoadId((id) => id + 1);
    setStatus(page.kind === "home" ? "idle" : "loading");
    setMessage(page.kind === "home" ? { key: "explorer.status.done" } : transferMessage());
  }, [page]);

  const reject = useCallback(() => {
    setStatus("idle");
    setMessage({ key: "explorer.status.notFound" });
  }, []);

  /** Called by the iframe. Ignores stale loads after Back/Forward/Reload. */
  const markLoaded = useCallback(
    (id: number) => {
      if (id !== loadId || id === consumed.current) return;
      consumed.current = id;
      const secs = ((performance.now() - startedAt.current) / 1000).toFixed(2);
      setStatus("idle");
      setMessage({ key: "explorer.status.doneTime", params: { secs } });
    },
    [loadId],
  );

  const goToUrl = useCallback(
    (raw: string) => {
      const target = resolveUrl(raw);
      if (target) {
        if (pageKey(target) === pageKey(page)) {
          reload();
        } else {
          navigate(target);
        }
        return true;
      }
      reject();
      return false;
    },
    [navigate, page, reject, reload],
  );

  return {
    page,
    entries,
    index,
    status,
    message,
    loadId,
    canBack: index > 0,
    canForward: index < entries.length - 1,
    navigate,
    back,
    forward,
    home,
    reload,
    markLoaded,
    goToUrl,
    url: pageUrl(page),
  };
}

export type Navigator = ReturnType<typeof useNavigator>;
