import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useAtomValue, useSetAtom } from "jotai";
import { MessageBox, ScrollView, TreeView, type TreeLeaf } from "react95-tailwind";
import { useTranslation } from "react-i18next";
import { srcTree, type SrcFolder } from "virtual:source-files";
import GridIcon from "pixelarticons/svg/grid.svg?react";
import ListIcon from "pixelarticons/svg/list.svg?react";
import { AudioButton } from "@/components/AudioButton";
import { DiscLoader } from "@/components/DiscLoader";
import { AddressBar } from "@/components/windows/AddressBar";
import { MenuBar, type MenuItem } from "@/components/windows/MenuBar";
import { ScrollArea } from "@/components/windows/ScrollArea";
import { StatusBar } from "@/components/windows/StatusBar";
import { Toolbar } from "@/components/windows/Toolbar";
import { useLaunchRequest, useWindowContext } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { openInNotepad, type WindowKey } from "@/config/windows";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useWindowTitle } from "@/hooks/useWindowTitle";
import { bookmarksAtom } from "@/stores/bookmarks.atom";
import { addWindowAtom } from "@/stores/window.atom";
import {
  CONTROL_PANEL,
  explorerDrives,
  formatExplorerPath,
  parentPlace,
  parseExplorerPath,
  type DriveLetter,
  type ExplorerPlace,
} from "@/utils/explorerPaths";
import { playButtonSound, playMessageBoxButtonSound } from "@/utils/interactionSounds";
import { useClippyNotesSnapshot } from "../Clippy/useClippyLog";
import { useWorkspace } from "../VisitorWorkspace/browser-workspace";
import { sourceTextLoadingAtom } from "../Notepad/sourceText";
import { downloadFile, workspaceZip } from "../VisitorWorkspace/export";
import {
  workspaceErrorMessage,
  workspaceMessageText,
  type WorkspaceTranslator,
} from "../VisitorWorkspace/messages";
import { textContent, visitorHome, type VisitorWorkspace } from "../VisitorWorkspace/workspace";
import {
  addressIcon,
  controlPanelItems,
  driveDisplay,
  explorerTypeKind,
  fileExtension,
  fileIcon,
  findSourceEntry,
  findSourceFolder,
  sortExplorerEntries,
  type ExplorerSortColumn,
} from "./explorerFiles";
import {
  cDriveEntryPath,
  cDriveEntryVisible,
  cDriveRoot,
  findCDriveEntry,
  type CDriveEntry,
  type CDriveFile,
  type CDriveFolder,
  type CDriveProgramWindow,
} from "./cDrive";
import { openCDriveFile } from "./cDriveOpen";
import styles from "./ComputerWindow.module.scss";

const driveLetters = Object.keys(explorerDrives) as DriveLetter[];

type FileTarget = { drive: DriveLetter; path: string; name: string };

type ExplorerItem =
  | { kind: "drive"; key: string; name: string; icon: string; drive: DriveLetter }
  | { kind: "controlPanel"; key: string; name: string; icon: string }
  | {
      kind: "applet";
      key: string;
      name: string;
      icon: string;
      window: WindowKey;
      typeText: string;
    }
  | { kind: "folder"; key: string; name: string; icon: string; place: ExplorerPlace }
  | { kind: "file"; key: string; name: string; icon: string; file: FileTarget; size?: number };

type Dialog =
  | { kind: "copy" }
  | { kind: "format" }
  | { kind: "notFound"; value: string }
  | { kind: "cannotOpen"; name: string }
  | { kind: "error"; error: unknown };

type ResolvedVisitorPath =
  | { kind: "folder"; place: ExplorerPlace }
  | { kind: "file"; file: FileTarget };

function isCoarsePointer() {
  return matchMedia("(pointer: coarse)").matches;
}

function readVisitorDir(workspace: VisitorWorkspace | undefined, path: string) {
  if (!workspace) return undefined;
  try {
    if (!workspace.exists(path) || workspace.stat(path).type !== "dir") return undefined;
    return workspace.readDir(path);
  } catch {
    return undefined;
  }
}

function resolveVisitorPath(
  workspace: VisitorWorkspace | undefined,
  path: string,
): ResolvedVisitorPath | undefined {
  if (path === visitorHome) {
    return { kind: "folder", place: { kind: "drive", drive: "A", path: visitorHome } };
  }
  if (!workspace || !path.startsWith(`${visitorHome}/`)) return undefined;
  const segments = path.slice(visitorHome.length + 1).split("/");
  let current = visitorHome;
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    if (!segment) return undefined;
    let entries;
    try {
      entries = workspace.readDir(current);
    } catch {
      return undefined;
    }
    const lower = segment.toLowerCase();
    const match = entries.find((entry) => entry.name.toLowerCase() === lower);
    if (!match) return undefined;
    current = `${current}/${match.name}`;
    const last = index === segments.length - 1;
    if (match.type === "dir") {
      if (last) return { kind: "folder", place: { kind: "drive", drive: "A", path: current } };
    } else if (last) {
      return { kind: "file", file: { drive: "A", path: current, name: match.name } };
    } else {
      return undefined;
    }
  }
  return undefined;
}

function visitorFolderNodes(
  workspace: VisitorWorkspace | undefined,
  path: string,
  currentId: string,
): TreeLeaf<string>[] {
  const nodes: TreeLeaf<string>[] = [];
  for (const entry of readVisitorDir(workspace, path) ?? []) {
    if (entry.type !== "dir") continue;
    const childPath = `${path}/${entry.name}`;
    const id = formatExplorerPath({ kind: "drive", drive: "A", path: childPath });
    const children = visitorFolderNodes(workspace, childPath, currentId);
    nodes.push({
      id,
      label: entry.name,
      icon: <img src={id === currentId ? "/icon/folder_open.ico" : "/icon/folder.ico"} alt="" />,
      items: children.length ? children : undefined,
    });
  }
  return nodes;
}

function cDriveFolderNodes(folder: CDriveFolder, currentId: string): TreeLeaf<string>[] {
  const nodes: TreeLeaf<string>[] = [];
  for (const entry of folder.children) {
    if (entry.kind !== "folder") continue;
    const path = cDriveEntryPath(entry);
    if (path === undefined) continue;
    const id = formatExplorerPath({ kind: "drive", drive: "C", path });
    const children = cDriveFolderNodes(entry, currentId);
    const icon =
      entry.icon === "favorites"
        ? "/icon/folder_favorites.ico"
        : entry.icon === "pictures"
          ? "/icon/folder_pictures.ico"
          : id === currentId
            ? "/icon/folder_open.ico"
            : "/icon/folder.ico";
    nodes.push({
      id,
      label: entry.name,
      icon: <img src={icon} alt="" />,
      items: children.length ? children : undefined,
    });
  }
  return nodes;
}

const programIcons: Record<CDriveProgramWindow, string> = {
  winamp: "/icon/winamp.svg",
  terminal: "/icon/terminal.svg",
  experiences: "/icon/internet_explorer.ico",
  vigenereCipher: "/icon/program.ico",
};

function cDriveItem(entry: CDriveEntry, path: string): ExplorerItem {
  if (entry.kind === "folder") {
    return {
      kind: "folder",
      key: `C:${path}`,
      name: entry.name,
      icon:
        entry.icon === "favorites"
          ? "/icon/folder_favorites.ico"
          : entry.icon === "pictures"
            ? "/icon/folder_pictures.ico"
            : "/icon/folder.ico",
      place: { kind: "drive", drive: "C", path },
    };
  }
  return {
    kind: "file",
    key: `C:${path}`,
    name: entry.name,
    icon: cDriveFileIcon(entry),
    file: { drive: "C", path, name: entry.name },
  };
}

function cDriveFileIcon(entry: CDriveFile): string {
  return entry.open.type === "program" ? programIcons[entry.open.window] : fileIcon(entry.name);
}

function sourceFolderNodes(folder: SrcFolder, currentId: string): TreeLeaf<string>[] {
  const nodes: TreeLeaf<string>[] = [];
  for (const entry of folder.children) {
    if (entry.kind !== "folder") continue;
    const id = formatExplorerPath({ kind: "drive", drive: "D", path: entry.path });
    const children = sourceFolderNodes(entry, currentId);
    nodes.push({
      id,
      label: entry.name,
      icon: <img src={id === currentId ? "/icon/folder_open.ico" : "/icon/folder.ico"} alt="" />,
      items: children.length ? children : undefined,
    });
  }
  return nodes;
}

export function ComputerWindow({ initialPath }: Partial<WindowContentProps["computer"]>) {
  const { t, i18n } = useTranslation("content");
  const addWindow = useSetAtom(addWindowAtom);
  const { close, isMinimized } = useWindowContext();
  const workspace = useWorkspace();
  // Re-render when Clippy's notes change, so the log appears or goes away in the C: listing.
  useClippyNotesSnapshot();
  // The same for bookmarks and their shortcuts in Favorites.
  useAtomValue(bookmarksAtom);
  const isMobile = useIsMobile();
  const treeRef = useRef<HTMLUListElement>(null);
  const treePaneRef = useRef<HTMLElement>(null);
  const sourceTextLoading = useAtomValue(sourceTextLoadingAtom);
  const sourceLoading = sourceTextLoading > 0;
  const [showReadDisc, setShowReadDisc] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number }>();
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const [place, setPlace] = useState<ExplorerPlace>({ kind: "computer" });
  const [showTree, setShowTree] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [dialog, setDialog] = useState<Dialog>();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"icons" | "details">("icons");
  const [sort, setSort] = useState<{ column: ExplorerSortColumn; ascending: boolean }>({
    column: "name",
    ascending: true,
  });

  useEffect(() => {
    if (!sourceLoading) {
      setShowReadDisc(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setPointer(pointerRef.current ?? undefined);
      setShowReadDisc(true);
    }, 200);
    return () => {
      window.clearTimeout(timer);
      setShowReadDisc(false);
    };
  }, [sourceLoading]);

  useEffect(() => {
    if (!showReadDisc || isCoarsePointer()) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const next = { x: event.clientX, y: event.clientY };
      pointerRef.current = next;
      setPointer(next);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [showReadDisc]);

  function trackPointer(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;
    const next = { x: event.clientX, y: event.clientY };
    pointerRef.current = next;
    if (showReadDisc) setPointer(next);
  }

  useLaunchRequest(() => {
    const parsed = initialPath ? parseExplorerPath(initialPath) : undefined;
    if (parsed) setPlace(parsed);
    setSelectedKey(undefined);
    setDialog(undefined);
  });

  const placeDrive = place.kind === "drive" ? place : undefined;
  const visitorEntries =
    placeDrive?.drive === "A" ? readVisitorDir(workspace, placeDrive.path) : undefined;
  const sourceFolder =
    placeDrive?.drive === "D" ? findSourceFolder(srcTree, placeDrive.path) : undefined;
  const cFolder = placeDrive?.drive === "C" ? findCDriveEntry(placeDrive.path)?.node : undefined;
  const visitorPlaceMissing =
    placeDrive?.drive === "A" && workspace !== undefined && visitorEntries === undefined;
  const sourcePlaceMissing = placeDrive?.drive === "D" && sourceFolder === undefined;
  const cPlaceMissing = placeDrive?.drive === "C" && cFolder?.kind !== "folder";

  useEffect(() => {
    if (place.kind !== "drive") return;
    if (!visitorPlaceMissing && !sourcePlaceMissing && !cPlaceMissing) return;
    setPlace({ kind: "drive", drive: place.drive, path: explorerDrives[place.drive].root });
    setSelectedKey(undefined);
  }, [place, visitorPlaceMissing, sourcePlaceMissing, cPlaceMissing]);

  // Keep the tree open down to the current folder without collapsing user-expanded branches.
  useEffect(() => {
    const required = new Set<string>([formatExplorerPath({ kind: "computer" })]);
    if (place.kind === "drive") {
      required.add(
        formatExplorerPath({
          kind: "drive",
          drive: place.drive,
          path: explorerDrives[place.drive].root,
        }),
      );
      for (
        let parent = parentPlace(place);
        parent?.kind === "drive";
        parent = parentPlace(parent)
      ) {
        required.add(formatExplorerPath(parent));
      }
    }
    setExpanded((current) => {
      const missing = [...required].filter((id) => !current.includes(id));
      return missing.length ? [...current, ...missing] : current;
    });
  }, [place, showTree, isMobile]);

  // Scroll the selected item into view inside the tree pane after expansion has rendered.
  useEffect(() => {
    if (!showTree || isMobile) return;
    const tree = treeRef.current;
    const pane = tree?.parentElement;
    if (!tree || !pane) return;
    const selected = tree.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]');
    if (!selected) return;
    const itemRect = selected.getBoundingClientRect();
    const paneRect = pane.getBoundingClientRect();
    if (itemRect.top < paneRect.top) pane.scrollTop += itemRect.top - paneRect.top;
    else if (itemRect.bottom > paneRect.bottom) pane.scrollTop += itemRect.bottom - paneRect.bottom;
  }, [place, expanded, showTree, isMobile]);

  const driveRoot = placeDrive ? explorerDrives[placeDrive.drive].root : undefined;
  const folderName =
    placeDrive && placeDrive.path !== driveRoot
      ? (placeDrive.path.split("/").filter(Boolean).pop() ?? driveDisplay[placeDrive.drive].name)
      : undefined;
  useWindowTitle(
    place.kind === "computer"
      ? t("menu:window.myComputer")
      : place.kind === "controlPanel"
        ? t("computer.controlPanel")
        : (folderName ?? driveDisplay[place.drive].name),
  );

  const addressValue =
    place.kind === "computer"
      ? t("menu:window.myComputer")
      : place.kind === "controlPanel"
        ? t("computer.controlPanel")
        : formatExplorerPath(place);
  const currentId = formatExplorerPath(place);

  const treeNodes: TreeLeaf<string>[] = [
    {
      id: formatExplorerPath({ kind: "computer" }),
      label: t("menu:window.myComputer"),
      icon: <img src="/icon/program.ico" alt="" />,
      items: [
        ...driveLetters.map((drive): TreeLeaf<string> => {
          const root = explorerDrives[drive].root;
          return {
            id: formatExplorerPath({ kind: "drive", drive, path: root }),
            label: driveDisplay[drive].name,
            icon: <img src={driveDisplay[drive].icon} alt="" />,
            items:
              drive === "A"
                ? visitorFolderNodes(workspace, root, currentId)
                : drive === "C"
                  ? cDriveFolderNodes(cDriveRoot, currentId)
                  : sourceFolderNodes(srcTree, currentId),
          };
        }),
        {
          id: formatExplorerPath({ kind: "controlPanel" }),
          label: t("computer.controlPanel"),
          icon: <img src="/icon/control_panel.ico" alt="" />,
        },
      ],
    },
  ];

  function navigate(next: ExplorerPlace) {
    setPlace(next);
    setSelectedKey(undefined);
  }

  let items: ExplorerItem[];
  if (place.kind === "computer") {
    items = [
      ...driveLetters.map(
        (drive): ExplorerItem => ({
          kind: "drive",
          key: `drive:${drive}`,
          name: driveDisplay[drive].name,
          icon: driveDisplay[drive].icon,
          drive,
        }),
      ),
      {
        kind: "controlPanel",
        key: "place:controlPanel",
        name: t("computer.controlPanel"),
        icon: "/icon/control_panel.ico",
      },
    ];
  } else if (place.kind === "controlPanel") {
    items = controlPanelItems.map(
      (entry): ExplorerItem => ({
        kind: "applet",
        key: `applet:${entry.id}`,
        name: t(entry.nameKey),
        icon: entry.icon,
        window: entry.window,
        typeText: t(entry.typeKey),
      }),
    );
  } else if (place.drive === "A") {
    const folderPath = place.path;
    items = (visitorEntries ?? []).map((entry): ExplorerItem => {
      const itemPath = `${folderPath}/${entry.name}`;
      return entry.type === "dir"
        ? {
            kind: "folder",
            key: `A:${itemPath}`,
            name: entry.name,
            icon: "/icon/folder.ico",
            place: { kind: "drive", drive: "A", path: itemPath },
          }
        : {
            kind: "file",
            key: `A:${itemPath}`,
            name: entry.name,
            icon: fileIcon(entry.name),
            file: { drive: "A", path: itemPath, name: entry.name },
            size: entry.size ?? 0,
          };
    });
  } else if (place.drive === "C") {
    const folder = cFolder?.kind === "folder" ? cFolder : undefined;
    items = (folder?.children ?? []).flatMap((entry) => {
      if (!cDriveEntryVisible(entry)) return [];
      const entryPath = cDriveEntryPath(entry);
      return entryPath === undefined ? [] : [cDriveItem(entry, entryPath)];
    });
  } else {
    items = (sourceFolder?.children ?? []).map(
      (entry): ExplorerItem =>
        entry.kind === "folder"
          ? {
              kind: "folder",
              key: `D:${entry.path}`,
              name: entry.name,
              icon: "/icon/folder.ico",
              place: { kind: "drive", drive: "D", path: entry.path },
            }
          : {
              kind: "file",
              key: `D:${entry.path}`,
              name: entry.name,
              icon: fileIcon(entry.name),
              file: { drive: "D", path: entry.path, name: entry.name },
              size: entry.size,
            },
    );
  }

  const loading = placeDrive?.drive === "A" && workspace === undefined;
  const selectedItem = items.find((item) => item.key === selectedKey);
  const onDriveA = placeDrive?.drive === "A";

  function openFile(file: FileTarget) {
    if (file.drive === "C") {
      const entry = findCDriveEntry(file.path);
      if (entry?.node.kind !== "file") {
        setDialog({ kind: "cannotOpen", name: file.name });
        return;
      }
      openCDriveFile(entry, addWindow);
      return;
    }
    if (file.drive === "D") {
      const entry = findSourceEntry(srcTree, file.path);
      if (entry?.kind !== "file" || !entry.hasText) {
        setDialog({ kind: "cannotOpen", name: entry?.name ?? file.name });
        return;
      }
      addWindow(openInNotepad(entry.path, { readOnly: true }));
      return;
    }
    if (!workspace) {
      setDialog({ kind: "cannotOpen", name: file.name });
      return;
    }
    try {
      const bytes = workspace.read(file.path);
      // Throws for a file that is not text, so the dialog shows instead of an empty Notepad.
      textContent(bytes);
      addWindow(openInNotepad(file.path));
    } catch {
      setDialog({ kind: "cannotOpen", name: file.name });
    }
  }

  function openItem(item: ExplorerItem) {
    if (item.kind === "drive") {
      navigate({ kind: "drive", drive: item.drive, path: explorerDrives[item.drive].root });
    } else if (item.kind === "controlPanel") {
      navigate({ kind: "controlPanel" });
    } else if (item.kind === "folder") {
      navigate(item.place);
    } else if (item.kind === "applet") {
      addWindow(item.window);
    } else {
      openFile(item.file);
    }
  }

  function handleItemClick(item: ExplorerItem, detail: number) {
    playButtonSound();
    setSelectedKey(item.key);
    if (detail === 0 || (isCoarsePointer() && detail <= 1)) openItem(item);
  }

  function handleItemDoubleClick(item: ExplorerItem) {
    if (!isCoarsePointer()) openItem(item);
  }

  function typeLabel(item: ExplorerItem): string {
    if (item.kind === "controlPanel") return t("computer.typeControlPanel");
    if (item.kind === "applet") return item.typeText;
    if (item.kind === "file" && item.file.drive === "C") {
      const entry = findCDriveEntry(item.file.path);
      if (
        entry?.node.kind === "file" &&
        (entry.node.open.type === "program" || entry.node.open.type === "batch")
      ) {
        return t("computer.typeProgram");
      }
    }
    const extension = fileExtension(item.name).toUpperCase();
    switch (explorerTypeKind(item)) {
      case "folder":
        return t("computer.typeFolder");
      case "driveA":
        return t("computer.typeDriveA");
      case "driveC":
        return t("computer.typeDriveC");
      case "driveD":
        return t("computer.typeDriveD");
      case "text":
        return t("computer.typeText");
      case "picture":
        return t("computer.typePicture", { ext: extension });
      case "sound":
        return t("computer.typeAudio", { ext: extension });
      case "program":
        return t("computer.typeProgram");
      case "shortcut":
        return t("computer.typeShortcut");
      case "other":
        return extension ? t("computer.typeOther", { ext: extension }) : t("computer.typeFile");
    }
  }

  function sizeLabel(item: ExplorerItem): string {
    if (item.kind !== "file" || item.size === undefined) return "";
    const value = Math.max(1, Math.ceil(item.size / 1024));
    return t("computer.sizeKb", { value: value.toLocaleString(i18n.language) });
  }

  function itemKindLabel(item: ExplorerItem): string {
    if (item.kind === "file") return t("computer.file");
    if (item.kind === "applet") return t("computer.typeControlPanelItem");
    if (item.kind === "controlPanel") return t("computer.typeControlPanel");
    return t("computer.folder");
  }

  function itemAriaLabel(item: ExplorerItem): string {
    return item.kind === "controlPanel" ? item.name : `${itemKindLabel(item)} ${item.name}`;
  }

  function changeSort(column: ExplorerSortColumn) {
    playButtonSound();
    setSort((current) =>
      current.column === column
        ? { column, ascending: !current.ascending }
        : { column, ascending: true },
    );
  }

  function resolveTypedPlace(input: string) {
    const typed = input.trim();
    const myComputer = t("menu:window.myComputer");
    const controlPanel = t("computer.controlPanel");
    const parts = typed.split(/[\\/]/).map((part) => part.trim().toLowerCase());
    if (
      parts.length === 2 &&
      (parts[0] === controlPanel.toLowerCase() || parts[0] === CONTROL_PANEL.toLowerCase())
    ) {
      const item = controlPanelItems.find(
        (entry) => parts[1] === entry.id || parts[1] === t(entry.nameKey).toLowerCase(),
      );
      if (item) return { kind: "applet" as const, window: item.window };
    }
    const parsed: ExplorerPlace | undefined =
      typed.toLowerCase() === myComputer.toLowerCase()
        ? { kind: "computer" }
        : typed.toLowerCase() === controlPanel.toLowerCase()
          ? { kind: "controlPanel" }
          : parseExplorerPath(typed);
    if (!parsed) return undefined;
    if (parsed.kind === "computer" || parsed.kind === "controlPanel") {
      return { kind: "place" as const, place: parsed };
    }
    if (parsed.drive === "A") {
      const resolved = resolveVisitorPath(workspace, parsed.path);
      if (!resolved) return undefined;
      return resolved.kind === "folder"
        ? { kind: "place" as const, place: resolved.place }
        : { kind: "file" as const, file: resolved.file };
    }
    if (parsed.drive === "C") {
      const found = findCDriveEntry(parsed.path);
      if (!found) return undefined;
      if (found.node.kind === "folder") {
        return {
          kind: "place" as const,
          place: { kind: "drive", drive: "C", path: found.path } as const,
        };
      }
      return {
        kind: "file" as const,
        file: { drive: "C" as const, path: found.path, name: found.node.name },
      };
    }
    const entry = findSourceEntry(srcTree, parsed.path);
    if (!entry) return undefined;
    if (entry.kind === "folder") {
      return {
        kind: "place" as const,
        place: { kind: "drive", drive: "D", path: entry.path } as const,
      };
    }
    return {
      kind: "file" as const,
      file: { drive: "D" as const, path: entry.path, name: entry.name },
    };
  }

  function handleAddressSubmit(input: string): boolean {
    const typed = input.trim();
    const resolved = resolveTypedPlace(typed);
    if (!resolved) {
      setDialog({ kind: "notFound", value: typed });
      return false;
    }
    if (resolved.kind === "place") {
      navigate(resolved.place);
      return false;
    }
    if (resolved.kind === "applet") {
      addWindow(resolved.window);
      return false;
    }
    const parent = parentPlace({
      kind: "drive",
      drive: resolved.file.drive,
      path: resolved.file.path,
    });
    if (parent) navigate(parent);
    openFile(resolved.file);
    return false;
  }

  function handleAddressKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape") return;
    event.currentTarget.value = addressValue;
    event.stopPropagation();
  }

  async function copyDisk() {
    if (!workspace) return;
    setBusy(true);
    try {
      const bytes = await workspace.run(() => workspaceZip(workspace.files()));
      downloadFile("visitor-files.zip", bytes, "application/zip");
      setDialog(undefined);
    } catch (err) {
      setDialog({ kind: "error", error: err });
    } finally {
      setBusy(false);
    }
  }

  function formatDisk() {
    if (!workspace) return;
    setBusy(true);
    void workspace
      .reset()
      .then(() => {
        navigate({ kind: "drive", drive: "A", path: visitorHome });
        setDialog(undefined);
      })
      .catch((err: unknown) => {
        setDialog({ kind: "error", error: err });
      })
      .finally(() => setBusy(false));
  }

  const fileMenuItems: MenuItem[] = [
    {
      label: t("computer.open"),
      disabled: !selectedItem,
      onSelect: () => {
        if (selectedItem) openItem(selectedItem);
      },
    },
    { separator: true },
    ...(onDriveA
      ? [
          {
            label: t("computer.copyDisk"),
            disabled: !workspace || busy,
            onSelect: () => setDialog({ kind: "copy" }),
          },
          {
            label: t("computer.format"),
            disabled: !workspace || busy,
            onSelect: () => setDialog({ kind: "format" }),
          },
          { separator: true as const },
        ]
      : []),
    { label: t("windowControls.close"), onSelect: close },
  ];

  const viewMenuItems: MenuItem[] = [
    {
      label: t("computer.largeIcons"),
      checked: view === "icons",
      onSelect: () => setView("icons"),
    },
    {
      label: t("computer.details"),
      checked: view === "details",
      onSelect: () => setView("details"),
    },
    ...(isMobile
      ? []
      : [
          { separator: true as const },
          {
            label: t("computer.folders"),
            checked: showTree,
            onSelect: () => setShowTree((current) => !current),
          },
        ]),
  ];

  const columns: { column: ExplorerSortColumn; label: string; className?: string }[] = [
    { column: "name", label: t("computer.columnName") },
    { column: "size", label: t("computer.columnSize"), className: styles.detailSize },
    { column: "type", label: t("computer.columnType"), className: styles.detailType },
  ];

  const sortedItems =
    view === "details"
      ? sortExplorerEntries(
          items.map((item) => ({ ...item, typeText: typeLabel(item) })),
          sort.column,
          sort.ascending,
        )
      : [];
  const emptyMessage = loading ? t("computer.loading") : t("computer.empty");

  const parent = parentPlace(place);

  return (
    <section
      className={styles.wrapper}
      aria-label={t("computer.label")}
      data-explorer-drive={place.kind === "drive" ? place.drive : undefined}
      onPointerMove={trackPointer}
      onPointerDown={trackPointer}
    >
      <div className={styles.content} inert={dialog !== undefined}>
        <MenuBar
          aria-label={t("computer.menuLabel")}
          menus={[
            { label: t("computer.fileMenu"), items: fileMenuItems },
            { label: t("computer.viewMenu"), items: viewMenuItems },
          ]}
        />
        <Toolbar>
          <AudioButton
            size="sm"
            aria-label={t("computer.up")}
            disabled={!parent}
            onClick={() => {
              if (parent) navigate(parent);
            }}
          >
            ↑
          </AudioButton>
          <AddressBar
            value={addressValue}
            icon={addressIcon(place)}
            aria-label={t("computer.location")}
            onSubmit={handleAddressSubmit}
            onInputKeyDown={handleAddressKeyDown}
          />
          <AudioButton
            size="sm"
            square
            className={styles.viewButton}
            aria-label={t("computer.largeIcons")}
            title={t("computer.largeIcons")}
            aria-pressed={view === "icons"}
            active={view === "icons"}
            onClick={() => setView("icons")}
          >
            <GridIcon aria-hidden="true" />
          </AudioButton>
          <AudioButton
            size="sm"
            square
            className={styles.viewButton}
            aria-label={t("computer.details")}
            title={t("computer.details")}
            aria-pressed={view === "details"}
            active={view === "details"}
            onClick={() => setView("details")}
          >
            <ListIcon aria-hidden="true" />
          </AudioButton>
        </Toolbar>
        <div className={styles.body}>
          {showTree && !isMobile && (
            <ScrollArea target={treePaneRef} className={styles.treeScroll}>
              <nav ref={treePaneRef} className={styles.treePane} aria-label={t("computer.folders")}>
                <TreeView
                  ref={treeRef}
                  className={styles.tree}
                  tree={treeNodes}
                  expanded={expanded}
                  selected={currentId}
                  onNodeSelect={(_event, id) => {
                    const parsed = parseExplorerPath(id);
                    if (!parsed) return;
                    navigate(parsed);
                    playButtonSound();
                  }}
                  onNodeToggle={(_event, ids) => setExpanded(ids)}
                />
              </nav>
            </ScrollArea>
          )}
          <ScrollView scrollbars="drawn" className={styles.scroll}>
            {view === "icons" ? (
              <div className={styles.grid}>
                {items.map((item) => (
                  <button
                    type="button"
                    className={styles.file}
                    key={item.key}
                    data-selected={item.key === selectedKey || undefined}
                    onDoubleClick={() => handleItemDoubleClick(item)}
                    onClick={(event) => handleItemClick(item, event.detail)}
                    aria-label={itemAriaLabel(item)}
                  >
                    <img src={item.icon} alt="" />
                    <span>{item.name}</span>
                  </button>
                ))}
                {!items.length && <p className={styles.empty}>{emptyMessage}</p>}
              </div>
            ) : (
              <div className={styles.details}>
                <div role="row" className={styles.detailHeader}>
                  {columns.map(({ column, label, className }) => {
                    const active = sort.column === column;
                    return (
                      <button
                        key={column}
                        type="button"
                        role="columnheader"
                        className={`${styles.detailHeaderCell}${className ? ` ${className}` : ""}`}
                        aria-sort={
                          active ? (sort.ascending ? "ascending" : "descending") : undefined
                        }
                        onClick={() => changeSort(column)}
                      >
                        <span>{label}</span>
                        {active && <span aria-hidden="true">{sort.ascending ? "▲" : "▼"}</span>}
                      </button>
                    );
                  })}
                </div>
                {sortedItems.map((item) => (
                  <button
                    type="button"
                    className={styles.detailItem}
                    key={item.key}
                    data-selected={item.key === selectedKey || undefined}
                    onDoubleClick={() => handleItemDoubleClick(item)}
                    onClick={(event) => handleItemClick(item, event.detail)}
                    aria-label={itemAriaLabel(item)}
                  >
                    <span className={styles.detailName}>
                      <img src={item.icon} alt="" />
                      <span>{item.name}</span>
                    </span>
                    <span className={styles.detailSize}>{sizeLabel(item)}</span>
                    <span className={styles.detailType}>{item.typeText}</span>
                  </button>
                ))}
                {!items.length && <p className={styles.empty}>{emptyMessage}</p>}
              </div>
            )}
          </ScrollView>
        </div>
        <StatusBar multiline>
          <StatusBar.Cell grow>
            {items.length} {items.length === 1 ? t("computer.object") : t("computer.objects")}
          </StatusBar.Cell>
          {placeDrive?.drive === "D" && (
            <StatusBar.Cell>{t("computer.readOnlyStatus")}</StatusBar.Cell>
          )}
          {placeDrive?.drive === "A" && (
            <StatusBar.Cell grow role="status">
              {workspace
                ? workspaceMessageText(workspace.notice, t as unknown as WorkspaceTranslator)
                : t("computer.loading")}
            </StatusBar.Cell>
          )}
          {placeDrive?.drive === "D" && (
            <StatusBar.Cell grow={showReadDisc} role="status" aria-live="polite">
              {showReadDisc ? (
                <>
                  <DiscLoader size={16} /> {t("computer.readingDriveD")}
                </>
              ) : (
                ""
              )}
            </StatusBar.Cell>
          )}
        </StatusBar>
      </div>
      {showReadDisc &&
        !isCoarsePointer() &&
        pointer &&
        !isMinimized &&
        createPortal(
          <span
            className={styles.pointerDisc}
            style={{ left: pointer.x + 12, top: pointer.y + 16 }}
            aria-hidden="true"
          >
            <DiscLoader size={32} />
          </span>,
          document.body,
        )}
      {dialog?.kind === "copy" && (
        <MessageBox
          placement="window"
          title={t("computer.copyDiskTitle")}
          icon={<img src="/icon/diskettes_copy.ico" alt="" />}
          onCancel={() => setDialog(undefined)}
          buttons={[
            {
              label: t("computer.copyButton"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                void copyDisk();
              },
            },
            {
              label: t("computer.cancel"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog(undefined);
              },
            },
          ]}
        >
          <dl className={styles.copyList}>
            <dt>{t("computer.copyFrom")}</dt>
            <dd>{driveDisplay.A.name}</dd>
            <dt>{t("computer.copyTo")}</dt>
            <dd>{t("computer.copyDestination")}</dd>
          </dl>
          <p>{t("computer.copyDescription")}</p>
        </MessageBox>
      )}
      {dialog?.kind === "format" && (
        <MessageBox
          placement="window"
          title={t("computer.formatTitle")}
          icon={<img src="/icon/dialog_warning.ico" alt="" />}
          onCancel={() => setDialog(undefined)}
          buttons={[
            {
              label: t("computer.formatButton"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                formatDisk();
              },
            },
            {
              label: t("computer.copyDisk"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog({ kind: "copy" });
              },
            },
            {
              label: t("computer.cancel"),
              default: true,
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog(undefined);
              },
            },
          ]}
        >
          <p>{t("computer.formatDescription1")}</p>
          <p>{t("computer.formatDescription2")}</p>
        </MessageBox>
      )}
      {dialog?.kind === "notFound" && (
        <MessageBox
          placement="window"
          title={t("computer.addressErrorTitle")}
          icon={<img src="/icon/dialog_error.ico" alt="" />}
          onCancel={() => setDialog(undefined)}
          buttons={[
            {
              label: t("computer.ok"),
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog(undefined);
              },
            },
          ]}
        >
          <p>{t("computer.addressNotFound", { path: dialog.value })}</p>
          <p>{t("computer.checkSpelling")}</p>
        </MessageBox>
      )}
      {dialog?.kind === "cannotOpen" && (
        <MessageBox
          placement="window"
          title={dialog.name}
          icon={<img src="/icon/dialog_error.ico" alt="" />}
          onCancel={() => setDialog(undefined)}
          buttons={[
            {
              label: t("computer.ok"),
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog(undefined);
              },
            },
          ]}
        >
          <p>{t("computer.cannotOpen", { name: dialog.name })}</p>
          <p>{t("computer.noProgram")}</p>
        </MessageBox>
      )}
      {dialog?.kind === "error" && (
        <MessageBox
          placement="window"
          title={t("computer.errorTitle")}
          icon={<img src="/icon/dialog_error.ico" alt="" />}
          onCancel={() => setDialog(undefined)}
          buttons={[
            {
              label: t("computer.ok"),
              onClick: () => {
                playMessageBoxButtonSound();
                setDialog(undefined);
              },
            },
          ]}
        >
          <p>{workspaceErrorMessage(dialog.error, t as unknown as WorkspaceTranslator)}</p>
        </MessageBox>
      )}
    </section>
  );
}
