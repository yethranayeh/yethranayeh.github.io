import type { CSSProperties, MouseEvent } from "react";
import { useRef } from "react";

import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import Flex from "@/components/Styled/Flex";
import { ScrollArea } from "@/components/windows/ScrollArea";
import type { Project } from "@/config/projects";
import { projects } from "@/config/projects";
import { addWindowAtom } from "@/stores/window.atom";

import { OldWebGif } from "./OldWebGif";
import { oldWebGif, type OldWebGifId } from "./oldWebGifs";
import { homePage, pageUrl, projectPage, projectUrl } from "./pages";
import type { Page } from "./pages";

import styles from "./ProjectPage.module.scss";

const projectOldWebAds: Record<string, readonly OldWebGifId[]> = {
  zinn: ["internet-explorer-4", "amiga-1200"],
  playertype: ["advertise-here", "anti-aol"],
  sarmal: ["advertise-target-your-market", "amiga"],
  "shades-of-space": ["about-com", "adobe-photoshop"],
};

interface ProjectPageProps {
  project: Project;
  onNavigate: (page: Page) => void;
}

export function ProjectPage({ project, onNavigate }: ProjectPageProps) {
  const { t } = useTranslation("content");
  const pageRef = useRef<HTMLElement>(null);
  const addWindow = useSetAtom(addWindowAtom);
  const { page, teaser, picture, website, repo, action } = project;
  const { colors } = page;
  const pictureShape =
    "height" in page.picture
      ? { "--project-picture-height": page.picture.height }
      : { "--project-picture-aspect": page.picture.aspectRatio };
  const style = {
    "--project-bg": colors.bg,
    "--project-fg": colors.fg,
    "--project-link": colors.link,
    "--project-accent": colors.accent,
    "--project-on-accent": colors.on,
    "--project-heading-font": page.headingFont,
    "--project-heading-color": page.headingColor === "accent" ? colors.accent : colors.fg,
    "--project-picture-fit": page.picture.fit,
    ...pictureShape,
    ...(page.picture.position ? { "--project-picture-position": page.picture.position } : {}),
  } as unknown as CSSProperties;

  const follow = (event: MouseEvent<HTMLAnchorElement>, target: Page) => {
    event.preventDefault();
    onNavigate(target);
  };

  const projectLink = (item: Project) => {
    const target = projectPage(item.id);
    const href = projectUrl(item.id);
    return (
      <a key={item.id} href={href} data-href={href} onClick={(event) => follow(event, target)}>
        {item.name}
      </a>
    );
  };

  const homeHref = pageUrl(homePage);
  const homeLink = (
    <a href={homeHref} data-href={homeHref} onClick={(event) => follow(event, homePage)}>
      {t("explorer.home.title")}
    </a>
  );

  const resumeLink = (
    <a
      href="#"
      onClick={(event) => {
        event.preventDefault();
        addWindow("resume");
      }}
    >
      {t("introduction.menu.resume")}
    </a>
  );

  const otherProjects = projects.filter((item) => item.id !== project.id);
  const oldAds = (projectOldWebAds[project.id] ?? [])
    .map((id) => oldWebGif(id))
    .filter((gif) => gif !== undefined);
  const oldAd =
    oldAds.length > 0 ? (
      <div className={styles.oldAd}>
        <Flex wrap="wrap" align="center" gap={12}>
          {oldAds.map((gif) => (
            <OldWebGif key={gif.id} gif={gif} />
          ))}
        </Flex>
      </div>
    ) : null;

  const hero = (
    <img
      className={styles.hero}
      src={picture.src}
      alt={picture.alt}
      width={picture.width}
      height={picture.height}
    />
  );

  const actions = (
    <div className={styles.act}>
      {action && (
        <button
          type="button"
          className={styles.bev}
          onClick={() => {
            addWindow(action.opens);
          }}
        >
          <img src="/icon/terminal.svg" alt="" width={18} height={18} />
          {t(action.label)}
        </button>
      )}
      <a className={styles.bev} href={website} target="_blank" rel="noopener noreferrer">
        {t("project-pages.visit", { site: new URL(website).host })}
      </a>
      {repo && (
        <a href={repo} target="_blank" rel="noopener noreferrer">
          {t("project-pages.github")}
        </a>
      )}
    </div>
  );

  const facts = (
    <table className={styles.facts}>
      <caption>{t("project-pages.facts")}</caption>
      <tbody>
        {page.facts.map((fact) => (
          <tr key={`${fact.label}-${fact.value}`}>
            <th scope="row">{t(`project-pages.factLabels.${fact.label}`)}</th>
            <td>
              {fact.code ? (
                <code>{t(`project-pages.factValues.${fact.value}`)}</code>
              ) : (
                t(`project-pages.factValues.${fact.value}`)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const body = (
    <div className={styles.body}>
      <div className={styles.txt}>
        <p className={styles.teaser}>{t(`project-teasers.${teaser}`)}</p>
        {actions}
      </div>
      {facts}
    </div>
  );

  if (page.layout === "side") {
    return (
      <ScrollArea target={pageRef} className={styles.pageArea}>
        <article ref={pageRef} className={`${styles.page} readable`} style={style}>
          <div className={styles.layoutSide}>
            <aside className={styles.side}>
              <b>{t("project-pages.more")}</b>
              {otherProjects.map(projectLink)}
              <div className={styles.sideGap} />
              {resumeLink}
              {homeLink}
            </aside>
            <div className={styles.main}>
              <div className={styles.header}>
                <h1>{project.name}</h1>
              </div>
              {hero}
              {body}
            </div>
          </div>
          {oldAd}
        </article>
      </ScrollArea>
    );
  }

  return (
    <ScrollArea target={pageRef} className={styles.pageArea}>
      <article ref={pageRef} className={`${styles.page} readable ${styles.top}`} style={style}>
        <div className={styles.topCol}>
          <h1 className={styles.head}>{project.name}</h1>
        </div>
        <div className={styles.rule} />
        <div className={`${styles.topCol} ${styles.topBodyCol}`}>
          {hero}
          {body}
          <div className={styles.more}>
            {t("project-pages.moreInline")} {otherProjects.map(projectLink)}
            {resumeLink}
            {homeLink}
          </div>
        </div>
        {oldAd}
      </article>
    </ScrollArea>
  );
}
