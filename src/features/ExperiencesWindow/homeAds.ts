import type { TFunction } from "i18next";

import { projects } from "@/config/projects";

import type { AdBannerData, AdSlide } from "./adBanner";
import { blogPage, pageUrl, projectPage, projectUrl, type Page } from "./pages";

export type HomeAdId = "resume" | "blog" | "zinn" | "playertype" | "sarmal" | "shades-of-space";

/** Six equally likely ads: the resume, the blog and the four projects. */
export const homeAdIds: readonly HomeAdId[] = [
  "resume",
  "blog",
  "zinn",
  "playertype",
  "sarmal",
  "shades-of-space",
];

export function pickHomeAd(random: () => number = Math.random): HomeAdId {
  return homeAdIds[Math.min(homeAdIds.length - 1, Math.max(0, Math.floor(random() * homeAdIds.length)))];
}

export interface HomeAd {
  id: HomeAdId;
  name: string;
  tooltip: string;
  href: string;
  /** Null means the resume window. */
  page: Page | null;
  drawing: AdBannerData;
}

type SlidePosition = "first" | "second" | "third";

// Texts are drafted per ad and language; each ad has three slides.
export function buildHomeAd(id: HomeAdId, t: TFunction, language: string): HomeAd {
  const slide = (position: SlidePosition): AdSlide => ({
    head: t(`explorer.home.adBanner.${id}.${position}.head`),
    sub: t(`explorer.home.adBanner.${id}.${position}.sub`),
  });
  const slides: readonly [AdSlide, AdSlide, AdSlide] = [slide("first"), slide("second"), slide("third")];

  let label: string;
  let href: string;
  let page: Page | null;
  if (id === "resume") {
    label = t("introduction.menu.resume");
    href = "#";
    page = null;
  } else if (id === "blog") {
    label = t("explorer.home.adBanner.blog");
    page = blogPage;
    href = pageUrl(blogPage);
  } else {
    label = projects.find((project) => project.id === id)?.name ?? id;
    page = projectPage(id);
    href = projectUrl(id);
  }

  const name = t("explorer.home.adBanner.name", { thing: label });
  return {
    id,
    name,
    tooltip: t("explorer.home.adBanner.tooltip", { name }),
    href,
    page,
    drawing: {
      locale: language,
      slides,
      label,
      newStamp: t("explorer.home.new"),
      wowStamp: t("explorer.home.adBanner.wow"),
    },
  };
}
