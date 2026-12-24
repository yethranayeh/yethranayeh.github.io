import type { CSSProperties } from "react";
import { useMemo, useState } from "react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { abayYoutubeThumbnail, abayYoutubeVideoId } from "@/config/winampStartup";
import { winampVisualizerModeAtom } from "@/stores/winamp.atom";

import { formatTime } from "./PlayerDisplay";
import { ModernVisualizer, VisualizerPicker } from "./ModernVisualizer";
import { ModernConfigDeck } from "./ModernConfigDeck";
import { DesktopDanceControls } from "@/features/DesktopDance/DesktopDanceControls";
import { handleTabKey } from "./tabNavigation";
import { resolveMode } from "./visualizer/modes";
import { YoutubeLinkForm } from "./YoutubeLinkForm";
import { youtubeWatchUrl } from "./youtubePlayer";
import type { useWinampPlayer } from "./useWinampPlayer";
import { useWinampTypingSounds } from "./winampTypingSounds";

type Player = ReturnType<typeof useWinampPlayer>;
type Workspace = "playlist" | "mediaLibrary" | "visualizer";
type LibraryView = "music" | "playlist" | "recent" | "recentlyPlayed";

const unknownMetadata = "__unknown__";

function searchTracks(tracks: Player["tracks"], search: string) {
  const query = search.trim().toLocaleLowerCase();
  return query
    ? tracks.filter(({ title, artist, album }) =>
        `${title} ${artist ?? ""} ${album ?? ""}`.toLocaleLowerCase().includes(query),
      )
    : tracks;
}

export function ModernFullView({
  player,
  configOpen,
  workspace,
  setWorkspace,
  toggleConfig,
  compact,
  openFiles,
  openLinkEntry,
  linkEntryOpen,
  closeLinkEntry,
  hue,
  setHue,
  visible,
  youtubeVisible,
  youtubeAmbient,
  setYoutubeAmbient,
  openVisualizerWindow,
  playbackSelectionId,
  onSelectPlaybackTrack,
  onPlayTrack,
}: {
  player: Player;
  configOpen: boolean;
  workspace: Workspace | null;
  setWorkspace(value: Workspace): void;
  toggleConfig(): void;
  compact(): void;
  openFiles(): void;
  openLinkEntry(): void;
  linkEntryOpen: boolean;
  closeLinkEntry(): void;
  hue: number;
  setHue(value: number): void;
  visible: boolean;
  youtubeVisible: boolean;
  youtubeAmbient: boolean;
  setYoutubeAmbient(value: boolean): void;
  openVisualizerWindow(): void;
  playbackSelectionId: string | null;
  onSelectPlaybackTrack(id: string | null): void;
  onPlayTrack(id: string): void;
}) {
  const { t } = useTranslation("content", { keyPrefix: "winamp" });
  const searchTypingSounds = useWinampTypingSounds();
  const youtube = player.track?.youtube;
  const [preferredMode, setMode] = useAtom(winampVisualizerModeAtom);
  const visualizerMode = resolveMode(preferredMode, Boolean(youtube));
  const isAbayVideo = youtube?.videoId === abayYoutubeVideoId;
  const youtubeFailure =
    player.error === "notEmbeddable"
      ? "youtubeNotEmbeddable"
      : player.error === "invalid" ||
          player.error === "unavailable" ||
          player.error === "loadFailed"
        ? "youtubeUnavailable"
        : undefined;
  const youtubeUrl = youtube ? new URL(youtubeWatchUrl(youtube.videoId)) : undefined;
  if (youtubeUrl && player.position > 0) {
    youtubeUrl.searchParams.set("t", `${Math.floor(player.position)}s`);
  }
  const [playlistSearch, setPlaylistSearch] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");
  const [selectedId, setSelectedId] = useState(playbackSelectionId);
  const [selectedIds, setSelectedIds] = useState(
    () => new Set(playbackSelectionId ? [playbackSelectionId] : []),
  );
  const [selectedHistoryId, setSelectedHistoryId] = useState<string>();
  const [libraryView, setLibraryView] = useState<LibraryView>("music");
  const [artistFilter, setArtistFilter] = useState<string | null>(null);
  const [albumFilter, setAlbumFilter] = useState<string | null>(null);
  const selectedPlaylistIndex = player.tracks.findIndex(({ id }) => id === selectedId);
  const removableTracks = player.tracks.filter(({ id }) => selectedIds.has(id));
  const pendingTrack =
    player.libraryTracks.find(({ id }) => id === playbackSelectionId) ??
    player.recentTracks.find(({ id }) => id === playbackSelectionId);
  const detailTrack = pendingTrack ?? player.track;
  const attribution = detailTrack?.attribution;
  const isLibrary = workspace === "mediaLibrary";
  const isRecentlyPlayed = libraryView === "recentlyPlayed";
  const showingHistory = isLibrary && isRecentlyPlayed;
  const libraryTracks =
    libraryView === "playlist"
      ? player.tracks
      : isRecentlyPlayed
        ? player.recentTracks
        : player.libraryTracks;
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
  const filteredPlaylist = searchTracks(player.tracks, playlistSearch);
  const filteredLibrary = useMemo(() => {
    const tracks = searchTracks(libraryTracks, librarySearch).filter(({ artist, album }) => {
      const matchesArtist =
        !artistFilter || (artistFilter === unknownMetadata ? !artist : artist === artistFilter);
      const matchesAlbum =
        !albumFilter || (albumFilter === unknownMetadata ? !album : album === albumFilter);
      return matchesArtist && matchesAlbum;
    });
    return libraryView === "recent"
      ? tracks.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
      : tracks;
  }, [libraryTracks, librarySearch, artistFilter, albumFilter, libraryView]);
  const selectableTracks = isLibrary ? filteredLibrary : filteredPlaylist;
  const allTracksSelected =
    selectableTracks.length > 0 && selectableTracks.every(({ id }) => selectedIds.has(id));

  function selectWorkspace(value: Workspace) {
    setWorkspace(value);
  }

  function chooseLibraryView(value: LibraryView) {
    setLibraryView(value);
    setArtistFilter(null);
    setAlbumFilter(null);
    setLibrarySearch("");
  }

  function toggleTrackSelection(id: string, additive: boolean) {
    if (showingHistory) {
      setSelectedHistoryId(id);
      onSelectPlaybackTrack(id);
      return;
    }

    const updated = additive ? new Set(selectedIds) : new Set<string>();
    let nextSelectedId: string | null = id;
    if (updated.has(id)) {
      updated.delete(id);
      nextSelectedId = selectedId === id ? ([...updated].at(-1) ?? null) : selectedId;
    } else {
      updated.add(id);
    }
    setSelectedIds(updated);
    setSelectedId(nextSelectedId);
    onSelectPlaybackTrack(nextSelectedId);
  }

  function playTrack(id: string) {
    if (showingHistory) {
      setSelectedHistoryId(id);
    } else {
      setSelectedId(id);
      if (!selectedIds.has(id)) {
        setSelectedIds(new Set([id]));
      }
    }
    onPlayTrack(id);
  }

  function removeSelection() {
    for (const { id } of removableTracks) {
      player.removeTrack(id);
    }
    setSelectedIds(new Set());
    setSelectedId(null);
    onSelectPlaybackTrack(null);
  }

  function toggleAllTracks() {
    const updated = allTracksSelected
      ? new Set<string>()
      : new Set(selectableTracks.map(({ id }) => id));
    setSelectedIds(updated);
    if (selectedId && !updated.has(selectedId)) {
      setSelectedId(null);
    }
    if (playbackSelectionId && !updated.has(playbackSelectionId)) {
      onSelectPlaybackTrack(null);
    }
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
          {workspace === "visualizer" ? (
            <div className="wa-avs-controls">
              <VisualizerPicker
                mode={youtube && !youtubeAmbient ? "video" : visualizerMode}
                ambientOnly={Boolean(youtube)}
                videoOption={Boolean(youtube)}
                onChange={(mode) => {
                  if (mode === "video") {
                    setYoutubeAmbient(false);
                  } else {
                    setMode(mode);
                    if (youtube) {
                      setYoutubeAmbient(true);
                    }
                  }
                }}
              />
              <button
                type="button"
                className="wa-mini-pill"
                onClick={openVisualizerWindow}
                data-avs-open-window=""
              >
                {t("visualizer.openWindow")}
              </button>
            </div>
          ) : (
            <input
              className="wa-search-input"
              type="search"
              value={isLibrary ? librarySearch : playlistSearch}
              onChange={(event) => {
                searchTypingSounds.onChange(event);
                (isLibrary ? setLibrarySearch : setPlaylistSearch)(event.currentTarget.value);
              }}
              onKeyDown={searchTypingSounds.onKeyDown}
              onPointerDown={searchTypingSounds.onPointerDown}
              placeholder={t("searchTracks", { defaultValue: "Search tracks, artists…" })}
              aria-label={t("searchMediaLibrary", { defaultValue: "Search Media Library" })}
            />
          )}
        </div>

        {workspace === "playlist" && (
          <div className="wa-lcd-pane" role="tabpanel" data-workspace-panel="playlist">
            <div className="wa-pl-scroll">
              {filteredPlaylist.map((track) => {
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
                    data-selected={selectedIds.has(track.id)}
                    aria-pressed={selectedIds.has(track.id)}
                    onClick={(event) =>
                      toggleTrackSelection(track.id, event.metaKey || event.ctrlKey)
                    }
                    onDoubleClick={() => playTrack(track.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        playTrack(track.id);
                      }
                    }}
                  >
                    <span>
                      {track.id === playbackSelectionId ? "• " : ""}
                      {index + 1}. {track.artist ? `${track.artist} – ${track.title}` : track.title}
                    </span>
                    <span>{duration === undefined ? "–:––" : formatTime(duration)}</span>
                  </button>
                );
              })}
              {filteredPlaylist.length === 0 && (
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
              <button
                type="button"
                className="wa-ml-tree-btn"
                aria-pressed={isRecentlyPlayed}
                data-active={isRecentlyPlayed}
                onClick={() => chooseLibraryView("recentlyPlayed")}
              >
                {t("recentlyPlayed")}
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
                    {filteredLibrary.map((track, rowIndex) => {
                      const index =
                        libraryView === "playlist" ? player.tracks.indexOf(track) : rowIndex;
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
                          data-selected={
                            showingHistory
                              ? track.id === selectedHistoryId
                              : selectedIds.has(track.id)
                          }
                          onClick={(event) =>
                            toggleTrackSelection(track.id, event.metaKey || event.ctrlKey)
                          }
                          onDoubleClick={() => playTrack(track.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              playTrack(track.id);
                            } else if (event.key === " ") {
                              event.preventDefault();
                              toggleTrackSelection(track.id, event.metaKey || event.ctrlKey);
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
                    {filteredLibrary.length === 0 && (
                      <tr>
                        <td colSpan={6}>
                          <div className="wa-empty-message" role="status">
                            {showingHistory && libraryTracks.length === 0
                              ? t("noRecentlyPlayed")
                              : t("noTracksFound")}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        {workspace === "visualizer" && (
          <>
            <div
              className={
                youtube ? "wa-lcd-pane wa-youtube-panel" : "wa-lcd-pane wa-visualizer-panel"
              }
              role="tabpanel"
              data-workspace-panel="visualizer"
            >
              {youtube ? (
                <>
                  <div className="wa-youtube-media" data-ambient={youtubeAmbient || undefined}>
                    {youtubeFailure ? (
                      <div
                        className="wa-youtube-fallback"
                        style={
                          isAbayVideo
                            ? ({
                                "--wa-youtube-thumbnail": `url("${abayYoutubeThumbnail}")`,
                              } as CSSProperties)
                            : undefined
                        }
                      >
                        <div className="wa-youtube-track">
                          <strong>{player.track?.title}</strong>
                          {player.track?.artist && <span>{player.track.artist}</span>}
                        </div>
                        <p role="status">{t(youtubeFailure)}</p>
                        <a
                          className="wa-youtube-cta"
                          href={youtubeUrl?.href}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t("openOnYoutube")}
                        </a>
                      </div>
                    ) : (
                      <div
                        className="winamp-youtube-player"
                        ref={youtubeVisible ? player.setYoutubeHost : undefined}
                      />
                    )}
                    {youtubeAmbient && (
                      <ModernVisualizer mode={visualizerMode} signal={null} visible={visible} />
                    )}
                  </div>
                  {!youtubeFailure && (
                    <div className="wa-youtube-status">
                      <span>{t("youtubeLocalAnalysis")}</span>
                      <a href={youtubeUrl?.href} target="_blank" rel="noopener noreferrer">
                        {t("openOnYoutube")}
                      </a>
                    </div>
                  )}
                </>
              ) : (
                <ModernVisualizer mode={visualizerMode} signal={player.signal} visible={visible} />
              )}
            </div>
            <DesktopDanceControls />
          </>
        )}

        {(workspace === "playlist" || isLibrary) && detailTrack && attribution && (
          <div className="wa-track-credits">
            <div className="wa-track-credit-title">
              <strong>{detailTrack.title}</strong>
              {detailTrack.artist && <span> · {detailTrack.artist}</span>}
            </div>
            <a href={attribution.sourceUrl} target="_blank" rel="noopener noreferrer">
              {attribution.sourceName}
            </a>
            <a href={attribution.licenseUrl} target="_blank" rel="noopener noreferrer">
              {attribution.licenseName}
            </a>
            {attribution.encodedBitrate !== undefined && (
              <span>{t("trackEncoding", { bitrate: attribution.encodedBitrate })}</span>
            )}
          </div>
        )}
        {workspace === "playlist" && linkEntryOpen && (
          <YoutubeLinkForm onAdd={player.addYoutubeTrack} onClose={closeLinkEntry} />
        )}
        <div className="wa-bottom-bar">
          <div className="wa-bottom-btns">
            <button type="button" className="wa-mini-pill" id="pl-btn-add" onClick={openFiles}>
              + {t("add", { defaultValue: "ADD" })}
            </button>
            <button type="button" className="wa-mini-pill" onClick={openLinkEntry}>
              {t("addYoutubeLink")}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-rem"
              disabled={showingHistory || removableTracks.length === 0}
              onClick={removeSelection}
            >
              − {t("remove", { defaultValue: "REM" })}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-sel"
              disabled={showingHistory}
              aria-pressed={!showingHistory && allTracksSelected}
              onClick={toggleAllTracks}
            >
              {t("selectAll", { defaultValue: "SEL ALL" })}
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-up"
              disabled={showingHistory || selectedPlaylistIndex <= 0}
              onClick={() => selectedId && player.moveTrack(selectedId, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="wa-mini-pill"
              id="pl-btn-down"
              disabled={
                showingHistory ||
                selectedPlaylistIndex < 0 ||
                selectedPlaylistIndex >= player.tracks.length - 1
              }
              onClick={() => selectedId && player.moveTrack(selectedId, 1)}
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
            {formatTime(player.position)}
            {player.duration > 0 && ` / ${formatTime(player.duration)}`}
          </div>
        </div>
      </div>
    </section>
  );
}
