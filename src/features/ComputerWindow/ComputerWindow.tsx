import type { SrcFolder, SrcEntry } from "virtual:source-files";
import { useState } from "react";
import { useSetAtom } from "jotai";
import { Button, MessageBox, ScrollView } from "react95-tailwind";
import { useTranslation } from "react-i18next";
import { srcTree } from "virtual:source-files";
import { AddressBar } from "@/components/windows/AddressBar";
import { StatusBar } from "@/components/windows/StatusBar";
import { Toolbar } from "@/components/windows/Toolbar";
import { useLaunchRequest } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { openInNotepad } from "@/config/windows";
import { addWindowAtom } from "@/stores/window.atom";
import { playMessageBoxButtonSound } from "@/utils/interactionSounds";
import { useWorkspace } from "../VisitorWorkspace/browser-workspace";
import { textContent, visitorHome } from "../VisitorWorkspace/workspace";
import { downloadFile, workspaceZip } from "../VisitorWorkspace/export";
import styles from "./ComputerWindow.module.scss";

function findFolder(root: SrcFolder, path: string): SrcFolder {
  let folder = root;
  for (const part of path.split("/").filter(Boolean)) {
    const next = folder.children.find(
      (entry): entry is SrcFolder => entry.kind === "folder" && entry.name === part,
    );
    if (!next) return root;
    folder = next;
  }
  return folder;
}

type FileItem = { path: string; name: string; folder: boolean; source?: SrcEntry };

export function ComputerWindow({ initialPath }: Partial<WindowContentProps["computer"]>) {
  const { t } = useTranslation("content");
  const addWindow = useSetAtom(addWindowAtom);
  const workspace = useWorkspace();
  const [drive, setDrive] = useState<"visitor" | "source">("visitor");
  const [currentPath, setCurrentPath] = useState(visitorHome);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useLaunchRequest(() => {
    if (!initialPath) return;
    setDrive("visitor");
    setCurrentPath(initialPath);
    setError("");
  });

  const path =
    drive === "visitor" &&
    (!workspace?.exists(currentPath) || workspace.stat(currentPath).type !== "dir")
      ? visitorHome
      : currentPath;
  const items: FileItem[] =
    drive === "source"
      ? findFolder(srcTree, path).children.map((entry) => ({
          path: entry.path,
          name: entry.name,
          folder: entry.kind === "folder",
          source: entry,
        }))
      : (workspace?.readDir(path).map((entry) => ({
          path: `${path}/${entry.name}`,
          name: entry.name,
          folder: entry.type === "dir",
        })) ?? []);

  function open(item: FileItem) {
    setError("");
    if (item.folder) {
      setCurrentPath(item.path);
      return;
    }
    try {
      if (item.source?.kind === "file") {
        if (!item.source.hasText) throw new Error(t("computer.previewUnavailable"));
        addWindow(openInNotepad(item.path, { readOnly: true }));
        return;
      }
      const bytes = workspace?.read(item.path);
      if (!bytes) throw new Error(t("computer.previewUnavailable"));
      // Throws for a file that is not text, so the reason shows here instead of an empty Notepad.
      textContent(bytes);
      addWindow(openInNotepad(item.path));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open file.");
    }
  }

  async function exportFiles() {
    if (!workspace) return;
    setBusy(true);
    setError("");
    try {
      const bytes = await workspace.run(() => workspaceZip(workspace.files()));
      downloadFile("visitor-files.zip", bytes, "application/zip");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.wrapper} aria-label={t("computer.label")}>
      <div className={styles.content} inert={resetOpen}>
        <Toolbar as="nav" aria-label={t("computer.drives")}>
          <Button
            size="sm"
            active={drive === "visitor"}
            onClick={() => {
              setDrive("visitor");
              setCurrentPath(visitorHome);
              setError("");
            }}
          >
            {t("computer.visitor")}
          </Button>
          <Button
            size="sm"
            active={drive === "source"}
            onClick={() => {
              setDrive("source");
              setCurrentPath("/");
              setError("");
            }}
          >
            {t("computer.source")}
          </Button>
        </Toolbar>
        <Toolbar>
          <Button
            size="sm"
            aria-label={t("computer.up")}
            disabled={path === (drive === "visitor" ? visitorHome : "/")}
            onClick={() => setCurrentPath(path.slice(0, path.lastIndexOf("/")) || "/")}
          >
            ↑
          </Button>
          <AddressBar
            value={drive === "source" ? `Portfolio source${path}` : path}
            icon="/icon/folder_open.ico"
            aria-label={t("computer.location")}
          />
        </Toolbar>
        {drive === "visitor" && (
          <Toolbar>
            <Button size="sm" disabled={!workspace || busy} onClick={() => void exportFiles()}>
              {t("computer.export")}
            </Button>
            <Button size="sm" disabled={!workspace || busy} onClick={() => setResetOpen(true)}>
              {t("computer.reset")}
            </Button>
          </Toolbar>
        )}
        <ScrollView className={styles.scroll}>
          <div className={styles.grid}>
            {items.map((item) => (
              <button
                type="button"
                className={styles.file}
                key={item.path}
                onDoubleClick={() => open(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    open(item);
                  }
                }}
                onClick={(event) => {
                  if (event.detail === 0 || matchMedia("(pointer: coarse)").matches) open(item);
                }}
                aria-label={`${item.folder ? t("computer.folder") : t("computer.file")} ${item.name}`}
              >
                <img src={item.folder ? "/icon/folder.ico" : "/icon/book.ico"} alt="" />
                <span>{item.name}</span>
              </button>
            ))}
            {!items.length && (
              <p className={styles.empty}>
                {workspace ? t("computer.empty") : t("computer.loading")}
              </p>
            )}
          </div>
        </ScrollView>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <StatusBar multiline>
          {drive === "source" ? (
            <StatusBar.Cell grow>{t("computer.readOnly")}</StatusBar.Cell>
          ) : (
            <>
              <StatusBar.Cell grow>{t("computer.hint")}</StatusBar.Cell>
              <StatusBar.Cell grow role="status">
                {workspace?.notice ?? t("computer.loading")}
              </StatusBar.Cell>
            </>
          )}
        </StatusBar>
      </div>
      {resetOpen && (
        <MessageBox
          placement="window"
          title={t("computer.reset")}
          icon={<img src="/icon/dialog_warning.ico" alt="" />}
          onCancel={() => setResetOpen(false)}
          buttons={[
            {
              label: t("computer.confirmReset"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                setBusy(true);
                void workspace
                  ?.reset()
                  .then(() => {
                    setCurrentPath(visitorHome);
                    setResetOpen(false);
                  })
                  .catch((err: Error) => {
                    setError(err.message);
                    setResetOpen(false);
                  })
                  .finally(() => setBusy(false));
              },
            },
            {
              label: t("computer.cancel"),
              disabled: busy,
              onClick: () => {
                playMessageBoxButtonSound();
                setResetOpen(false);
              },
            },
          ]}
        >
          {t("computer.resetDescription")}
        </MessageBox>
      )}
    </section>
  );
}
