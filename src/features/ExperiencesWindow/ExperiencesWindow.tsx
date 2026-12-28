import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLaunchRequest, useWindowContext } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { useWindowTitle } from "@/hooks/useWindowTitle";

import { AddFavoriteDialog } from "./AddFavoriteDialog";
import { ExperienceFrame } from "./ExperienceFrame";
import { ExplorerWebMcpTools } from "./ExplorerWebMcpTools";
import { LinksBar } from "./LinksBar";
import { NavigatorChrome } from "./NavigatorChrome";
import { homePage, pageTitle, resolveUrl, type Page } from "./pages";
import { Sidebar } from "./Sidebar";
import { useNavigator } from "./useNavigator";

import styles from "./Navigator.module.scss";

/**
 * The browser window's content. The frame, title bar, taskbar entry and
 * close/minimize controls come from the window manager (`WindowsOutlet`).
 */
export function ExperiencesWindow({ initialUrl }: Partial<WindowContentProps["experiences"]>) {
  const { t } = useTranslation("content");
  const requested = initialUrl ? resolveUrl(initialUrl) : null;
  const nav = useNavigator(requested ?? homePage);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pageToAdd, setPageToAdd] = useState<Page>();
  const { close, launch } = useWindowContext();

  // The navigator already starts on the page this window was opened with. Every later shortcut
  // navigates, including a repeat of the same one.
  const [firstLaunch] = useState(launch);
  useLaunchRequest((current) => {
    if (requested && current !== firstLaunch) nav.navigate(requested);
  });

  const title = nav.page.kind === "home" ? t("explorer.home.title") : pageTitle(nav.page);
  useWindowTitle(`${title} - ${t("explorer.brand")}`);

  const askToAddFavorite = () => setPageToAdd(nav.page);

  return (
    <div className={styles.browser}>
      <NavigatorChrome
        nav={nav}
        iframeRef={iframeRef}
        onClose={close}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((value) => !value)}
        onAddFavorite={askToAddFavorite}
        inert={pageToAdd !== undefined}
        beforeViewport={<LinksBar nav={nav} />}
      >
        {import.meta.env.DEV && <ExplorerWebMcpTools nav={nav} title={title} />}
        {sidebarOpen && <Sidebar nav={nav} />}
        <div className={styles.framePane}>
          <ExperienceFrame nav={nav} iframeRef={iframeRef} onAddFavorite={askToAddFavorite} />
        </div>
      </NavigatorChrome>
      {pageToAdd && <AddFavoriteDialog page={pageToAdd} onClose={() => setPageToAdd(undefined)} />}
    </div>
  );
}
