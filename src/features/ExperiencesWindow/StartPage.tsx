import type { MouseEvent } from "react";
import { useRef, useState } from "react";

import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { MailLink } from "@/components/MailLink";
import { PixelDrawing } from "@/components/PixelDrawing/PixelDrawing";
import Flex from "@/components/Styled/Flex";
import { ScrollArea } from "@/components/windows/ScrollArea";
import { projects } from "@/config/projects";
import { formatPercent, formatSpeed } from "@/features/Keyboard/format";
import { addWindowAtom } from "@/stores/window.atom";

import { AdSlotBox, AdSlotRow } from "./AdSlot";
import { experiences, experienceHref } from "./experiences";
import { HomeAd } from "./HomeAd";
import { pickHomeSlot } from "./homeAds";
import { keyRacer } from "./keyRacer";
import { OldWebBookmarkButton } from "./OldWebBookmarkButton";
import { OldWebGif } from "./OldWebGif";
import { oldWebGifs } from "./oldWebGifs";
import { blogPage, pageUrl, projectPage, projectUrl } from "./pages";
import type { Page } from "./pages";
import { typeracerBadge } from "./typeracerBadge";
import { VisitorCounter } from "./VisitorCounter";

import styles from "./StartPage.module.scss";

interface StartPageProps {
  onNavigate: (page: Page) => void;
  onAddFavorite: () => void;
}

export function StartPage({ onNavigate, onAddFavorite }: StartPageProps) {
  const { t, i18n } = useTranslation("content");
  const pageRef = useRef<HTMLElement>(null);
  const addWindow = useSetAtom(addWindowAtom);
  const [slotId] = useState(() => pickHomeSlot());

  const follow = (page: Page) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavigate(page);
  };

  const blurb = (slug: string) => t(`explorer.blurbs.${slug}`);
  const featured = experiences[0];

  const badgeName = typeracerBadge
    ? t("explorer.home.typeracerBadge", {
        wpm: formatSpeed(i18n.language, typeracerBadge.bestWpm),
        percentile: formatPercent(i18n.language, typeracerBadge.percentile),
        level: typeracerBadge.skillLevel,
      })
    : "";

  const blogHref = pageUrl(blogPage);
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
  const blogLink = (
    <a href={blogHref} data-href={blogHref} onClick={follow(blogPage)}>
      Blog
    </a>
  );

  return (
    <ScrollArea target={pageRef} className={styles.pageArea}>
      <article ref={pageRef} className={`${styles.page} readable`}>
        <div className={styles.inner}>
          <h1>{t("explorer.home.title")}</h1>
          <p className={styles.tagline}>{t("explorer.home.tagline")}</p>
          <HomeAd slotId="resume" onNavigate={onNavigate} />

          <hr />

          <h2 className={styles.projectsHeading}>{t("explorer.home.projects")}</h2>
          <table className={styles.list}>
            <thead>
              <tr>
                <th scope="col">{t("explorer.home.picture")}</th>
                <th scope="col">{t("explorer.home.project")}</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const href = projectUrl(project.id);
                const onClick = follow(projectPage(project.id));
                return (
                  <tr key={project.id}>
                    <td>
                      <a
                        className={styles.pictureLink}
                        href={href}
                        data-href={href}
                        onClick={onClick}
                      >
                        <img
                          className={styles.picture}
                          src={project.picture.src}
                          alt={project.picture.alt}
                          width={project.picture.width}
                          height={project.picture.height}
                        />
                      </a>
                    </td>
                    <td>
                      <b>
                        <a
                          className={styles.nameLink}
                          href={href}
                          data-href={href}
                          onClick={onClick}
                        >
                          {project.name}
                        </a>
                      </b>
                      <br />
                      {t(`project-teasers.${project.teaser}`)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <AdSlotBox format="leaderboard" className={styles.bannerSlot}>
            <HomeAd slotId="blog" onNavigate={onNavigate} className={styles.stackedAd} />
          </AdSlotBox>

          <h2>{t("explorer.home.experiences")}</h2>
          <p className={styles.small}>{t("explorer.home.experiencesTagline")}</p>
          <p className={styles.small}>{t("explorer.home.intro")}</p>
          <p className={styles.small}>{t("explorer.home.aboutBody")}</p>

          <ul>
            {experiences.map((item) => {
              const page: Page = { kind: "experience", slug: item.slug };
              const href = experienceHref(item.slug);
              return (
                <li key={item.slug}>
                  {item.slug === featured?.slug && (
                    <span className={styles.badge}>{t("explorer.home.new")}</span>
                  )}
                  <a href={href} data-href={href} onClick={follow(page)}>
                    {item.title}
                  </a>{" "}
                  <span className={styles.blurb}>— {blurb(item.slug)}</span>{" "}
                  {item.credit && (
                    <span className={styles.credit}>
                      ({t("explorer.credit", { name: item.credit })})
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          <h2>{t("explorer.home.about")}</h2>
          <p className={styles.copy}>{t("help-dialog.information-body")}</p>
          <p className={styles.links}>
            {resumeLink}
            {" | "}
            {blogLink}
          </p>
          <Flex direction="column" align="flex-start" className={styles.oldWebContact}>
            <MailLink
              address="hire@aktasalper.com"
              aria-label={t("explorer.oldWebContact")}
              className={`readable ${styles.contactLink}`}
            >
              <OldWebGif gif={oldWebGifs["like-this-page-contact-me"]} />
            </MailLink>
          </Flex>

          <div className={styles.footer}>
            <Flex wrap="wrap" justify="space-between" align="center" gap={12}>
              <div>
                <p className={styles.small}>
                  {t("explorer.home.visitor")} <VisitorCounter />
                </p>
                <p className={styles.small}>{t("explorer.home.bestViewed")}</p>
              </div>
              {typeracerBadge && (
                <PixelDrawing
                  drawing={keyRacer}
                  data={typeracerBadge}
                  scale={2}
                  href={typeracerBadge.raceUrl}
                  target="_blank"
                  label={badgeName}
                  title={t("explorer.home.typeracerBadgeTooltip", { badge: badgeName })}
                />
              )}
            </Flex>
            <p className={styles.address}>~alper/</p>
            <div className={styles.oldWeb}>
              <OldWebGif gif={oldWebGifs["under-construction"]} />
              <AdSlotRow
                format="badge"
                count={4}
                gap={6}
                className={styles.badgeWall}
                before={<OldWebBookmarkButton onClick={onAddFavorite} />}
              />
            </div>
          </div>
          <AdSlotBox format="leaderboard" className={styles.bannerSlot}>
            <HomeAd slotId={slotId} onNavigate={onNavigate} className={styles.stackedAd} />
          </AdSlotBox>
        </div>
      </article>
    </ScrollArea>
  );
}
