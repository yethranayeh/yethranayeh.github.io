import type { PublicFolder, PublicEntry } from "virtual:public-files";

import { useState } from "react";
import { useAtom } from "jotai";
import { Button, ScrollView } from "react95";
import { tree } from "virtual:public-files";

import { addWindowAtom } from "@/stores/window.atom";
import { Flex } from "@/components/Styled";
import { browserBookmarks, pageKey, pageUrl } from "@/features/ExperiencesWindow/pages";
import { experiencesWindow, winampWindow } from "@/config/desktop";
import { ImageViewerContent, VideoPlayerContent } from "@/config/windowContent";
import { MediaItem } from "./MediaItem";
import { WindowURL } from "@/components/windows/WindowURL";
import windowStyles from "@/components/windows/Window.module.scss";

import styles from "./MediaWindow.module.scss";

// Every shortcut activation gets a new key, so the browser can tell a repeat
// click apart from a prop left over from the previous one.
let shortcutRequest = 0;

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
  const [, addWindow] = useAtom(addWindowAtom);
  const [currentPath, setCurrentPath] = useState("/");
  const currentFolder = findFolder(tree, currentPath);
  const isFavoritesFolder = currentFolder.path === favoritesPath;

  const navigateUp = () => {
    const parts = currentPath.split("/").filter(Boolean);
    parts.pop();
    setCurrentPath(parts.length ? "/" + parts.join("/") : "/");
  };

  return (
    <Flex direction="column" className={styles.wrapper}>
      <Flex as="header" align="center" gap={4} className={styles.toolbar}>
        <Button size="sm" disabled={currentPath === "/"} onClick={navigateUp}>
          ↑
        </Button>
        <WindowURL className={styles.urlBar} />
      </Flex>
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
                      ...experiencesWindow,
                      contentProps: {
                        initialUrl: pageUrl(bookmark.page),
                        requestKey: (shortcutRequest += 1),
                      },
                    });
                  }}
                />
              ))
            : currentFolder.children.filter(isVisible).map((entry) => (
                <MediaItem
                  key={entry.path}
                  name={entry.path === favoritesPath ? "favorites" : entry.name}
                  iconSrc={getIconSrc(entry)}
                  onOpen={() => {
                    if (entry.kind === "folder") {
                      setCurrentPath(entry.path);
                      return;
                    }

                    if (entry.mediaType === "audio") {
                      addWindow({
                        ...winampWindow,
                        contentProps: {
                          openTrack: {
                            requestId: crypto.randomUUID(),
                            url: entry.path,
                            title: entry.name,
                          },
                        },
                      });
                      return;
                    }

                    const isSpiderGif = entry.name === "spider.gif";

                    addWindow({
                      id: `media:${entry.path}`,
                      titleI18nKey:
                        entry.mediaType === "image"
                          ? "menu:window.imageViewer"
                          : "menu:window.videoPlayer",
                      helpTextI18nKey:
                        entry.mediaType === "image"
                          ? "content:windowHelp.imageViewer"
                          : "content:windowHelp.videoPlayer",
                      minimized: false,
                      iconSrc: "/icon/media-player.svg",
                      content:
                        entry.mediaType === "image" ? ImageViewerContent : VideoPlayerContent,
                      contentProps: {
                        src: entry.path,
                        ...(isSpiderGif && { lunge: true, fullscreen: true }),
                      },
                      ...(isSpiderGif && {
                        WindowProps: {
                          slotProps: {
                            window: {
                              className: `${windowStyles.window} ${windowStyles.fullscreen}`,
                            },
                            draggable: {
                              disabled: true,
                              defaultPosition: { x: 0, y: 0 },
                            },
                          },
                        },
                      }),
                    });
                  }}
                />
              ))}
        </div>
      </ScrollView>
    </Flex>
  );
}
