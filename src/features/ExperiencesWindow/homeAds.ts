import type { TFunction } from "i18next";

import { projects } from "@/config/projects";

import type { AdBannerData, AdSlide } from "./adBanner";
import { oldWebAdSlotBannerIds, type OldWebGifId } from "./oldWebGifs";
import { blogPage, pageUrl, projectPage, projectUrl, type Page } from "./pages";

export type HomeAdId = "resume" | "blog" | "zinn" | "playertype" | "sarmal" | "shades-of-space";

/** The six owner ads: the resume, the blog and the four projects. */
export const homeAdIds: readonly HomeAdId[] = [
  "resume",
  "blog",
  "zinn",
  "playertype",
  "sarmal",
  "shades-of-space",
];

export type HomeSlotId = HomeAdId | OldWebGifId;

// The resume and the blog are pinned on the page, so the bottom slot rotates through the four project ads and the five old banners.
const homeSlotIds: readonly HomeSlotId[] = [
  ...homeAdIds.filter((id) => id !== "resume" && id !== "blog"),
  ...oldWebAdSlotBannerIds,
];

/** Picks one of the nine bottom-slot banners uniformly; never the resume or the blog. */
export function pickHomeSlot(random: () => number = Math.random): HomeSlotId {
  return homeSlotIds[
    Math.min(homeSlotIds.length - 1, Math.max(0, Math.floor(random() * homeSlotIds.length)))
  ];
}

export function isHomeAdId(id: HomeSlotId): id is HomeAdId {
  return (homeAdIds as readonly HomeSlotId[]).includes(id);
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
    label = t("explorer.home.adBanner.blogLabel");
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
