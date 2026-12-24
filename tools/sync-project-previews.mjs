#!/usr/bin/env node
/**
 * Refreshes previews for external project pages from their Open Graph tags.
 *
 * A project's own site can move or regenerate its preview assets whenever it is
 * redesigned. Instead of hardcoding that URL in a component, read `og:image` (or
 * the Twitter fallback) from the page, download the image into `public/projects/`,
 * and write the image metadata beside the project list (src/config/projects.ts) so
 * the browser never depends on the remote site at runtime.
 *
 * Usage:
 *   node tools/sync-project-previews.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const previews = [
  {
    page: "https://zinn.sh/",
    image: "public/projects/zinn.png",
    url: "/projects/zinn.png",
    metadata: "src/config/zinn-preview.json",
  },
];

function decodeEntities(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function metaContent(html, key) {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {};
    for (const match of tag.matchAll(/([a-zA-Z][\w:-]*)\s*=\s*(["'])(.*?)\2/gs)) {
      attrs[match[1].toLowerCase()] = decodeEntities(match[3]);
    }
    if (attrs.property === key || attrs.name === key) return attrs.content;
  }
  return undefined;
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

async function fetchOk(url, accept) {
  const response = await fetch(url, {
    headers: {
      accept,
      "user-agent": "yethranayeh.github.io project preview sync",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response;
}

for (const preview of previews) {
  process.stdout.write(`${preview.page}\n`);

  const html = await (await fetchOk(preview.page, "text/html")).text();
  const imageUrl = metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
  if (!imageUrl) throw new Error(`no og:image or twitter:image on ${preview.page}`);

  const absoluteImageUrl = new URL(imageUrl, preview.page).href;
  const imageResponse = await fetchOk(absoluteImageUrl, "image/*");
  const contentType = imageResponse.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/png")) {
    throw new Error(`${absoluteImageUrl} is ${contentType || "unknown"}, expected image/png`);
  }

  const bytes = new Uint8Array(await imageResponse.arrayBuffer());
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    throw new Error(`${absoluteImageUrl} does not have a PNG signature`);
  }

  const width = positiveInteger(metaContent(html, "og:image:width")) ?? 1200;
  const height = positiveInteger(metaContent(html, "og:image:height")) ?? 630;
  const alt =
    metaContent(html, "og:image:alt") ??
    metaContent(html, "twitter:image:alt") ??
    `${new URL(preview.page).hostname} preview`;

  await mkdir(path.join(root, path.dirname(preview.image)), { recursive: true });
  await writeFile(path.join(root, preview.image), bytes);

  const metadata = { src: preview.url, alt, width, height };
  await mkdir(path.join(root, path.dirname(preview.metadata)), { recursive: true });
  await writeFile(path.join(root, preview.metadata), `${JSON.stringify(metadata, null, 2)}\n`);

  process.stdout.write(
    `  ${absoluteImageUrl}\n  ${preview.image} (${width}x${height}, ${bytes.byteLength} bytes)\n`,
  );
}
