import type { PublicFolder, PublicEntry } from "virtual:public-files";

import { useState } from "react";
import { useAtom } from "jotai";
import { Button, ScrollView } from "react95";
import { tree } from "virtual:public-files";

import { addWindowAtom } from "@/stores/window.atom";
import { Flex } from "@/components/Styled";
import { experiences, experienceHref } from "@/features/ExperiencesWindow/experiences";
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

function getIconSrc(entry: PublicEntry) {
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
  // public/experiences holds the raw HTML; the browser owns them, so this
  // folder shows one shortcut per entry instead of the files on disk.
  const isExperiencesFolder = currentFolder.path === "/experiences";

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
          {isExperiencesFolder
            ? experiences.map((item) => (
                <MediaItem
                  key={item.slug}
                  name={`${item.title}.url`}
                  iconSrc="/icon/internet_document.ico"
                  onOpen={() => {
                    addWindow({
                      ...experiencesWindow,
                      contentProps: {
                        initialUrl: experienceHref(item.slug),
                        requestKey: (shortcutRequest += 1),
                      },
                    });
                  }}
                />
              ))
            : currentFolder.children.filter(isVisible).map((entry) => (
                <MediaItem
                  key={entry.path}
                  name={entry.name}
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
