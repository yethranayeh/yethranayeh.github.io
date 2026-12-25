import type { Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ignore from "ignore";

// Two listings, so that a window only pulls in the one it shows. The text of the source files is
// far larger than both, so it is a JSON file that the browser fetches when a source file is opened.
const PUBLIC_ID = "virtual:public-files";
const SOURCE_ID = "virtual:source-files";
const SOURCE_TEXT_FILE = "source-text.json";
const resolved = (id: string) => `\0${id}`;

// ─── public/ scanning ────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg", "avif"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "ogv", "mov"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "ogg", "aac", "m4a", "flac"]);

type MediaType = "image" | "video" | "audio" | "other";

function getMediaType(ext: string): MediaType {
  if (IMAGE_EXTS.has(ext)) {
    return "image";
  }

  if (VIDEO_EXTS.has(ext)) {
    return "video";
  }

  if (AUDIO_EXTS.has(ext)) {
    return "audio";
  }

  return "other";
}

type PublicFile = {
  kind: "file";
  name: string;
  path: string;
  ext: string;
  mediaType: MediaType;
};

type PublicFolder = {
  kind: "folder";
  name: string;
  path: string;
  children: (PublicFile | PublicFolder)[];
};

function scanPublicDir(dirPath: string, urlPath: string): PublicFolder {
  const folder: PublicFolder = {
    kind: "folder",
    name: path.basename(dirPath),
    path: urlPath || "/",
    children: [],
  };

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const entryUrlPath = `${urlPath}/${entry.name}`;

    if (entry.isDirectory()) {
      folder.children.push(scanPublicDir(path.join(dirPath, entry.name), entryUrlPath));
    } else {
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      folder.children.push({
        kind: "file",
        name: entry.name,
        path: entryUrlPath,
        ext,
        mediaType: getMediaType(ext),
      });
    }
  }

  return folder;
}

// ─── src/ scanning ───────────────────────────────────────────────────────────

const TEXT_EXTS = new Set("ts tsx js jsx json scss css md txt html svg".split(" "));
const MAX_TEXT_BYTES = 1024 * 1024;

type SrcFile = {
  kind: "file";
  name: string;
  path: string;
  ext: string;
  hasText: boolean;
  size: number;
};

type SrcFolder = {
  kind: "folder";
  name: string;
  path: string;
  children: (SrcFile | SrcFolder)[];
};

/** License and notice files stay readable and visible even in src/vendor. */
function isNoticeFile(name: string) {
  return name.startsWith("LICENSE") || name.startsWith("NOTICE");
}

function toPosix(relPath: string) {
  return relPath.split(path.sep).join("/");
}

function isDotfilePath(relPath: string) {
  return relPath.split("/").some((part) => part.startsWith("."));
}

type GitListing = { ok: true; paths: string[] } | { ok: false; reason: string };

/** Tracked files under srcDir, relative to srcDir. Fails when git cannot be used. */
function listGitTracked(rootDir: string, srcDir: string): GitListing {
  try {
    const topLevel = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    if (fs.realpathSync(topLevel) !== fs.realpathSync(rootDir)) {
      return { ok: false, reason: "the directory is inside another git repository" };
    }

    const srcRel = toPosix(path.relative(rootDir, srcDir));
    const args = ["ls-files", "-z", "--", srcRel === "" ? "." : srcRel];
    const output = execFileSync("git", args, {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const prefix = srcRel === "" || srcRel === "." ? "" : `${srcRel}/`;
    const paths: string[] = [];
    for (const entry of output.split("\0")) {
      if (!entry) continue;
      if (prefix && !entry.startsWith(prefix)) continue;
      paths.push(entry.slice(prefix.length));
    }
    return { ok: true, paths };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.split("\n")[0] : String(error);
    return { ok: false, reason: message };
  }
}

function loadIgnore(rootDir: string) {
  const ignoreManager = ignore();
  const gitignorePath = path.join(rootDir, ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    ignoreManager.add(fs.readFileSync(gitignorePath, "utf-8"));
  }

  return ignoreManager;
}

/** Recursive scan used when git is unavailable. Paths are relative to srcDir. */
function scanSrcFallback(srcDir: string, rootDir: string): string[] {
  const ignoreManager = loadIgnore(rootDir);
  const paths: string[] = [];

  function walk(dirPath: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isSymbolicLink()) continue;

      const absPath = path.join(dirPath, entry.name);
      const rootRel = toPosix(path.relative(rootDir, absPath));
      if (ignoreManager.ignores(rootRel)) continue;

      if (entry.isDirectory()) {
        walk(absPath);
      } else if (entry.isFile()) {
        paths.push(toPosix(path.relative(srcDir, absPath)));
      }
    }
  }

  walk(srcDir);
  return paths;
}

type SelectedFile = { relPath: string; absPath: string; size: number };

/**
 * The one file set for both the listing and the text JSON: regular files inside the size limit,
 * with src/vendor limited to notice and license files.
 */
function selectFile(srcDir: string, relPath: string): SelectedFile | undefined {
  const name = path.posix.basename(relPath);
  if (relPath.startsWith("vendor/") && !isNoticeFile(name)) return undefined;

  const absPath = path.join(srcDir, ...relPath.split("/"));
  const stats = fs.lstatSync(absPath, { throwIfNoEntry: false });
  if (!stats || !stats.isFile() || stats.size > MAX_TEXT_BYTES) return undefined;

  return { relPath, absPath, size: stats.size };
}

function sortChildren(folder: SrcFolder) {
  folder.children.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const child of folder.children) {
    if (child.kind === "folder") sortChildren(child);
  }
}

function buildSource(srcDir: string, files: SelectedFile[]) {
  const root: SrcFolder = {
    kind: "folder",
    name: path.basename(srcDir),
    path: "/",
    children: [],
  };
  const text: Record<string, string> = {};

  const sorted = [...files].sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
  for (const { relPath, absPath, size } of sorted) {
    const parts = relPath.split("/");
    const name = parts.pop()!;
    let folder = root;
    let folderPath = "";
    for (const part of parts) {
      folderPath += `/${part}`;
      let next = folder.children.find(
        (entry): entry is SrcFolder => entry.kind === "folder" && entry.name === part,
      );
      if (!next) {
        next = { kind: "folder", name: part, path: folderPath, children: [] };
        folder.children.push(next);
      }
      folder = next;
    }

    const urlPath = `/${relPath}`;
    const ext = path.posix.extname(name).slice(1).toLowerCase();
    const hasText = TEXT_EXTS.has(ext) || isNoticeFile(name);
    if (hasText) text[urlPath] = fs.readFileSync(absPath, "utf-8");
    folder.children.push({ kind: "file", name, path: urlPath, ext, hasText, size });
  }

  sortChildren(root);
  return { tree: root, text: JSON.stringify(text) };
}

let fallbackWarned = false;

// ─── Plugin ──────────────────────────────────────────────────────────────────

interface PluginOptions {
  publicDir: string;
  srcDir: string;
  rootDir: string;
}

export function publicFilesPlugin({ publicDir, srcDir, rootDir }: PluginOptions): Plugin {
  let building = false;

  function scanSource() {
    const listing = listGitTracked(rootDir, srcDir);
    let relPaths: string[];
    if (listing.ok) {
      relPaths = listing.paths;
    } else {
      if (!fallbackWarned) {
        fallbackWarned = true;
        console.warn(
          `[public-files] git is unusable (${listing.reason}); falling back to scanning ${srcDir}`,
        );
      }
      relPaths = scanSrcFallback(srcDir, rootDir);
    }

    const selected: SelectedFile[] = [];
    for (const relPath of relPaths) {
      if (isDotfilePath(relPath)) continue;
      const file = selectFile(srcDir, relPath);
      if (file) selected.push(file);
    }
    return buildSource(srcDir, selected);
  }

  return {
    name: "public-files",
    configResolved(config) {
      building = config.command === "build";
    },
    resolveId(id) {
      if (id === PUBLIC_ID || id === SOURCE_ID) return resolved(id);
    },
    load(id) {
      if (id === resolved(PUBLIC_ID)) {
        return `export const tree = ${JSON.stringify(scanPublicDir(publicDir, ""))};`;
      }

      if (id === resolved(SOURCE_ID)) {
        const { tree, text } = scanSource();
        const url = building
          ? `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "asset", name: SOURCE_TEXT_FILE, source: text })}`
          : JSON.stringify(`/${SOURCE_TEXT_FILE}`);
        return [
          `export const srcTree = ${JSON.stringify(tree)};`,
          `export const sourceTextUrl = ${url};`,
        ].join("\n");
      }
    },
    configureServer(server) {
      server.middlewares.use(`/${SOURCE_TEXT_FILE}`, (_request, response) => {
        response.setHeader("Content-Type", "application/json");
        response.end(scanSource().text);
      });

      server.watcher.add(publicDir);
      server.watcher.add(srcDir);
      server.watcher.on("all", (_event, file) => {
        if (file.startsWith(publicDir) || file.startsWith(srcDir)) {
          for (const id of [PUBLIC_ID, SOURCE_ID]) {
            const mod = server.moduleGraph.getModuleById(resolved(id));
            if (mod) server.moduleGraph.invalidateModule(mod);
          }
        }
      });
    },
  };
}
