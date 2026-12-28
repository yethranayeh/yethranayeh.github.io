import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/features/ExperiencesWindow/favorites.ts";
      export * from "./src/features/ComputerWindow/cDrive.ts";
      export {
        blogPage,
        iqTesterPage,
        pageKey,
        pageUrl,
        projectPage,
        resolveUrl,
        webSurferTestPage,
      } from "./src/features/ExperiencesWindow/pages.ts";
      export { projects } from "./src/config/projects.ts";
      export { experiences } from "./src/features/ExperiencesWindow/experiences.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const {
  favoritesRoot,
  favoritesPages,
  favoritesFlatPages,
  linksFolderName,
  linksFolderOf,
  linksBarEntries,
  cDriveEntryVisible,
  findCDriveEntry,
  blogPage,
  iqTesterPage,
  webSurferTestPage,
  pageKey,
  pageUrl,
  projectPage,
  resolveUrl,
  projects,
  experiences,
} = await import(moduleUrl);

test("Favorites tree shape matches projects, experiences, quizzes and blog in order", () => {
  assert.equal(favoritesRoot.kind, "folder");
  assert.equal(favoritesRoot.name, "Favorites");
  assert.deepEqual(
    favoritesRoot.children.map((child) =>
      child.kind === "folder" ? child.name : `${child.label} (page)`,
    ),
    ["Links", "Experiences", "Quizzes", "Blog (page)"],
  );

  const links = linksFolderOf(favoritesRoot);
  assert.equal(linksFolderName, "Links");
  assert.equal(links.name, "Links");
  assert.deepEqual(
    links.children,
    projects.map((project) => ({
      kind: "page",
      label: project.name,
      page: projectPage(project.id),
    })),
  );

  const experienceFolder = favoritesRoot.children[1];
  assert.equal(experienceFolder.kind, "folder");
  assert.deepEqual(
    experienceFolder.children,
    experiences.map((item) => ({
      kind: "page",
      label: item.title,
      page: { kind: "experience", slug: item.slug },
      descriptionKey: `explorer.blurbs.${item.slug}`,
    })),
  );

  const quizzes = favoritesRoot.children[2];
  assert.equal(quizzes.kind, "folder");
  assert.equal(quizzes.name, "Quizzes");
  assert.deepEqual(quizzes.children, [
    {
      kind: "page",
      label: "IQ Tester",
      page: iqTesterPage,
      descriptionKey: "explorer.iqTester.welcomeCopy",
    },
    {
      kind: "page",
      label: "Web Surfer Test",
      page: webSurferTestPage,
      descriptionKey: "explorer.webSurferTest.welcomeCopy",
    },
  ]);

  assert.deepEqual(favoritesRoot.children[3], {
    kind: "page",
    label: "Blog",
    page: blogPage,
    descriptionKey: "explorer.blogDescription",
  });
});

test("favoritesPages lists every tree leaf once in depth-first order", () => {
  const leaves = [];
  const visit = (entries) => {
    for (const entry of entries) {
      if (entry.kind === "page") leaves.push(entry.page);
      else visit(entry.children);
    }
  };
  visit(favoritesRoot.children);

  const pages = favoritesPages.map((entry) => entry.page);
  assert.deepEqual(favoritesPages, favoritesFlatPages(favoritesRoot.children));
  assert.deepEqual(
    pages.map((page) => pageKey(page)),
    leaves.map((page) => pageKey(page)),
  );
  assert.equal(pages.length, leaves.length);
  assert.equal(pages.length, projects.length + experiences.length + 2 + 1);
  assert.equal(new Set(pages.map((page) => pageKey(page))).size, pages.length);
  assert.deepEqual(
    new Set(pages.map((page) => pageKey(page))),
    new Set(leaves.map((page) => pageKey(page))),
  );
});

test("Links bar model is the projects bar and keeps subfolders as dropdown items", () => {
  const bar = linksBarEntries(linksFolderOf(favoritesRoot));
  assert.deepEqual(
    bar,
    projects.map((project) => ({
      kind: "page",
      label: project.name,
      page: projectPage(project.id),
    })),
  );
  assert.equal(bar.length, 4);
  assert.ok(bar.every((entry) => entry.kind === "page"));
  assert.ok(bar.every((entry) => entry.page.kind === "project"));
  const labels = bar.map((entry) => entry.label);
  for (const label of [
    "Blog",
    "OMP Poster Sun",
    "Globe Spinners",
    "IQ Tester",
    "Web Surfer Test",
    "Resume",
    "Home Page",
  ]) {
    assert.ok(!labels.includes(label), label);
  }

  const fixtureFolder = {
    kind: "folder",
    name: "Links",
    children: [
      { kind: "page", label: "Alpha", page: projectPage("zinn") },
      {
        kind: "folder",
        name: "More",
        children: [
          { kind: "page", label: "Beta", page: { kind: "experience", slug: "omp-poster-sun" } },
          {
            kind: "folder",
            name: "Deeper",
            children: [{ kind: "page", label: "Gamma", page: blogPage }],
          },
        ],
      },
      { kind: "page", label: "Delta", page: iqTesterPage },
    ],
  };
  const fixtureBar = linksBarEntries(fixtureFolder);
  assert.equal(fixtureBar.length, 3);
  assert.deepEqual(fixtureBar[0], {
    kind: "page",
    label: "Alpha",
    page: projectPage("zinn"),
  });
  assert.deepEqual(fixtureBar[1], {
    kind: "folder",
    label: "More",
    items: [
      { kind: "page", label: "Beta", page: { kind: "experience", slug: "omp-poster-sun" } },
      { kind: "page", label: "Gamma", page: blogPage },
    ],
  });
  assert.deepEqual(fixtureBar[2], {
    kind: "page",
    label: "Delta",
    page: iqTesterPage,
  });
});

test("linksFolderOf throws when the root has no Links folder", () => {
  assert.throws(
    () =>
      linksFolderOf({
        kind: "folder",
        name: "Favorites",
        children: [
          { kind: "folder", name: "Other", children: [] },
          { kind: "page", label: "Links", page: blogPage },
        ],
      }),
    /Links/,
  );
});

test("C:\\Windows\\Favorites mirrors the Favorites tree", () => {
  const favoritesNode = findCDriveEntry("/Windows/Favorites")?.node;
  assert.ok(favoritesNode && favoritesNode.kind === "folder");
  assert.equal(favoritesNode.icon, "favorites");

  const expectedDrive = (entries) =>
    entries.map((entry) =>
      entry.kind === "folder"
        ? { kind: "folder", name: entry.name, children: expectedDrive(entry.children) }
        : {
            kind: "file",
            name: `${entry.label}.url`,
            open: { type: "url", url: pageUrl(entry.page) },
          },
    );
  const shown = favoritesNode.children.filter(cDriveEntryVisible);
  assert.deepEqual(shown, expectedDrive(favoritesRoot.children));
  assert.deepEqual(
    shown.map((child) => child.name),
    ["Links", "Experiences", "Quizzes", "Blog.url"],
  );
  for (const child of favoritesNode.children) {
    if (child.kind === "folder") assert.equal(child.icon, undefined, child.name);
  }
  assert.deepEqual(findCDriveEntry("/Windows/Favorites/Links/Zinn.url")?.node, {
    kind: "file",
    name: "Zinn.url",
    open: { type: "url", url: pageUrl(projectPage("zinn")) },
  });
  assert.deepEqual(findCDriveEntry("/Windows/Favorites/Blog.url")?.node, {
    kind: "file",
    name: "Blog.url",
    open: { type: "url", url: pageUrl(blogPage) },
  });
});

test("MCP bookmark list follows the tree order with unique ids", () => {
  const bookmarks = favoritesPages.map(({ label, page }) => ({
    id: pageKey(page),
    title: label,
    url: pageUrl(page),
  }));
  assert.deepEqual(
    bookmarks.map((bookmark) => bookmark.title),
    [
      ...projects.map((project) => project.name),
      ...experiences.map((item) => item.title),
      "IQ Tester",
      "Web Surfer Test",
      "Blog",
    ],
  );
  assert.deepEqual(
    bookmarks.map((bookmark) => bookmark.id),
    [
      ...projects.map((project) => `project:${project.id}`),
      ...experiences.map((item) => `experience:${item.slug}`),
      "iq-tester",
      "web-surfer-test",
      "blog",
    ],
  );
  assert.deepEqual(
    bookmarks.map((bookmark) => bookmark.url),
    favoritesPages.map((entry) => pageUrl(entry.page)),
  );
  const ids = bookmarks.map((bookmark) => bookmark.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const bookmark of bookmarks) {
    assert.deepEqual(Object.keys(bookmark), ["id", "title", "url"]);
  }
});

test("every mapped .url opens back to its page", () => {
  const favoritesNode = findCDriveEntry("/Windows/Favorites")?.node;
  assert.ok(favoritesNode && favoritesNode.kind === "folder");

  let resolvedCount = 0;
  const check = (entries, nodes) => {
    assert.equal(nodes.length, entries.length);
    entries.forEach((entry, index) => {
      const node = nodes[index];
      if (entry.kind === "folder") {
        assert.equal(node.kind, "folder");
        check(entry.children, node.children);
        return;
      }
      assert.equal(node.kind, "file");
      assert.equal(node.open.type, "url");
      const resolved = resolveUrl(node.open.url);
      assert.ok(resolved, node.name);
      assert.equal(pageKey(resolved), pageKey(entry.page), node.name);
      resolvedCount += 1;
    });
  };
  check(favoritesRoot.children, favoritesNode.children.filter(cDriveEntryVisible));
  assert.equal(resolvedCount, favoritesPages.length);
});
