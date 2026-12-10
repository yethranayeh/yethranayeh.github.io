import type { PlayerMenuGroup } from "./PlayerMenu";

import { useEffect, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import {
  activeWindowIdAtom,
  isWindowAlwaysOnTopAtom,
  setWindowAlwaysOnTopAtom,
} from "@/stores/window.atom";
import { soundAtom } from "@/stores/soundAtom";

import { Equalizer } from "./Equalizer";
import { PlayerButton, PlayerSlider } from "./PlayerControls";
import { formatTime, PlayerDisplay } from "./PlayerDisplay";
import { PlayerMenu } from "./PlayerMenu";
import { Playlist } from "./Playlist";
import { useWinampPlayer } from "./useWinampPlayer";

import styles from "./Winamp.module.scss";
import panels from "./PlayerPanels.module.scss";

const transportKeys = { previous: "Z", play: "X", pause: "C", stop: "V", next: "B" } as const;

export function WinampWindow({ windowId, isVisible }: { windowId: string; isVisible: boolean }) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const fileInput = useRef<HTMLInputElement>(null);
  const isActive = useAtomValue(activeWindowIdAtom) === windowId;
  const pinned = useAtomValue(isWindowAlwaysOnTopAtom)(windowId);
  const setPinned = useSetAtom(setWindowAlwaysOnTopAtom);
  const desktopSound = useAtomValue(soundAtom);
  const player = useWinampPlayer();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [doubleSize, setDoubleSize] = useState(false);
  const [theme, setTheme] = useState<"cobalt" | "graphite">("cobalt");

  const {
    previous,
    play,
    pause,
    stop,
    next,
    repeat,
    setRepeat,
    shuffle,
    setShuffle,
    muted,
    setMuted,
  } = player;
  const noTrack = !player.track;

  useEffect(() => {
    if (!isVisible || !isActive) {
      return;
    }

    const shortcuts: Record<string, () => void> = {
      z: previous,
      x: play,
      c: pause,
      v: stop,
      b: next,
      r: () => setRepeat(!repeat),
      s: () => setShuffle(!shuffle),
      m: () => setMuted(!muted),
    };
    function handleKey(event: KeyboardEvent) {
      const shortcut = shortcuts[event.key.toLowerCase()];
      const editing =
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable]");
      if (
        !shortcut ||
        event.defaultPrevented ||
        event.repeat ||
        editing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }

      event.preventDefault();
      shortcut();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [
    isVisible,
    isActive,
    previous,
    play,
    pause,
    stop,
    next,
    repeat,
    setRepeat,
    shuffle,
    setShuffle,
    muted,
    setMuted,
  ]);

  const openFiles = () => fileInput.current?.click();
  const transport = Object.entries(transportKeys).map(([command, shortcut]) => {
    const name = command as keyof typeof transportKeys;
    return {
      name,
      label: t(name),
      shortcut,
      action: player[name],
      disabled: noTrack,
    };
  });

  const menus: PlayerMenuGroup[] = [
    { label: t("file"), items: [{ label: t("addFiles"), action: openFiles }] },
    { label: t("playMenu"), items: transport },
    {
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
          label: t("alwaysOnTop"),
          checked: pinned,
          action: () => setPinned({ id: windowId, pinned: !pinned }),
        },
      ],
    },
    {
      label: t("view"),
      items: [
        {
          label: t("playlist"),
          checked: playlistOpen,
          action: () => setPlaylistOpen(!playlistOpen),
        },
        { label: t("equalizer"), checked: configOpen, action: () => setConfigOpen(!configOpen) },
        { label: t("doubleSize"), checked: doubleSize, action: () => setDoubleSize(!doubleSize) },
      ],
    },
    {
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

  return (
    <div className={styles.player} data-theme={theme} data-double-size={doubleSize}>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav,.aac,.opus"
        onChange={(event) => {
          player.addFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
          setPlaylistOpen(true);
        }}
        hidden
        multiple
      />

      <PlayerMenu groups={menus} />

      <div className={styles.console}>
        <div className={styles.screenRow}>
          <PlayerDisplay
            title={player.track?.title ?? t("noTrack")}
            position={player.position}
            duration={player.duration}
            status={player.status}
            kbps={player.track?.kbps}
            khz={player.track?.khz}
            stereo={player.track?.stereo}
            eqEnabled={player.eqEnabled}
            analyser={player.analyser}
            visible={isVisible}
          />
          <div className={styles.screenToggles}>
            <PlayerButton
              variant="round"
              label={t("repeat")}
              aria-pressed={player.repeat}
              onClick={() => player.setRepeat(!player.repeat)}
            >
              ↶
            </PlayerButton>
            <PlayerButton
              variant="round"
              label={t("shuffle")}
              aria-pressed={player.shuffle}
              onClick={() => player.setShuffle(!player.shuffle)}
            >
              ↝
            </PlayerButton>
          </div>
        </div>

        <div className={styles.seekRow}>
          <PlayerSlider
            label={t("seek")}
            max={player.duration}
            step={0.01}
            value={player.position}
            valueText={formatTime(player.position)}
            disabled={!player.duration}
            onChange={player.seek}
          />
          <div className={styles.auxiliary}>
            <PlayerButton label={t("addFiles")} glyph="eject" onClick={openFiles} />
            <PlayerButton
              label={t("playlist")}
              aria-expanded={playlistOpen}
              onClick={() => setPlaylistOpen(!playlistOpen)}
            >
              PL
            </PlayerButton>
          </div>
        </div>
      </div>

      <div className={styles.transportDeck}>
        <div className={styles.transport} role="group" aria-label={t("playMenu")}>
          {transport.map(({ name, shortcut, label, action, disabled }) => (
            <PlayerButton
              key={name}
              glyph={name}
              variant="round"
              label={label}
              title={t("shortcutLabel", { label, key: shortcut })}
              aria-keyshortcuts={shortcut}
              disabled={disabled}
              onClick={action}
            />
          ))}
        </div>
        <div className={styles.volumeDeck}>
          <PlayerButton
            label={t("mute")}
            variant="round"
            glyph="mute"
            aria-keyshortcuts="M"
            aria-pressed={player.muted}
            data-silent={player.muted || !desktopSound.enabled}
            onClick={() => player.setMuted(!player.muted)}
          />
          <div className={styles.volume}>
            <div className={styles.volumeTicks} aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <span
                  key={index}
                  data-lit={
                    player.volume >= (index + 1) * 12.5 && desktopSound.enabled && !player.muted
                  }
                />
              ))}
            </div>
            <PlayerSlider
              label={t("volume")}
              value={player.volume}
              valueText={`${player.volume}%`}
              onChange={player.setVolume}
            />
          </div>
          <PlayerButton
            label={`${t("config")} · ${t("equalizer")}`}
            glyph="config"
            aria-expanded={configOpen}
            className={styles.configButton}
            onClick={() => setConfigOpen(!configOpen)}
          >
            CONFIG
          </PlayerButton>
        </div>
      </div>

      {configOpen && (
        <>
          <Equalizer
            enabled={player.eqEnabled}
            bands={player.bands}
            preamp={player.preamp}
            balance={player.balance}
            onEnabledChange={player.setEqEnabled}
            onBandChange={player.setBand}
            onBandsChange={player.setBands}
            onPreampChange={player.setPreamp}
            onBalanceChange={player.setBalance}
          />
          <label className={panels.themeControl}>
            {t("themes")}
            <select
              value={theme}
              onChange={(event) => setTheme(event.currentTarget.value as typeof theme)}
            >
              <option value="cobalt">{t("cobalt")}</option>
              <option value="graphite">{t("graphite")}</option>
            </select>
          </label>
        </>
      )}

      {playlistOpen && (
        <Playlist
          tracks={player.tracks}
          currentId={player.track?.id}
          duration={player.duration}
          onAdd={openFiles}
          onPlay={player.playTrack}
          onRemove={player.removeTrack}
          onMove={player.moveTrack}
        />
      )}
      {showShortcuts && <p className={styles.feedback}>{t("shortcutsText")}</p>}
      {player.error && (
        <p className={styles.feedback} role="status">
          {t("playbackError")}
        </p>
      )}
      {player.playlistError && (
        <p className={styles.feedback} role="status">
          {t("playlistError")}
        </p>
      )}
    </div>
  );
}
