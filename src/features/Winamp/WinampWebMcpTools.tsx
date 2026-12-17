import { useStore } from "jotai";

import type { WebMcpTool } from "@/features/WebMcp/model-context";
import { useWebMcpTools } from "@/features/WebMcp/useWebMcpTools";
import {
  winampBuiltInTracks,
  winampCurrentTrackAtom,
  winampPlaybackStatusAtom,
  winampVisualizerModeAtom,
} from "@/stores/winamp.atom";

import type { useWinampPlayer } from "./useWinampPlayer";
import { ambientModes, reactiveModes, resolveMode } from "./visualizer/modes";

type Props = {
  playTrack: ReturnType<typeof useWinampPlayer>["playLibraryTrack"];
  pause: () => void;
  revealVisualizer: () => void;
  openVisualizerWindow: () => void;
};

const library = winampBuiltInTracks.map(({ id, title, artist }) => ({ id, title, artist }));
const visualizerModes = [...reactiveModes, ...ambientModes];
const emptyInput = { type: "object", properties: {}, additionalProperties: false };

function createWinampTools(
  getState: () => Props & { store: ReturnType<typeof useStore> },
): WebMcpTool[] {
  return [
    {
      name: "winamp_library",
      description: "List Winamp's built-in tracks, current playback status, and visualizer mode.",
      inputSchema: emptyInput,
      annotations: { readOnlyHint: true },
      execute() {
        const { store } = getState();
        const current = store.get(winampCurrentTrackAtom);
        return {
          tracks: library,
          track: library.find(({ id }) => id === current?.id) ?? null,
          status: store.get(winampPlaybackStatusAtom),
          mode: resolveMode(store.get(winampVisualizerModeAtom), Boolean(current?.youtube)),
        };
      },
    },
    {
      name: "winamp_play",
      description: "Play a built-in track by its ID from winamp_library.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string", enum: library.map(({ id }) => id) } },
        required: ["id"],
        additionalProperties: false,
      },
      async execute(input) {
        const id = input && typeof input === "object" && "id" in input ? input.id : undefined;
        const track = library.find((entry) => entry.id === id);
        if (!track) {
          return { ok: false, error: "Select a track ID from winamp_library." };
        }

        const result = await getState().playTrack(track.id);
        if (result === "playing") {
          return { ok: true, track, status: result };
        }
        if (result === "activation") {
          return {
            ok: false,
            track,
            status: "needs_user_action",
            error: "Press Play in Winamp to start the selected track.",
          };
        }
        return { ok: false, track, error: "Winamp could not start this track." };
      },
    },
    {
      name: "winamp_pause",
      description: "Pause the current Winamp playback.",
      inputSchema: emptyInput,
      execute() {
        getState().pause();
        return { ok: true };
      },
    },
    {
      name: "winamp_visualizer",
      description: "Show a Winamp AVS mode inline or in a separate window.",
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: visualizerModes },
          view: { type: "string", enum: ["inline", "window"], default: "inline" },
        },
        required: ["mode"],
        additionalProperties: false,
      },
      execute(input) {
        if (!input || typeof input !== "object" || !("mode" in input)) {
          return { ok: false, error: "Choose an AVS mode." };
        }
        const preferred = visualizerModes.find((mode) => mode === input.mode);
        const view = "view" in input ? input.view : "inline";
        if (!preferred || (view !== "inline" && view !== "window")) {
          return { ok: false, error: "Choose a supported AVS mode and view." };
        }
        const { store, revealVisualizer, openVisualizerWindow } = getState();
        store.set(winampVisualizerModeAtom, preferred);
        if (view === "window") {
          openVisualizerWindow();
        } else {
          revealVisualizer();
        }
        const mode = resolveMode(preferred, Boolean(store.get(winampCurrentTrackAtom)?.youtube));
        return { ok: true, mode, view };
      },
    },
  ];
}

export function WinampWebMcpTools(props: Props) {
  const store = useStore();
  useWebMcpTools({ ...props, store }, createWinampTools);
  return null;
}
