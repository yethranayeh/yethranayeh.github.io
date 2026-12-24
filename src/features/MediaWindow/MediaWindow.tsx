import type { PublicFolder, PublicEntry } from "virtual:public-files";

import { useState } from "react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { Button, ScrollView } from "react95-tailwind";
import { tree } from "virtual:public-files";

import { addWindowAtom } from "@/stores/window.atom";
import { Flex } from "@/components/Styled";
import { browserBookmarks, pageKey, pageUrl } from "@/features/ExperiencesWindow/pages";
import { mediaViewerWindow } from "@/config/windows";
import { MediaItem } from "./MediaItem";
import { AddressBar } from "@/components/windows/AddressBar";
import { Toolbar } from "@/components/windows/Toolbar";
import { useUserPath } from "@/hooks/useUserPath";

import styles from "./MediaWindow.module.scss";

function findFolder(root: PublicFolder, targetPath: string): PublicFolder {
  if (!targetPath || targetPath === "/") {
    return root;
  }

  const parts = targetPath.split("/").filter(Boolean);
  let current = root;
  for (const part of parts) {
    const next = current.children.find(
      (c): c is PublicFolder => c.kind === "folder" && c.name === part,
    );

    if (!next) {
      return root;
    }
    current = next;
  }

  return current;
}

// public/experiences holds the raw HTML that the browser shows. Its folder appears
// as Favorites and lists the browser's bookmarks instead of the files on disk.
const favoritesPath = "/experiences";
const favoritesName = "favorites";

function getIconSrc(entry: PublicEntry) {
  if (entry.path === favoritesPath) {
    return "/icon/folder_favorites.ico";
  }

  if (entry.kind === "folder") {
    return "/icon/folder.ico";
  }

  if (entry.mediaType === "image") {
    return entry.path;
  }

  if (entry.mediaType === "audio") {
    return "/icon/volume.ico";
  }
  return "/icon/video-file.svg";
}

function isVisible(entry: PublicEntry) {
  return entry.kind === "folder" || entry.mediaType !== "other";
}

export function MediaWindow() {
  const { t } = useTranslation("content");
  const [, addWindow] = useAtom(addWindowAtom);
  const [currentPath, setCurrentPath] = useState("/");
  const currentFolder = findFolder(tree, currentPath);
  const isFavoritesFolder = currentFolder.path === favoritesPath;
  const address = useUserPath(
    isFavoritesFolder ? [favoritesName] : currentFolder.path.split("/").filter(Boolean),
  );

  const navigateUp = () => {
    const parts = currentPath.split("/").filter(Boolean);
    parts.pop();
    setCurrentPath(parts.length ? "/" + parts.join("/") : "/");
  };

  return (
    <Flex direction="column" align="stretch" className={styles.wrapper}>
      <Toolbar>
        <Button
          size="sm"
          aria-label={t("computer.up")}
          disabled={currentPath === "/"}
          onClick={navigateUp}
        >
          ↑
        </Button>
        <AddressBar
          value={address}
          icon="/icon/folder_open.ico"
          aria-label={t("computer.location")}
        />
      </Toolbar>
      <ScrollView className={styles.scroll}>
        <div className={styles.grid}>
          {isFavoritesFolder
            ? browserBookmarks.map((bookmark) => (
                <MediaItem
                  key={pageKey(bookmark.page)}
                  name={`${bookmark.label}.url`}
                  iconSrc="/icon/internet_document.ico"
                  onOpen={() => {
                    addWindow({
                      window: "experiences",
                      props: {
                        initialUrl: pageUrl(bookmark.page),
                      },
                    });
                  }}
                />
              ))
            : currentFolder.children.filter(isVisible).map((entry) => (
                <MediaItem
                  key={entry.path}
                  name={entry.path === favoritesPath ? favoritesName : entry.name}
                  iconSrc={getIconSrc(entry)}
                  onOpen={() => {
                    if (entry.kind === "folder") {
                      setCurrentPath(entry.path);
                      return;
                    }

                    if (entry.mediaType === "audio") {
                      addWindow({
                        window: "winamp",
                        props: {
                          openTrack: {
                            url: entry.path,
                            title: entry.name,
                          },
                        },
                      });
                      return;
                    }

                    const isSpiderGif = entry.name === "spider.gif";

                    addWindow({
                      window: mediaViewerWindow(entry, { fullscreen: isSpiderGif }),
                      props: {
                        src: entry.path,
                        ...(isSpiderGif && { lunge: true, fullscreen: true }),
                      },
                    });
                  }}
                />
              ))}
        </div>
      </ScrollView>
    </Flex>
  );
}
