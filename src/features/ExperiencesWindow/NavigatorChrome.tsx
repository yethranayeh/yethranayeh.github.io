import type {
  ChangeEvent,
  ComponentType,
  KeyboardEvent,
  ReactNode,
  RefObject,
  SVGProps,
} from "react";

import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AddressBar } from "@/components/windows/AddressBar";
import { MenuBar, type Menu, type MenuItem } from "@/components/windows/MenuBar";
import { StatusBar } from "@/components/windows/StatusBar";
import { Toolbar, ToolbarButton, ToolbarDivider } from "@/components/windows/Toolbar";
import { bookmarksAtom, removeBookmarkAtom } from "@/stores/bookmarks.atom";
import {
  clickSoundCaptureRoot,
  playTypingEdit,
  playTypingSound,
  prepareTypingSound,
} from "@/utils/interactionSounds";

import ArrowLeft from "pixelarticons/svg/arrow-left.svg?react";
import ArrowRight from "pixelarticons/svg/arrow-right.svg?react";
import Folder from "pixelarticons/svg/folder.svg?react";
import Home from "pixelarticons/svg/home.svg?react";
import Print from "pixelarticons/svg/print.svg?react";
import Reload from "pixelarticons/svg/reload.svg?react";

import { experiences } from "./experiences";
import { explorerClickSoundHandlers } from "./explorerClickSounds";
import { favoritesRoot, isBookmarkable, type FavoriteEntry } from "./favorites";
import { pageKey, pageSource, pageTitle } from "./pages";

import type { Navigator } from "./useNavigator";

import styles from "./Navigator.module.scss";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

const asIcon = (icon: unknown) => icon as IconComponent;

function OpenLock({ label }: { label: string }) {
  return (
    <svg
      className={styles.smallIcon}
      viewBox="0 0 12 12"
      role="img"
      aria-label={label}
      style={{ shapeRendering: "crispEdges" }}
    >
      <path d="M3 6V3h2V2h3v1h1v3h-1V3H5v3z" fill="#848584" />
      <rect x="2" y="6" width="8" height="5" fill="#fefe03" stroke="#0a0a0a" strokeWidth="1" />
      <rect x="5" y="8" width="2" height="2" fill="#0a0a0a" />
    </svg>
  );
}

function favoriteMenuItems(
  entries: readonly FavoriteEntry[],
  navigate: Navigator["navigate"],
): MenuItem[] {
  return entries.map((entry): MenuItem =>
    entry.kind === "page"
      ? { label: entry.label, onSelect: () => navigate(entry.page) }
      : { label: entry.name, items: favoriteMenuItems(entry.children, navigate) },
  );
}

function Throbber({ loading }: { loading: boolean }) {
  return (
    <span className={styles.throbber} data-loading={loading ? "" : undefined} aria-hidden="true">
      <svg className={styles.globe} viewBox="0 0 24 24" style={{ shapeRendering: "crispEdges" }}>
        <circle cx="12" cy="12" r="11" fill="#2f8cff" />
        <path d="M2 7h6v3H5v2H2z" fill="#2fbf4a" />
        <path d="M13 3h5v2h2v3h-4V6h-3z" fill="#2fbf4a" />
        <path d="M7 14h4v3H9v4H6v-4h1z" fill="#2fbf4a" />
        <path d="M14 15h4v2h2v4h-6z" fill="#2fbf4a" />
        <circle cx="12" cy="12" r="11" fill="none" stroke="#0b2f66" strokeWidth="1" />
        <path d="M8 4h4v1H8z" fill="#bfe0ff" />
      </svg>
      <span className={styles.throbberSweep} />
    </span>
  );
}

interface NavigatorChromeProps {
  nav: Navigator;
  children: ReactNode;
  beforeViewport?: ReactNode;
  iframeRef?: RefObject<HTMLIFrameElement | null>;
  onClose?: () => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onAddFavorite: () => void;
  /** Set while a message box waits for an answer. */
  inert?: boolean;
}

export function NavigatorChrome({
  nav,
  children,
  beforeViewport,
  iframeRef,
  onClose,
  sidebarOpen,
  onToggleSidebar,
  onAddFavorite,
  inert,
}: NavigatorChromeProps) {
  const { t } = useTranslation("content");
  const bookmarks = useAtomValue(bookmarksAtom);
  const removeBookmark = useSetAtom(removeBookmarkAtom);
  const bookmarked = bookmarks.some((page) => pageKey(page) === pageKey(nav.page));
  const [hovered, setHovered] = useState<string | null>(null);
  // A key press heard on keydown sets this so the input event that follows stays quiet.
  const addressKeySoundPlayed = useRef(false);

  const onAddressKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    addressKeySoundPlayed.current = false;
    const { key } = event;
    const shortcut =
      event.metaKey ||
      ((event.ctrlKey || event.altKey) && !event.getModifierState("AltGraph"));
    const editingKey =
      (key.length === 1 || key === "Backspace" || key === "Delete") &&
      !shortcut &&
      !event.nativeEvent.isComposing;
    if (!editingKey) return;
    playTypingSound(key === " ");
    addressKeySoundPlayed.current = true;
  };

  const onAddressChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (addressKeySoundPlayed.current) {
      addressKeySoundPlayed.current = false;
      return;
    }
    playTypingEdit(event.nativeEvent);
  };

  const onAddressClick = () => {
    addressKeySoundPlayed.current = false;
    void prepareTypingSound();
  };

  useEffect(() => {
    setHovered(null);
  }, [nav.url]);

  const onHome = () => {
    setHovered(null);
    nav.home();
  };

  const currentPage = nav.page;
  const source = pageSource(currentPage);
  const currentCredit =
    currentPage.kind === "experience"
      ? (experiences.find((item) => item.slug === currentPage.slug)?.credit ?? null)
      : null;

  const menus: Menu[] = [
    {
      label: t("explorer.menu.file"),
      items: [
        {
          label: t("explorer.menuItem.openSource"),
          onSelect: () => {
            if (source) {
              window.open(source, "_blank", "noopener,noreferrer");
            }
          },
          disabled: !source,
        },
        { separator: true },
        { label: t("explorer.menuItem.close"), onSelect: onClose, disabled: !onClose },
      ],
    },
    {
      label: t("explorer.menu.view"),
      items: [
        {
          label: t("explorer.menuItem.sidebar"),
          checked: Boolean(sidebarOpen),
          onSelect: onToggleSidebar,
          disabled: !onToggleSidebar,
        },
        { separator: true },
        { label: t("explorer.menuItem.reload"), hint: "Ctrl+R", onSelect: nav.reload },
      ],
    },
    {
      label: t("explorer.menu.go"),
      items: [
        {
          label: t("explorer.menuItem.back"),
          hint: "Alt+←",
          onSelect: nav.back,
          disabled: !nav.canBack,
        },
        {
          label: t("explorer.menuItem.forward"),
          hint: "Alt+→",
          onSelect: nav.forward,
          disabled: !nav.canForward,
        },
        { separator: true },
        { label: t("explorer.menuItem.home"), onSelect: onHome },
      ],
    },
    {
      label: t("explorer.menu.favorites"),
      items: [
        bookmarked
          ? {
              label: t("explorer.menuItem.removeBookmark"),
              onSelect: () => removeBookmark(nav.page),
            }
          : {
              label: t("explorer.menuItem.addBookmark"),
              disabled: !isBookmarkable(nav.page),
              onSelect: onAddFavorite,
            },
        { separator: true },
        ...favoriteMenuItems(favoritesRoot.children, nav.navigate),
        ...bookmarks.map((page) => ({
          label: page.kind === "home" ? t("explorer.homePage") : pageTitle(page),
          onSelect: () => nav.navigate(page),
        })),
      ],
    },
  ];

  return (
    <div
      className={styles.chrome}
      inert={inert}
      {...clickSoundCaptureRoot}
      {...explorerClickSoundHandlers}
    >
      <MenuBar menus={menus} aria-label={t("explorer.menuLabel")} />

      <Toolbar>
        <ToolbarButton
          icon={asIcon(ArrowLeft)}
          label={t("explorer.tool.back")}
          disabled={!nav.canBack}
          onClick={nav.back}
        />
        <ToolbarButton
          icon={asIcon(ArrowRight)}
          label={t("explorer.tool.forward")}
          disabled={!nav.canForward}
          onClick={nav.forward}
        />
        <ToolbarButton icon={asIcon(Home)} label={t("explorer.tool.home")} onClick={onHome} />
        <ToolbarButton
          icon={asIcon(Reload)}
          label={t("explorer.tool.reload")}
          onClick={nav.reload}
        />
        <ToolbarDivider />
        <ToolbarButton
          icon={asIcon(Folder)}
          label={t("explorer.tool.open")}
          disabled={!source}
          onClick={() => {
            if (source) {
              window.open(source, "_blank", "noopener,noreferrer");
            }
          }}
        />
        <ToolbarButton
          icon={asIcon(Print)}
          label={t("explorer.tool.print")}
          // The blog is on another origin, so the browser does not let us print its frame.
          disabled={
            !iframeRef ||
            nav.page.kind === "home" ||
            nav.page.kind === "blog" ||
            nav.page.kind === "project"
          }
          onClick={() => iframeRef?.current?.contentWindow?.print()}
        />
      </Toolbar>

      <AddressBar
        value={nav.url}
        label={`${t("explorer.location")}:`}
        aria-label={t("explorer.location")}
        onSubmit={nav.goToUrl}
        onInputKeyDown={onAddressKeyDown}
        onInputChange={onAddressChange}
        onInputClick={onAddressClick}
        trailing={<Throbber loading={nav.status === "loading"} />}
      />

      {beforeViewport}

      <div
        className={styles.viewport}
        onMouseOver={(event) => {
          const anchor = (event.target as HTMLElement).closest("a[data-href]");
          if (anchor) setHovered(anchor.getAttribute("data-href"));
        }}
        onMouseOut={(event) => {
          if ((event.target as HTMLElement).closest("a[data-href]")) setHovered(null);
        }}
      >
        {children}
      </div>

      <StatusBar>
        <StatusBar.Cell grow role="status">
          {hovered ?? t(nav.message.key, nav.message.params)}
        </StatusBar.Cell>
        <StatusBar.Cell maxWidth={220}>
          {currentCredit ? t("explorer.credit", { name: currentCredit }) : " "}
        </StatusBar.Cell>
        <StatusBar.Cell width={36}>
          <OpenLock label={t("explorer.status.insecure")} />
        </StatusBar.Cell>
      </StatusBar>
    </div>
  );
}

export { Throbber };
