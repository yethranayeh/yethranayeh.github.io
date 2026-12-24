import type content from "../i18n/en/content.json";
import type { OpenWindowRequest, TextKey } from "./windows";

import zinnPreview from "./zinn-preview.json";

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
  },
];
