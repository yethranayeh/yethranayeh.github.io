import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { formatTime } from "./PlayerDisplay";
import { ModernVisualizer } from "./ModernVisualizer";
import { ModernConfigDeck } from "./ModernConfigDeck";
import { handleTabKey } from "./tabNavigation";
import type { useWinampPlayer } from "./useWinampPlayer";

type Player = ReturnType<typeof useWinampPlayer>;
type Workspace = "playlist" | "mediaLibrary" | "visualizer";

const unknownMetadata = "__unknown__";

export function ModernFullView({
  player,
  configOpen,
  workspace,
  setWorkspace,
  toggleConfig,
  compact,
  openFiles,
  hue,
  setHue,
  visible,
}: {
  player: Player;
  configOpen: boolean;
  workspace: Workspace | null;
  setWorkspace(value: Workspace): void;
  toggleConfig(): void;
  compact(): void;
  openFiles(): void;
  hue: number;
  setHue(value: number): void;
  visible: boolean;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>(player.track?.id);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [libraryView, setLibraryView] = useState<"music" | "playlist" | "recent">("music");
  const [artistFilter, setArtistFilter] = useState<string | null>(null);
  const [albumFilter, setAlbumFilter] = useState<string | null>(null);
  const selectedTrack = player.tracks.find(({ id }) => id === selectedId);
  const libraryTracks = player.tracks;
  const artists = [
    ...new Set(
      libraryTracks.map(({ artist }) => artist).filter((value): value is string => Boolean(value)),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const albums = [
    ...new Set(
      libraryTracks
        .filter(
          ({ artist }) =>
            !artistFilter || (artistFilter === unknownMetadata ? !artist : artist === artistFilter),
        )
        .map(({ album }) => album)
        .filter((value): value is string => Boolean(value)),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const hasUnknownArtist = libraryTracks.some(({ artist }) => !artist);
  const hasUnknownAlbum = libraryTracks.some(
    ({ artist, album }) =>
      (!artistFilter || (artistFilter === unknownMetadata ? !artist : artist === artistFilter)) &&
      !album,
  );
  const filteredTracks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    let tracks = libraryTracks.filter(({ title, artist, album }) => {
      const matchesQuery =
        !query || `${title} ${artist ?? ""} ${album ?? ""}`.toLocaleLowerCase().includes(query);
      const matchesArtist =
        !artistFilter || (artistFilter === unknownMetadata ? !artist : artist === artistFilter);
      const matchesAlbum =
        !albumFilter || (albumFilter === unknownMetadata ? !album : album === albumFilter);
      return matchesQuery && matchesArtist && matchesAlbum;
    });
    if (libraryView === "recent") {
      tracks = [...tracks].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
    }
    return tracks;
  }, [libraryTracks, search, artistFilter, albumFilter, libraryView]);

  useEffect(() => {
    if (!selectedId || !player.tracks.some(({ id }) => id === selectedId)) {
      setSelectedId(player.track?.id ?? player.tracks[0]?.id);
    }
  }, [player.track?.id, player.tracks, selectedId]);

  function selectWorkspace(value: Workspace) {
    setWorkspace(value);
  }

  function chooseLibraryView(value: "music" | "playlist" | "recent") {
    setLibraryView(value);
    setArtistFilter(null);
    setAlbumFilter(null);
    setSearch("");
  }

  function toggleTrackSelection(id: string, additive: boolean) {
    setSelectedId(id);
    setSelectedIds((current) => {
      const updated = additive ? new Set(current) : new Set<string>();
      if (additive && updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return updated;
    });
  }

  function removeSelection() {
    const ids = selectedIds.size > 0 ? [...selectedIds] : selectedId ? [selectedId] : [];
    for (const id of ids) {
      player.removeTrack(id);
    }
    setSelectedIds(new Set());
    setSelectedId(undefined);
  }

  return (
    <section
      className="winamp-fullview-bay"
      aria-label={t("fullView", { defaultValue: "Winamp 5 Modern Full View" })}
    >
      <ModernConfigDeck player={player} open={configOpen} hue={hue} setHue={setHue} />
      <div className="wa-workspace">
        <div className="wa-tabs-header" style={{ marginBottom: 2 }}>
          <div
            className="wa-tab-list"
            role="tablist"
            aria-label={t("workspaceViews", { defaultValue: "Winamp Workspace Views" })}
          >
            {(["playlist", "mediaLibrary", "visualizer"] as const).map((view) => (
              <button
                key={view}
                type="button"
                className="wa-tab-btn"
                role="tab"
                aria-selected={workspace === view}
                data-workspace={view}
                onClick={() => selectWorkspace(view)}
                onKeyDown={(event) =>
                  handleTabKey(
                    event,
                    ["playlist", "mediaLibrary", "visualizer"],
                    workspace ?? "playlist",
                    selectWorkspace,
                  )
                }
              >
                {view === "playlist"
                  ? t("playlist", { defaultValue: "Playlist (PL)" })
                  : view === "mediaLibrary"
                    ? t("mediaLibrary", { defaultValue: "Media Library (ML)" })
                    : t("audioVisualizer", { defaultValue: "AVS Visualizer" })}
              </button>
            ))}
          </div>
          <input
            className="wa-search-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder={t("searchTracks", { defaultValue: "Search tracks, artists…" })}
            aria-label={t("searchMediaLibrary", { defaultValue: "Search Media Library" })}
          />
        </div>

        {workspace === "playlist" && (
          <div className="wa-lcd-pane" role="tabpanel" data-workspace-panel="playlist">
            <div className="wa-pl-scroll">
              {filteredTracks.map((track) => {
                const index = player.tracks.indexOf(track);
                const duration =
                  track.id === player.track?.id && player.duration > 0
                    ? player.duration
                    : track.duration;
                return (
                  <button
                    key={track.id}
                    type="button"
                    className="wa-pl-row"
                    data-track-id={track.id}
                    data-track-idx={index}
                    data-current={track.id === player.track?.id}
                    data-selected={track.id === selectedId || selectedIds.has(track.id)}
                    onClick={(event) =>
                      toggleTrackSelection(track.id, event.metaKey || event.ctrlKey)
                    }
                    onDoubleClick={() => player.playTrack(track.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        player.playTrack(track.id);
                      }
                    }}
                  >
                    <span>
                      {track.id === selectedId ? "• " : ""}
                      {index + 1}. {track.title}
                    </span>
                    <span>{duration === undefined ? "–:––" : formatTime(duration)}</span>
                  </button>
                );
              })}
              {filteredTracks.length === 0 && (
                <div className="wa-empty-message">
                  {t("noTracksFound", { defaultValue: "No tracks found" })}
                </div>
              )}
            </div>
          </div>
        )}
        {workspace === "mediaLibrary" && (
          <div className="wa-ml-grid" role="tabpanel" data-workspace-panel="mediaLibrary">
            <aside
              className="wa-ml-tree"
              aria-label={t("mediaLibraryCategories", { defaultValue: "Media Library Categories" })}
            >
              <div className="wa-ml-tree-title">
                {t("mediaLibrary", { defaultValue: "Media Library" })}
              </div>
              <button
                type="button"
                className="wa-ml-tree-btn"
                data-active={libraryView === "music"}
                onClick={() => chooseLibraryView("music")}
              >
                {t("musicLibrary", { defaultValue: "Music Library" })}
              </button>
              <button
                type="button"
                className="wa-ml-tree-btn"
                data-active={libraryView === "playlist"}
                onClick={() => chooseLibraryView("playlist")}
              >
                {t("playlists", { defaultValue: "Playlists" })} ({player.tracks.length})
              </button>
              <button
                type="button"
                className="wa-ml-tree-btn"
                data-active={libraryView === "recent"}
                onClick={() => chooseLibraryView("recent")}
              >
                {t("recentlyAdded", { defaultValue: "Recently Added" })}
              </button>
            </aside>
            <div className="wa-ml-right">
              <div className="wa-ml-filters">
                <div className="wa-ml-filter-col">
                  <div className="wa-col-hdr">{t("artists", { defaultValue: "Artists" })}</div>
                  <button
                    type="button"
                    className="wa-filter-item"
                    data-active={artistFilter === null}
                    onClick={() => {
                      setArtistFilter(null);
                      setAlbumFilter(null);
                    }}
                  >
                    {t("allArtists", { defaultValue: "All Artists" })}
                  </button>
                  {artists.map((artist) => (
                    <button
                      key={artist}
                      type="button"
                      className="wa-filter-item"
                      data-active={artistFilter === artist}
                      onClick={() => {
                        setArtistFilter(artist);
                        setAlbumFilter(null);
                      }}
                    >
                      {artist}
                    </button>
                  ))}
                  {hasUnknownArtist && (
                    <button
                      type="button"
                      className="wa-filter-item"
                      data-active={artistFilter === unknownMetadata}
                      onClick={() => {
                        setArtistFilter(unknownMetadata);
                        setAlbumFilter(null);
                      }}
                    >
                      {t("unknownArtist", { defaultValue: "Unknown Artist" })}
                    </button>
                  )}
                </div>
                <div className="wa-ml-filter-col">
                  <div className="wa-col-hdr">{t("albums", { defaultValue: "Albums" })}</div>
                  <button
                    type="button"
                    className="wa-filter-item"
                    data-active={albumFilter === null}
                    onClick={() => setAlbumFilter(null)}
                  >
                    {t("allAlbums", { defaultValue: "All Albums" })}
                  </button>
                  {albums.map((album) => (
                    <button
                      key={album}
                      type="button"
                      className="wa-filter-item"
                      data-active={albumFilter === album}
                      onClick={() => setAlbumFilter(album)}
                    >
                      {album}
                    </button>
                  ))}
                  {hasUnknownAlbum && (
                    <button
                      type="button"
                      className="wa-filter-item"
                      data-active={albumFilter === unknownMetadata}
                      onClick={() => setAlbumFilter(unknownMetadata)}
                    >
                      {t("unknownAlbum", { defaultValue: "Unknown Album" })}
                    </button>
                  )}
                </div>
              </div>
              <div className="wa-track-scroll">
                <table className="wa-track-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{t("title", { defaultValue: "Title" })}</th>
                      <th>{t("artist", { defaultValue: "Artist" })}</th>
                      <th>{t("album", { defaultValue: "Album" })}</th>
                      <th>{t("time", { defaultValue: "Time" })}</th>
                      <th>KBPS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTracks.map((track) => {
                      const index = player.tracks.indexOf(track);
                      const duration =
                        track.id === player.track?.id && player.duration > 0
                          ? player.duration
                          : track.duration;
                      return (
                        <tr
                          key={track.id}
                          className="wa-ml-track-row"
                          data-track-id={track.id}
                          data-playing={track.id === player.track?.id}
                          data-selected={track.id === selectedId || selectedIds.has(track.id)}
                          onClick={(event) =>
                            toggleTrackSelection(track.id, event.metaKey || event.ctrlKey)
                          }
                          onDoubleClick={() => player.playTrack(track.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              player.playTrack(track.id);
                            }
                          }}
                          tabIndex={0}
                        >
                          <td>{index + 1}</td>
                          <td>{track.title}</td>
                          <td>{track.artist ?? "—"}</td>
                          <td>{track.album ?? "—"}</td>
                          <td>{duration === undefined ? "–:––" : formatTime(duration)}</td>
                          <td>{track.kbps ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        {workspace === "visualizer" && (
          <div className="wa-lcd-pane" role="tabpanel" data-workspace-panel="visualizer">
            <ModernVisualizer
              analyser={player.status === "playing" ? player.analyser : null}
              visible={visible}
            />
          </div>
        )}

        <div className="wa-bottom-bar">
          <div className="wa-bottom-btns">
            <button type="button" className="wa-mini-pill" id="pl-btn-add" onClick={openFiles}>
              + {t("add", { defaultValue: "ADD" })}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-rem"
              disabled={!selectedTrack}
              onClick={removeSelection}
            >
              − {t("remove", { defaultValue: "REM" })}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-sel"
              aria-pressed={
                filteredTracks.length > 0 && filteredTracks.every(({ id }) => selectedIds.has(id))
              }
              onClick={() =>
                setSelectedIds(
                  filteredTracks.length > 0 && filteredTracks.every(({ id }) => selectedIds.has(id))
                    ? new Set()
                    : new Set(filteredTracks.map(({ id }) => id)),
                )
              }
            >
              {t("selectAll", { defaultValue: "SEL ALL" })}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-up"
              disabled={!selectedTrack || player.tracks.indexOf(selectedTrack) <= 0}
              onClick={() => selectedTrack && player.moveTrack(selectedTrack.id, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-down"
              disabled={
                !selectedTrack || player.tracks.indexOf(selectedTrack) >= player.tracks.length - 1
              }
              onClick={() => selectedTrack && player.moveTrack(selectedTrack.id, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-eq-toggle"
              aria-pressed={configOpen}
              onClick={toggleConfig}
            >
              {configOpen
                ? t("hideEq", { defaultValue: "HIDE EQ" })
                : t("showEq", { defaultValue: "SHOW EQ" })}
            </button>
            <button type="button" className="wa-mini-pill" id="pl-btn-compact" onClick={compact}>
              ▲ {t("compact", { defaultValue: "COMPACT" })}
            </button>
          </div>
          <div className="wa-lcd-time-pill">
            {formatTime(player.position)} / {formatTime(player.duration)}
          </div>
        </div>
      </div>
    </section>
  );
}
