import type content from "../i18n/en/content.json";
import type { OpenWindowRequest, TextKey } from "./windows";

import zinnPreview from "./zinn-preview.json";

/** Explorer folder on drive C: that holds one `.url` shortcut per project. */
export const projectsFolderPath = "C:\\My Documents\\Projects";

/** The Terminal's `projects` command reads this list too, so it loads without the `@/` alias. */
export interface Project {
  id: string;
  name: string;
  /** Key under `project-teasers` in the `content` texts. */
  teaser: keyof (typeof content)["project-teasers"];
  picture: { src: string; alt: string; width: number; height: number };
  website: string;
  repo?: string;
  action?: { label: TextKey; opens: OpenWindowRequest };
  page: ProjectPageData;
}

/** The five colours of a project's page, picked by hand from its picture. */
export interface ProjectPageColors {
  bg: string;
  fg: string;
  link: string;
  accent: string;
  on: string;
}

/** A row of the Facts table: label and value are keys under `project-pages`. */
export interface ProjectPageFact {
  label: keyof (typeof content)["project-pages"]["factLabels"];
  value: keyof (typeof content)["project-pages"]["factValues"];
  code?: boolean;
}

/** The hero picture's presentation: a fixed height, or an aspect ratio for a cropped picture. */
export type ProjectPagePicture =
  | { height: string; fit: "cover" | "contain"; position?: string }
  | { aspectRatio: string; fit: "cover" | "contain"; position?: string };

/** Everything a project page needs beyond its name and teaser. */
export interface ProjectPageData {
  layout: "side" | "top";
  colors: ProjectPageColors;
  /** CSS font shorthand for the h1. */
  headingFont: string;
  /** Defaults to fg. */
  headingColor?: "fg" | "accent";
  picture: ProjectPagePicture;
  /** At least one row, so a project page never shows an empty Facts table. */
  facts: [ProjectPageFact, ...Array<ProjectPageFact>];
}

export const projects: Project[] = [
  {
    id: "zinn",
    name: "Zinn",
    teaser: "zinn",
    // Written by tools/sync-project-previews.mjs.
    picture: zinnPreview,
    website: "https://zinn.sh/",
    repo: "https://github.com/yethranayeh/zinn",
    action: {
      label: "content:terminal.tryZinn",
      opens: { window: "terminal", props: { initialCommand: "zinn" } },
    },
    page: {
      layout: "side",
      colors: {
        bg: "#1c1916",
        fg: "#ebe1cd",
        link: "#dba55c",
        accent: "#b5532d",
        on: "#fff",
      },
      headingFont: '900 36px/1 "Arial Black", Arial',
      picture: { height: "286px", fit: "cover", position: "50% 100%" },
      facts: [
        { label: "install", value: "zinn-install", code: true },
        { label: "integrations", value: "zinn-integrations" },
        { label: "your-data", value: "zinn-data" },
        { label: "license", value: "zinn-license" },
      ],
    },
  },
  {
    id: "playertype",
    name: "PlayerType",
    teaser: "player-type",
    picture: {
      src: "/projects/playertype.webp",
      alt: "PlayerType game map preview",
      width: 1200,
      height: 657,
    },
    website: "https://playertype.gg/",
    page: {
      layout: "top",
      colors: {
        bg: "#0d1420",
        fg: "#eef2f8",
        link: "#7cc4ff",
        accent: "#2d5a8c",
        on: "#fff",
      },
      headingFont: '900 42px/1 "Arial Black", Arial',
      picture: { height: "262px", fit: "contain" },
      facts: [
        { label: "sorts-games-by", value: "player-sorts" },
        { label: "based-on", value: "player-based-on" },
        { label: "steam-account", value: "player-steam" },
        { label: "built-with", value: "player-built-with" },
      ],
    },
  },
  {
    id: "sarmal",
    name: "Sarmal",
    teaser: "sarmal",
    picture: {
      src: "/projects/sarmal.webp",
      alt: "Sarmal site preview",
      width: 1200,
      height: 416,
    },
    website: "https://sarmal.art",
    repo: "https://github.com/yethranayeh/sarmal",
    page: {
      layout: "top",
      colors: {
        bg: "#faf8f3",
        fg: "#1c1c1a",
        link: "#b8102f",
        accent: "#b8102f",
        on: "#fff",
      },
      headingFont: 'italic 700 52px/1 Georgia, "Times New Roman"',
      headingColor: "accent",
      picture: { aspectRatio: "1200 / 408", fit: "cover", position: "0 0" },
      facts: [
        { label: "install", value: "sarmal-install", code: true },
        { label: "works-with", value: "sarmal-works-with" },
        { label: "draws-with", value: "sarmal-draws-with" },
        { label: "dependencies", value: "sarmal-dependencies" },
        { label: "license", value: "sarmal-license" },
      ],
    },
  },
  {
    id: "shades-of-space",
    name: "Shades of Space",
    teaser: "shades-of-space",
    picture: {
      src: "/projects/shades-of-space.webp",
      alt: "Shades of Space aurora palette preview",
      width: 1200,
      height: 630,
    },
    website: "https://shadesof.space/",
    repo: "https://github.com/yethranayeh/daily-space-palette",
    page: {
      layout: "side",
      colors: {
        bg: "#0b0a12",
        fg: "#ececf2",
        link: "#b6e1b2",
        accent: "#6e2c3f",
        on: "#fff",
      },
      headingFont: "400 36px/1 Arial, Helvetica",
      picture: { height: "316px", fit: "contain", position: "20px 0" },
      facts: [
        { label: "color-formats", value: "shades-formats" },
        { label: "built-with", value: "shades-built-with" },
        { label: "license", value: "shades-license" },
      ],
    },
  },
];
