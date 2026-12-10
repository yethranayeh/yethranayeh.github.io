import { useState } from "react";
import { useTranslation } from "react-i18next";

import { PlayerButton } from "./PlayerControls";
import { formatTime } from "./PlayerDisplay";

import styles from "./PlayerPanels.module.scss";

export function Playlist({
  tracks,
  currentId,
  duration,
  onAdd,
  onPlay,
  onRemove,
  onMove,
}: {
  tracks: ReadonlyArray<{ id: string; title: string; duration?: number }>;
  currentId?: string;
  duration: number;
  onAdd: () => void;
  onPlay: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const [selectedId, setSelectedId] = useState<string>();
  const selected =
    tracks.find((track) => track.id === selectedId) ??
    tracks.find((track) => track.id === currentId) ??
    tracks[0];
  const selectedIndex = selected ? tracks.indexOf(selected) : -1;

  return (
    <section className={styles.playlist} aria-label={t("playlist")}>
      <div className={styles.panelHeading}>
        <h2>{t("playlist")}</h2>
        <span>{t("trackCount", { count: tracks.length })}</span>
      </div>
      {tracks.length ? (
        <ol className={styles.trackList}>
          {tracks.map(({ id, title, duration: trackDuration }, index) => {
            const length = id === currentId && duration > 0 ? duration : trackDuration;
            return (
              <li key={id}>
                <button
                  type="button"
                  className={styles.track}
                  data-selected={id === selected?.id}
                  aria-current={id === currentId ? "true" : undefined}
                  onClick={() => setSelectedId(id)}
                  onDoubleClick={() => onPlay(id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setSelectedId(id);
                      onPlay(id);
                    }
                  }}
                >
                  <span>{String(index + 1).padStart(2, "0")}.</span>
                  <span title={title}>{title}</span>
                  <span>{length === undefined ? "–:––" : formatTime(length)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.emptyPlaylist}>{t("emptyPlaylist")}</p>
      )}
      <div className={styles.playlistActions}>
        <PlayerButton label={t("addFiles")} onClick={onAdd}>
          {t("addFiles")}
        </PlayerButton>
        <PlayerButton
          label={t("play")}
          glyph="play"
          disabled={!selected}
          onClick={() => selected && onPlay(selected.id)}
        />
        <PlayerButton
          label={t("remove")}
          disabled={!selected}
          onClick={() => selected && onRemove(selected.id)}
        >
          {t("remove")}
        </PlayerButton>
        <PlayerButton
          label={t("moveUp")}
          disabled={selectedIndex <= 0}
          onClick={() => selected && onMove(selected.id, -1)}
        >
          ↑
        </PlayerButton>
        <PlayerButton
          label={t("moveDown")}
          disabled={selectedIndex < 0 || selectedIndex === tracks.length - 1}
          onClick={() => selected && onMove(selected.id, 1)}
        >
          ↓
        </PlayerButton>
      </div>
    </section>
  );
}
