import { projects } from "../../config/projects";
import { experiences, experienceHref, experienceSrc, homeUrl } from "./experiences";

/**
 * A page is an address the browser can show. Everything the chrome does —
 * history, back/forward, the status bar, the address field — works on these,
 * never on slugs directly.
 */
export type Page =
  | { kind: "home" }
  | { kind: "experience"; slug: string }
  | { kind: "project"; id: string }
  | { kind: "blog" }
  | { kind: "iq-tester" }
  | { kind: "web-surfer-test" };

/** What the viewport renders for a page. */
export type PageContent =
  | { type: "home" }
  | { type: "frame"; src: string; title: string }
  | { type: "project"; id: string }
  | { type: "iq-tester" }
  | { type: "web-surfer-test" };

export const homePage: Page = { kind: "home" };
export const blogPage: Page = { kind: "blog" };
export const blogUrl = "https://blog.aktasalper.com/";
export const iqTesterPage: Page = { kind: "iq-tester" };
export const webSurferTestPage: Page = { kind: "web-surfer-test" };
export const iqTesterUrl = new URL("iq-tester/", homeUrl).href;
export const webSurferTestUrl = new URL("web-surfer-test/", homeUrl).href;

/** The old home address, kept so links typed from memory still open the home page. */
export const legacyHomeUrl = new URL("experiences/", homeUrl).href;

export const projectPage = (id: string): Page => ({ kind: "project", id });
export const projectUrl = (id: string) => new URL(`projects/${id}.html`, homeUrl).href;

type BrowserBookmark = {
  label: string;
  page: Page;
  descriptionKey?: string;
};

/** Browser bookmarks include experiences and browser-only pages. */
export const browserBookmarks: Array<BrowserBookmark> = [
  { label: "Blog", page: blogPage, descriptionKey: "explorer.blogDescription" },
  ...experiences.map((item) => {
    const page: Page = { kind: "experience", slug: item.slug };
    return {
      label: item.title,
      page,
      descriptionKey: `explorer.blurbs.${item.slug}`,
    };
  }),
  {
    label: "IQ Tester",
    page: iqTesterPage,
    descriptionKey: "explorer.iqTester.welcomeCopy",
  },
  {
    label: "Web Surfer Test",
    page: webSurferTestPage,
    descriptionKey: "explorer.webSurferTest.welcomeCopy",
  },
];

/** The projects as browser menu entries, each opening its project page. */
export const projectBookmarks: Array<BrowserBookmark> = projects.map((project) => ({
  label: project.name,
  page: projectPage(project.id),
}));

/** Everything the browser's own menus list: the projects, then the bookmarks kept for Favorites. */
export const browserMenuBookmarks: Array<BrowserBookmark> = [
  ...projectBookmarks,
  ...browserBookmarks,
];

export const pageKey = (page: Page) => {
  if (page.kind === "home") {
    return "home";
  }
  if (page.kind === "experience") {
    return `experience:${page.slug}`;
  }
  if (page.kind === "project") {
    return `project:${page.id}`;
  }
  return page.kind;
};

export const pageUrl = (page: Page) => {
  if (page.kind === "home") {
    return homeUrl;
  }
  if (page.kind === "experience") {
    return experienceHref(page.slug);
  }
  if (page.kind === "project") {
    return projectUrl(page.id);
  }
  if (page.kind === "blog") {
    return blogUrl;
  }
  if (page.kind === "iq-tester") {
    return iqTesterUrl;
  }
  return webSurferTestUrl;
};

/** Empty for the home page — callers use the translated title there. */
export const pageTitle = (page: Page) => {
  if (page.kind === "home") {
    return "";
  }
  if (page.kind === "blog") {
    return "Blog";
  }
  if (page.kind === "iq-tester") {
    return "IQ Tester";
  }
  if (page.kind === "web-surfer-test") {
    return "Web Surfer Test";
  }
  if (page.kind === "project") {
    return projects.find((item) => item.id === page.id)?.name ?? "Untitled";
  }
  return experiences.find((item) => item.slug === page.slug)?.title ?? "Untitled";
};

/**
 * Every address this browser knows. Adding a page type later means adding an
 * entry and a `PageContent` case — the chrome never changes.
 */
const routes: Array<{ url: string; page: Page }> = [
  { url: homeUrl, page: homePage },
  { url: legacyHomeUrl, page: homePage },
  { url: blogUrl, page: blogPage },
  { url: iqTesterUrl, page: iqTesterPage },
  { url: webSurferTestUrl, page: webSurferTestPage },
  ...projects.map((project) => ({ url: projectUrl(project.id), page: projectPage(project.id) })),
  ...experiences.map((item) => ({
    url: experienceHref(item.slug),
    page: { kind: "experience", slug: item.slug } as Page,
  })),
];

export function resolveUrl(raw: string): Page | null {
  const url = raw.trim();
  return routes.find((route) => route.url === url)?.page ?? null;
}

/** The real address behind a page, for opening it in its own tab. */
export const pageSource = (page: Page) => {
  if (page.kind === "experience") {
    return experienceSrc(page.slug);
  }
  if (page.kind === "project") {
    return projects.find((item) => item.id === page.id)?.website ?? null;
  }
  return page.kind === "blog" ? blogUrl : null;
};

export function pageContent(page: Page): PageContent {
  if (page.kind === "iq-tester") {
    return { type: "iq-tester" };
  }
  if (page.kind === "web-surfer-test") {
    return { type: "web-surfer-test" };
  }
  if (page.kind === "home") {
    return { type: "home" };
  }
  if (page.kind === "project") {
    return { type: "project", id: page.id };
  }
  if (page.kind === "blog") {
    return { type: "frame", src: blogUrl, title: pageTitle(page) };
  }
  return { type: "frame", src: experienceSrc(page.slug), title: pageTitle(page) };
}
