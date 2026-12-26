// Watches for a rain request: runs the MS-DOS prompt, then starts the rain on a fixed stage.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getDefaultStore, useAtomValue } from "jotai";

import { PromptWindow, type PromptLine } from "@/components/PromptWindow/PromptWindow";
import { clippyRoofAtom } from "@/features/Clippy/rainControl";
import { malwareAtom } from "@/features/Malware/state";
import { isScreensaverActiveAtom } from "@/stores/screensaver.atom";
import { windowsAtom } from "@/stores/window.atom";
import { isRainBlocked } from "./blockers";
import { rainRequestAtom } from "./request";

import styles from "./RainHost.module.scss";

const MEDIA_EVENTS = ["play", "playing", "pause", "ended", "emptied"] as const;

type Phase = "idle" | "prompt" | "raining";

type RainHandle = { stopCalm(): void };
type RainModule = {
  startRainRun(options: { stage: HTMLElement; onEnd: () => void }): RainHandle | null;
};

type PromptState = {
  token: number;
  lines: PromptLine[];
  reducedMotion: boolean;
  loaded: Promise<RainModule | null>;
};

function hasKeyboard(windows: ReadonlyArray<{ id: string; minimized: boolean }>): boolean {
  return windows.some((win) => win.id === "keyboard" && !win.minimized);
}

function hasFullscreen(
  windows: ReadonlyArray<{ minimized: boolean; layout?: { kind: string } }>,
): boolean {
  return windows.some((win) => !win.minimized && win.layout?.kind === "fullscreen");
}

function videoIsPlaying(windows: ReadonlyArray<{ id: string; content: string }>): boolean {
  const mediaIds = new Set(
    windows.filter((win) => win.content === "videoPlayer").map((win) => win.id),
  );
  if (mediaIds.size === 0) return false;
  for (const video of document.querySelectorAll<HTMLVideoElement>("[data-desktop-window] video")) {
    const holder = video.closest<HTMLElement>("[data-desktop-window]");
    const id = holder?.dataset.desktopWindow;
    if (!id || !mediaIds.has(id)) continue;
    if (!video.paused && !video.ended) return true;
  }
  return false;
}

function showClippyCanvas(): void {
  const canvas = document.querySelector<HTMLElement>('canvas[title="Clippy"]');
  if (canvas && canvas.style.visibility === "hidden") canvas.style.visibility = "";
}

export function RainHost() {
  const { t } = useTranslation("content");
  const request = useAtomValue(rainRequestAtom);
  const screensaverActive = useAtomValue(isScreensaverActiveAtom);
  const malwarePhase = useAtomValue(malwareAtom).phase;
  const windows = useAtomValue(windowsAtom);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("idle");
  const lastRequestRef = useRef(0);
  const tokenRef = useRef(0);
  const runRef = useRef<RainHandle | null>(null);
  const mountedRef = useRef(true);

  const goPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const closePrompt = useCallback(() => {
    tokenRef.current += 1;
    setPrompt(null);
    goPhase("idle");
  }, [goPhase]);

  const blockedNow = useCallback((): boolean => {
    const store = getDefaultStore();
    const open = store.get(windowsAtom);
    return isRainBlocked({
      screensaver: store.get(isScreensaverActiveAtom),
      malwarePhase: store.get(malwareAtom).phase,
      keyboardOpen: hasKeyboard(open),
      fullscreenOpen: hasFullscreen(open),
      videoPlaying: videoIsPlaying(open),
    });
  }, []);

  useEffect(() => {
    const check = () => setVideoPlaying(videoIsPlaying(windows));
    check();
    for (const type of MEDIA_EVENTS) document.addEventListener(type, check, true);
    return () => {
      for (const type of MEDIA_EVENTS) document.removeEventListener(type, check, true);
    };
  }, [windows]);

  useEffect(() => {
    if (request <= 0 || request === lastRequestRef.current) return;
    lastRequestRef.current = request;
    if (phaseRef.current !== "idle" || blockedNow()) return;
    const count = getDefaultStore()
      .get(windowsAtom)
      .filter((win) => !win.minimized).length;
    const loaded = import("./rainRun").catch(() => null);
    const lines: PromptLine[] = [
      { text: t("rainPrompt.command"), delay: 180 },
      { text: t("rainPrompt.checking"), delay: 420 },
      { text: t("rainPrompt.clouds"), delay: 420 },
      { text: t("rainPrompt.windows", { count }), delay: 420 },
      { text: t("rainPrompt.registry"), delay: 380 },
      { text: t("rainPrompt.rainPolicy"), delay: 240 },
      { text: t("rainPrompt.wind"), delay: 420 },
    ];
    tokenRef.current += 1;
    setPrompt({
      token: tokenRef.current,
      lines,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      loaded,
    });
    goPhase("prompt");
  }, [request, t, blockedNow, goPhase]);

  const blocked = isRainBlocked({
    screensaver: screensaverActive,
    malwarePhase,
    keyboardOpen: hasKeyboard(windows),
    fullscreenOpen: hasFullscreen(windows),
    videoPlaying,
  });

  useEffect(() => {
    if (!blocked || phase === "idle") return;
    if (phase === "prompt") closePrompt();
    else runRef.current?.stopCalm();
  }, [blocked, phase, closePrompt]);

  const handleDone = useCallback(async () => {
    if (!prompt || phaseRef.current !== "prompt" || tokenRef.current !== prompt.token) return;
    if (blockedNow()) {
      closePrompt();
      return;
    }
    const loaded = await prompt.loaded;
    if (!mountedRef.current) return;
    if (phaseRef.current !== "prompt" || tokenRef.current !== prompt.token) return;
    const stage = stageRef.current;
    if (!loaded || blockedNow() || !stage) {
      closePrompt();
      return;
    }
    tokenRef.current += 1;
    setPrompt(null);
    let finished = false;
    const run = loaded.startRainRun({
      stage,
      onEnd: () => {
        finished = true;
        runRef.current = null;
        if (!mountedRef.current) return;
        goPhase("idle");
        setPrompt(null);
      },
    });
    if (finished) return;
    if (!run) {
      goPhase("idle");
      return;
    }
    runRef.current = run;
    goPhase("raining");
  }, [prompt, blockedNow, closePrompt, goPhase]);

  const onDone = useCallback(() => {
    void handleDone();
  }, [handleDone]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      tokenRef.current += 1;
      phaseRef.current = "idle";
      runRef.current?.stopCalm();
      runRef.current = null;
      getDefaultStore().set(clippyRoofAtom, 0);
      showClippyCanvas();
    };
  }, []);

  return (
    <>
      <div ref={stageRef} className={styles.stage} aria-hidden />
      {phase === "prompt" && prompt && (
        <PromptWindow
          lines={prompt.lines}
          waitForLastLine={prompt.loaded}
          showAllAtOnce={prompt.reducedMotion}
          onDone={onDone}
          onCancel={closePrompt}
        />
      )}
    </>
  );
}
