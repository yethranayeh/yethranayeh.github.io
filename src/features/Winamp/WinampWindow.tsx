import type { CSSProperties } from "react";
import type { PlayerMenuGroup } from "./PlayerMenu";
import type { AnalyzerMode } from "./skin/lcd-renderer";
import type { WinampIconName } from "./ModernSurface";
import type { WinampSize } from "./ModernGeometry";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { useWindowContext } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { useIsMobile } from "@/hooks/useIsMobile";
import { soundAtom } from "@/stores/soundAtom";
import { clickSoundCaptureRoot } from "@/utils/interactionSounds";
import { winampPreventsScreensaverAtom } from "@/stores/winamp.atom";
import { addWindowAtom } from "@/stores/window.atom";
import { useDesktopDanceSettings } from "@/features/DesktopDance/settings";

import { ModernFullView } from "./ModernFullView";
import { ModernResizeGrip, useModernGeometry } from "./ModernGeometry";
import { ModernButton, ModernChassis, ModernRange, ModernTitlebar } from "./ModernSurface";
import { analyzerModes, formatTime, PlayerDisplay } from "./PlayerDisplay";
import { PlayerMenu } from "./PlayerMenu";
import { useWinampPlayer } from "./useWinampPlayer";
import { WinampWebMcpTools } from "./WinampWebMcpTools";
import { winampClickSoundHandlers } from "./winampClickSounds";
import {
  defaultWinampPreferences,
  loadWinampPreferences,
  saveWinampPreferences,
  type WinampWorkspace,
} from "./winampPreferences";

import "./modern-skin.scss";

type Workspace = WinampWorkspace;
const transport = [
  ["previous", "prev", "Z"],
  ["play", "playBlue", "X"],
  ["pause", "pause", "C"],
  ["stop", "stop", "V"],
  ["next", "next", "B"],
] as const satisfies readonly [string, WinampIconName, string][];

export function WinampWindow({ openTrack }: Partial<WindowContentProps["winamp"]>) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const window = useWindowContext();
  const fullscreenShell = useIsMobile();
  const { isPinned, launch, setPinned } = window;
  const fileInput = useRef<HTMLInputElement>(null);
  const desktopSound = useAtomValue(soundAtom);
  const addWindow = useSetAtom(addWindowAtom);
  const [preventsScreensaver, setPreventsScreensaver] = useAtom(winampPreventsScreensaverAtom);
  const [preferences] = useState(loadWinampPreferences);
  const [workspace, setWorkspace] = useState<Workspace | null>(preferences.workspace);
  const [configOpen, setConfigOpen] = useState(preferences.configOpen);
  const desktopDance = useDesktopDanceSettings();
  const [linkEntryOpen, setLinkEntryOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [youtubeAmbient, setYoutubeAmbient] = useState(false);
  const [doubleSize, setDoubleSize] = useState(preferences.doubleSize);
  const [shaded, setShaded] = useState(preferences.shaded);
  const [hue, setHue] = useState(preferences.hue);
  const [remaining, setRemaining] = useState(preferences.remaining);
  const [analyzerMode, setAnalyzerMode] = useState<AnalyzerMode>(preferences.analyzerMode);
  const [customSize, setCustomSize] = useState<WinampSize | null>(preferences.customSize);
  const [alwaysOnTop, setAlwaysOnTop] = useState(preferences.alwaysOnTop);
  const [pendingTrackId, setPendingTrackId] = useState<string | null>(null);
  const [resetCount, setResetCount] = useState(0);
  const revealVisualizer = useCallback(() => {
    setShaded(false);
    setConfigOpen(false);
    setWorkspace("visualizer");
  }, []);
  const player = useWinampPlayer({ revealVisualizer });
  const { openAssetTrack, analysisAvailable, playTrack: startTrack } = player;
  const hasPendingTrack =
    pendingTrackId !== null &&
    (player.libraryTracks.some(({ id }) => id === pendingTrackId) ||
      player.recentTracks.some(({ id }) => id === pendingTrackId));
  const selectedTrackId = hasPendingTrack ? pendingTrackId : null;
  const youtubeVisible = workspace === "visualizer" && !!player.track?.youtube;
  const playbackFeedback =
    player.error === "activation"
      ? "playbackNeedsClick"
      : player.error === "playback"
        ? "playbackError"
        : undefined;
  const full = workspace !== null || configOpen;

  useEffect(() => {
    saveWinampPreferences({
      workspace,
      configOpen,
      doubleSize,
      shaded,
      hue,
      remaining,
      analyzerMode,
      customSize,
      alwaysOnTop,
    });
  }, [
    workspace,
    configOpen,
    doubleSize,
    shaded,
    hue,
    remaining,
    analyzerMode,
    customSize,
    alwaysOnTop,
  ]);

  useEffect(() => {
    if (isPinned !== alwaysOnTop) {
      setPinned(alwaysOnTop);
    }
  }, [isPinned, setPinned, alwaysOnTop]);
  const {
    mobile,
    scale,
    width,
    height,
    widthDelta,
    heightDelta,
    compactHeight,
    maxWidth,
    maxHeight,
  } = useModernGeometry(
    full,
    doubleSize,
    customSize,
    youtubeVisible
      ? youtubeAmbient
        ? "videoAndAmbient"
        : "video"
      : workspace === "visualizer"
        ? "audio"
        : null,
  );

  // Not `useLaunchRequest`: the player drops repeats itself, because each new player session has to
  // open the track again.
  useEffect(() => {
    if (openTrack && launch !== undefined) {
      setPendingTrackId(null);
      openAssetTrack({ ...openTrack, launch });
    }
  }, [openTrack, launch, openAssetTrack]);

  const toggleTime = useCallback(() => setRemaining((value) => !value), []);
  const cycleAnalyzer = useCallback(() => {
    setAnalyzerMode(
      (current) => analyzerModes[(analyzerModes.indexOf(current) + 1) % analyzerModes.length],
    );
  }, []);
  const toggleShade = () => setShaded((value) => !value);
  const openVisualizerWindow = () => addWindow("winampVisualizer");
  const openFiles = () => fileInput.current?.click();

  function openLinkEntry() {
    setShaded(false);
    setCustomSize(null);
    setWorkspace("playlist");
    setConfigOpen(false);
    setLinkEntryOpen(true);
  }

  function openFullView(view: Workspace) {
    setCustomSize(null);
    setWorkspace(view);
    setConfigOpen(!mobile);
  }

  function compact() {
    setCustomSize(null);
    setWorkspace(null);
    setConfigOpen(false);
  }

  function toggleFullView(view: Workspace) {
    if (workspace === view) {
      compact();
    } else {
      openFullView(view);
    }
  }

  function toggleConfig() {
    setConfigOpen(!configOpen);
  }

  function toggleSize() {
    setCustomSize(null);
    setDoubleSize(!doubleSize);
  }

  function resize(next: WinampSize) {
    const nextWidth = Math.min(
      maxWidth,
      Math.max(Math.min(496 * (doubleSize ? 2 : 1), maxWidth), next.width),
    );
    const nextHeight = Math.min(maxHeight, Math.max(compactHeight, next.height));
    const expand = nextHeight > compactHeight + 40;
    if (expand && !full) {
      setWorkspace("playlist");
      setConfigOpen(false);
    } else if (!expand && full) {
      setWorkspace(null);
      setConfigOpen(false);
    }
    setCustomSize({ width: nextWidth, height: expand ? nextHeight : compactHeight });
  }

  function addFiles(files: File[]) {
    if (files.length > 0) {
      player.addFiles(files);
      openFullView("playlist");
    }
  }

  function resetSettingsAndSession() {
    desktopDance.reset();
    const defaults = defaultWinampPreferences;
    saveWinampPreferences(defaults);
    setWorkspace(defaults.workspace);
    setConfigOpen(defaults.configOpen);
    setDoubleSize(defaults.doubleSize);
    setShaded(defaults.shaded);
    setHue(defaults.hue);
    setRemaining(defaults.remaining);
    setAnalyzerMode(defaults.analyzerMode);
    setCustomSize(defaults.customSize);
    setAlwaysOnTop(defaults.alwaysOnTop);
    setLinkEntryOpen(false);
    setShowShortcuts(false);
    setYoutubeAmbient(false);
    setPendingTrackId(null);
    setResetCount((count) => count + 1);
    player.resetSession();
  }

  const playTrack = useCallback(
    (id: string) => {
      setPendingTrackId(null);
      startTrack(id);
    },
    [startTrack],
  );
  const runTransportAction = useCallback(
    (name: (typeof transport)[number][0]) => {
      if (name === "play" && selectedTrackId !== null) {
        playTrack(selectedTrackId);
        return;
      }
      if (name === "play" || name === "previous" || name === "next") {
        setPendingTrackId(null);
      }
      player[name]();
    },
    [playTrack, player, selectedTrackId],
  );
  const transportControls = transport.map(([name, icon, shortcut]) => ({
    name,
    icon,
    label: t(name),
    shortcut,
    action: () => runTransportAction(name),
    disabled: !player.track && (name !== "play" || selectedTrackId === null),
  }));

  useEffect(() => {
    if (window.isMinimized || !window.isActive) {
      return;
    }

    function handleKey(event: KeyboardEvent) {
      const field =
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable]");
      if (field || event.defaultPrevented || event.repeat || event.altKey || event.shiftKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "f") {
        event.preventDefault();
        setCustomSize(null);
        setShaded(false);
        setWorkspace(full ? null : "playlist");
        setConfigOpen(!full && !mobile);
        return;
      }
      if (event.metaKey || event.ctrlKey) {
        return;
      }

      const commands: Record<string, () => void> = {
        z: () => runTransportAction("previous"),
        x: () => runTransportAction("play"),
        c: () => runTransportAction("pause"),
        v: () => runTransportAction("stop"),
        b: () => runTransportAction("next"),
        l: () => fileInput.current?.click(),
        r: () => player.setRepeat(!player.repeat),
        s: () => player.setShuffle(!player.shuffle),
        m: () => player.setMuted(!player.muted),
      };
      if (commands[key]) {
        event.preventDefault();
        commands[key]();
      }
    }

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [window.isActive, window.isMinimized, player, runTransportAction, full, mobile]);

  const menu: PlayerMenuGroup[] = [
    {
      id: "file",
      label: t("file"),
      items: [
        { label: t("addFiles"), shortcut: "L", action: openFiles },
        { label: t("addYoutubeLink"), action: openLinkEntry },
      ],
    },
    {
      id: "play",
      label: t("playMenu"),
      items: transportControls,
    },
    {
      id: "options",
      label: t("options"),
      items: [
        {
          label: t("repeat"),
          checked: player.repeat,
          shortcut: "R",
          action: () => player.setRepeat(!player.repeat),
        },
        {
          label: t("shuffle"),
          checked: player.shuffle,
          shortcut: "S",
          action: () => player.setShuffle(!player.shuffle),
        },
        {
          label: t("mute"),
          checked: player.muted,
          shortcut: "M",
          action: () => player.setMuted(!player.muted),
        },
        {
          label: t("equalizer"),
          checked: player.eqEnabled,
          action: () => player.setEqEnabled(!player.eqEnabled),
        },
        { label: t("remainingTime"), checked: remaining, action: toggleTime },
        {
          label: t("preventScreensaverDuringPlayback"),
          checked: preventsScreensaver,
          action: () => setPreventsScreensaver(!preventsScreensaver),
        },
        {
          label: t("desktopEffectsMenu"),
          action: () => {
            setShaded(false);
            setCustomSize(null);
            setWorkspace("visualizer");
            setConfigOpen(false);
          },
        },
        {
          label: t("alwaysOnTop"),
          checked: alwaysOnTop,
          action: () => setAlwaysOnTop(!alwaysOnTop),
        },
        { label: t("resetSettingsAndSession"), action: resetSettingsAndSession },
      ],
    },
    {
      id: "view",
      label: t("view"),
      items: [
        { label: t("compact"), checked: !full, action: compact },
        { label: t("fullView"), checked: full, action: () => openFullView("playlist") },
        {
          label: t("playlist"),
          checked: workspace === "playlist",
          action: () => toggleFullView("playlist"),
        },
        {
          label: t("mediaLibrary"),
          checked: workspace === "mediaLibrary",
          action: () => toggleFullView("mediaLibrary"),
        },
        {
          label: t("audioVisualizer"),
          checked: workspace === "visualizer",
          action: () => toggleFullView("visualizer"),
        },
        { label: t("visualizer.openWindow"), action: openVisualizerWindow },
        ...(mobile ? [] : [{ label: t("doubleSize"), checked: doubleSize, action: toggleSize }]),
        { label: t("windowshade"), checked: shaded, action: toggleShade },
      ],
    },
    {
      id: "help",
      label: t("help"),
      items: [
        {
          label: t("shortcuts"),
          checked: showShortcuts,
          action: () => setShowShortcuts(!showShortcuts),
        },
      ],
    },
  ];

  const title = player.track?.title ?? t("noTrack");
  const lcdState = {
    status: player.status,
    currentTime: player.position,
    track: {
      duration: player.duration,
      kbps: player.track?.kbps,
      khz: player.track?.khz,
      stereo: player.track?.stereo,
      marqueeTitle: player.track
        ? `& ${title
            .replaceAll("–", "-")
            .normalize("NFD")
            .replace(/\p{Mark}/gu, "")
            .toUpperCase()}   `
        : title.toUpperCase(),
    },
    timeRemainingMode: remaining,
    repeat: player.repeat,
    shuffle: player.shuffle,
    eqEnabled: player.eqEnabled,
    analyzerMode: analysisAvailable ? analyzerMode : ("off" as const),
  };
  const geometryStyles = {
    width,
    "--winamp-scale": scale,
    "--winamp-dw": `${widthDelta}px`,
    "--winamp-dh": `${heightDelta}px`,
    "--winamp-hue-rotate": `${hue}deg`,
  } as CSSProperties;

  return (
    <div
      {...clickSoundCaptureRoot}
      {...winampClickSoundHandlers}
      data-winamp-modern=""
      data-mobile={mobile || undefined}
      data-shaded={shaded || undefined}
      data-themed={hue !== 0 || undefined}
      data-youtube-visible={youtubeVisible || undefined}
      data-inactive={!window.isActive || undefined}
      style={geometryStyles}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        if (event.dataTransfer.files.length > 0) {
          event.preventDefault();
          addFiles(Array.from(event.dataTransfer.files));
        }
      }}
    >
      {import.meta.env.DEV && (
        <WinampWebMcpTools
          playTrack={player.playLibraryTrack}
          pause={player.pause}
          revealVisualizer={revealVisualizer}
          openVisualizerWindow={openVisualizerWindow}
        />
      )}
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav,.aac,.opus"
        hidden
        multiple
        onChange={(event) => {
          addFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
      />
      <div className="winamp-viewport" style={{ height: shaded ? Math.ceil(51 * scale) : height }}>
        <div className="winamp-deck-scaler">
          <ModernChassis
            widthDelta={widthDelta}
            heightDelta={heightDelta}
            mobile={mobile}
            repeat={player.repeat}
            shuffle={player.shuffle}
          />
          <ModernTitlebar shaded={shaded} onShade={toggleShade} />
          {!shaded && (
            <>
              <PlayerMenu groups={menu} />
              <PlayerDisplay
                title={title}
                state={lcdState}
                widthDelta={widthDelta}
                mobile={mobile}
                visible={!window.isMinimized}
                signal={player.signal}
                onToggleTime={toggleTime}
                onCycleAnalyzer={cycleAnalyzer}
                analysisAvailable={analysisAvailable}
              />

              <ModernButton
                className="metal-pill-btn btn-top-dropdown"
                icon="dropdownTri"
                label={t("fullView")}
                aria-expanded={full}
                onClick={() => toggleFullView("visualizer")}
              />
              <ModernButton
                className="metal-pill-btn btn-repeat"
                icon="repeatLoop"
                label={t("repeat")}
                aria-keyshortcuts="R"
                aria-pressed={player.repeat}
                data-pressed={player.repeat || undefined}
                onClick={() => player.setRepeat(!player.repeat)}
              />
              <ModernButton
                className="metal-pill-btn btn-shuffle"
                icon="shuffle123"
                label={t("shuffle")}
                aria-keyshortcuts="S"
                aria-pressed={player.shuffle}
                data-pressed={player.shuffle || undefined}
                onClick={() => player.setShuffle(!player.shuffle)}
              />

              <ModernRange
                kind="seek"
                label={t("seek")}
                max={player.duration}
                step={0.01}
                value={player.position}
                valueText={formatTime(player.position)}
                onChange={player.seek}
              />
              <ModernButton
                className="metal-pill-btn btn-eject"
                icon="eject"
                label={t("addFiles")}
                onClick={openFiles}
              />
              <ModernButton
                className="metal-pill-btn btn-pl"
                label={t("playlist")}
                aria-pressed={workspace === null || workspace === "playlist"}
                onClick={() => toggleFullView("playlist")}
              >
                PL
              </ModernButton>
              <ModernButton
                className="metal-pill-btn btn-ml"
                label={t("mediaLibrary")}
                aria-pressed={workspace === "mediaLibrary"}
                onClick={() => toggleFullView("mediaLibrary")}
              >
                ML
              </ModernButton>

              <div className="winamp-transport" role="group" aria-label={t("playMenu")}>
                {transportControls.map(({ name, icon, label, shortcut, disabled, action }) => (
                  <ModernButton
                    key={name}
                    className={`metal-round-btn btn-${name === "previous" ? "prev" : name}`}
                    icon={icon}
                    label={label}
                    title={t("shortcutLabel", { label, key: shortcut })}
                    aria-keyshortcuts={shortcut}
                    disabled={disabled}
                    onClick={action}
                  />
                ))}
              </div>

              <ModernButton
                className="metal-round-btn btn-mute"
                icon={player.muted || !desktopSound.enabled ? "speakerMuted" : "speakerOn"}
                label={t("mute")}
                aria-keyshortcuts="M"
                aria-pressed={player.muted}
                onClick={() => player.setMuted(!player.muted)}
              />
              <ModernRange
                kind="volume"
                label={t("volume")}
                max={100}
                value={player.volume}
                valueText={`${player.volume}%`}
                onChange={player.setVolume}
              />
              <ModernButton
                className="metal-pill-btn btn-config"
                icon="configTri"
                label={t("configuration")}
                aria-expanded={full}
                onClick={full ? compact : () => openFullView("playlist")}
              />

              {full && (
                <ModernFullView
                  key={resetCount}
                  player={player}
                  playbackSelectionId={selectedTrackId}
                  onSelectPlaybackTrack={setPendingTrackId}
                  onPlayTrack={playTrack}
                  configOpen={configOpen}
                  workspace={workspace}
                  setWorkspace={setWorkspace}
                  toggleConfig={toggleConfig}
                  compact={compact}
                  openFiles={openFiles}
                  openLinkEntry={openLinkEntry}
                  linkEntryOpen={linkEntryOpen}
                  closeLinkEntry={() => setLinkEntryOpen(false)}
                  hue={hue}
                  setHue={setHue}
                  visible={!window.isMinimized && (!fullscreenShell || window.isActive)}
                  youtubeVisible={window.isActive && !window.isMinimized}
                  youtubeAmbient={youtubeAmbient}
                  setYoutubeAmbient={setYoutubeAmbient}
                  openVisualizerWindow={openVisualizerWindow}
                />
              )}
              {!mobile && (
                <ModernResizeGrip label={t("resize")} size={{ width, height }} onResize={resize} />
              )}
            </>
          )}
        </div>
      </div>
      {showShortcuts && !shaded && <p className="winamp-feedback">{t("shortcutsText")}</p>}
      {playbackFeedback && !shaded && (
        <p className="winamp-feedback" role="status">
          {t(playbackFeedback)}
        </p>
      )}
      {player.playlistError && !shaded && (
        <p className="winamp-feedback" role="status">
          {t("playlistError")}
        </p>
      )}
    </div>
  );
}
