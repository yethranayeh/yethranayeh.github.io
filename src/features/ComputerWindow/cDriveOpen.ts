import {
  mediaViewerWindow,
  openInNotepad,
  type OpenWindowRequest,
} from "@/config/windows";
import { formatExplorerPath } from "@/utils/explorerPaths";
import { requestRain } from "@/features/Rain/request";
import type { CDriveFile, CDriveLookupEntry } from "./cDrive";

/** The `addWindowAtom` setter, narrowed to what opening a C: file needs. */
export type AddWindow = (request: OpenWindowRequest) => void;

/** Opens a file from drive C: the way the C: list says: viewer, Winamp, browser, program, batch or Notepad. */
export function openCDriveFile(
  entry: CDriveLookupEntry,
  addWindow: AddWindow,
): void {
  if (entry.node.kind !== "file") return;
  const file: CDriveFile = entry.node;
  const open = file.open;
  switch (open.type) {
    case "image": {
      const publicPath = file.publicPath;
      if (!publicPath) return;
      addWindow({
        window: mediaViewerWindow(
          { name: file.name, path: publicPath, kind: "image" },
          { fullscreen: open.fullscreen },
        ),
        props: {
          src: publicPath,
          ...(open.fullscreen && { fullscreen: true }),
          ...(open.lunge && { lunge: true }),
        },
      });
      return;
    }
    case "video": {
      const publicPath = file.publicPath;
      if (!publicPath) return;
      addWindow({
        window: mediaViewerWindow({ name: file.name, path: publicPath, kind: "video" }),
        props: { src: publicPath },
      });
      return;
    }
    case "audio": {
      const publicPath = file.publicPath;
      if (!publicPath) return;
      addWindow({
        window: "winamp",
        props: { openTrack: { url: publicPath, title: file.name } },
      });
      return;
    }
    case "url":
      addWindow({ window: "experiences", props: { initialUrl: open.url } });
      return;
    case "program":
      addWindow(open.window);
      return;
    case "batch":
      addWindow({ window: "terminal", props: { initialCommand: "splash" } });
      return;
    case "rain":
      requestRain();
      return;
    case "text":
      addWindow(
        openInNotepad(
          formatExplorerPath({ kind: "drive", drive: "C", path: entry.path }),
          { readOnly: true, url: file.publicPath, textKey: open.textKey },
        ),
      );
      return;
    case "log":
      addWindow(
        openInNotepad(formatExplorerPath({ kind: "drive", drive: "C", path: entry.path }), {
          clippyLog: true,
        }),
      );
      return;
  }
}
