import type { createStore } from "jotai";

import { winampPlaybackStatusAtom, winampSignalAtom } from "@/stores/winamp.atom";

import type { WinampSignal } from "../../winampSignal";
import { largeGrid, type GravityCommand, type GravitySnapshot } from "./protocol";

type Store = ReturnType<typeof createStore>;
type Surface = {
  visible: boolean;
  receive(snapshot: GravitySnapshot): void;
  fail(): void;
};

const sessions = new WeakMap<Store, ReturnType<typeof createSession>>();

function createSession(store: Store) {
  const worker = new Worker(new URL("./gravity.worker.ts", import.meta.url), { type: "module" });
  const surfaces = new Set<Surface>();
  let latest: GravitySnapshot | undefined;
  let signal: WinampSignal | null = null;
  let unsubscribe: (() => void) | undefined;
  let running = false;
  let kick = 0;
  let body = 0;

  function send(command: GravityCommand) {
    worker.postMessage(command);
  }

  function sync() {
    const active =
      store.get(winampPlaybackStatusAtom) === "playing" &&
      [...surfaces].some(({ visible }) => visible);
    if (active !== running) {
      running = active;
      send({ type: "running", value: running });
    }
    const next = active ? store.get(winampSignalAtom) : null;
    if (next === signal) {
      return;
    }
    unsubscribe?.();
    signal = next;
    kick = 0;
    body = 0;
    if (active) {
      send({ type: "audio", kick, body });
    }
    unsubscribe = signal?.subscribe(({ reactions }) => {
      kick = Math.max(kick, reactions.kick);
      body = reactions.body;
    });
  }

  worker.onmessage = ({ data }: MessageEvent<GravitySnapshot>) => {
    latest = data;
    if (running && signal) {
      send({ type: "audio", kick, body });
      kick = 0;
    }
    for (const surface of surfaces) {
      surface.receive(data);
    }
  };
  worker.onerror = () => {
    for (const surface of surfaces) {
      surface.fail();
    }
  };
  const stopWatchingPlayback = store.sub(winampPlaybackStatusAtom, sync);
  const stopWatchingSignal = store.sub(winampSignalAtom, sync);
  send({ type: "configure", size: largeGrid });

  return {
    attach(view: Omit<Surface, "visible">) {
      const surface: Surface = { ...view, visible: false };
      surfaces.add(surface);
      if (latest) {
        view.receive(latest);
      }
      return {
        setVisible(visible: boolean) {
          if (surface.visible !== visible) {
            surface.visible = visible;
            sync();
          }
        },
        dispose() {
          surfaces.delete(surface);
          if (surfaces.size) {
            sync();
          } else {
            stopWatchingPlayback();
            stopWatchingSignal();
            unsubscribe?.();
            worker.terminate();
            sessions.delete(store);
          }
        },
      };
    },
  };
}

export function attachGravitySurface(store: Store, view: Omit<Surface, "visible">) {
  let session = sessions.get(store);
  if (!session) {
    session = createSession(store);
    sessions.set(store, session);
  }
  return session.attach(view);
}
