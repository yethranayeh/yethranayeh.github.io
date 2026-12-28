import type { RefObject } from "react";

import { useEffect } from "react";

import { projects } from "@/config/projects";

import { pageContent } from "./pages";
import { IQTesterPage } from "./IQTesterPage";
import { ProjectPage } from "./ProjectPage";
import { StartPage } from "./StartPage";
import { WebSurferTestPage } from "./WebSurferTestPage";
import type { Navigator } from "./useNavigator";
import type { Page } from "./pages";

import styles from "./Navigator.module.scss";

interface ExperienceFrameProps {
  nav: Navigator;
  iframeRef?: RefObject<HTMLIFrameElement | null>;
  /** Overrides what a click on the start page does. */
  onOpen?: (page: Page) => void;
  onAddFavorite: () => void;
}

export function ExperienceFrame({ nav, iframeRef, onOpen, onAddFavorite }: ExperienceFrameProps) {
  const content = pageContent(nav.page);
  const { loadId, markLoaded } = nav;

  useEffect(() => {
    if (
      content.type === "iq-tester" ||
      content.type === "web-surfer-test" ||
      content.type === "project"
    ) {
      markLoaded(loadId);
    }
  }, [content.type, loadId, markLoaded]);

  if (content.type === "home") {
    return (
      <StartPage
        onNavigate={(page) => {
          if (onOpen) {
            onOpen(page);
            return;
          }
          nav.navigate(page);
        }}
        onAddFavorite={onAddFavorite}
      />
    );
  }

  if (content.type === "iq-tester") {
    return <IQTesterPage key={loadId} />;
  }

  if (content.type === "web-surfer-test") {
    return <WebSurferTestPage key={loadId} />;
  }

  if (content.type === "project") {
    const project = projects.find((item) => item.id === content.id);
    return project ? (
      <ProjectPage key={loadId} project={project} onNavigate={nav.navigate} />
    ) : null;
  }

  return (
    <iframe
      key={nav.loadId}
      ref={iframeRef}
      className={styles.frame}
      src={content.src}
      title={content.title}
      sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-modals allow-pointer-lock"
      onLoad={() => {
        nav.markLoaded(nav.loadId);
      }}
    />
  );
}
