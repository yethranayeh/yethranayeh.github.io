import type { Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";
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
};

type SrcFolder = {
  kind: "folder";
  name: string;
  path: string;
  children: (SrcFile | SrcFolder)[];
};

function loadIgnore(rootDir: string) {
  const ignoreManager = ignore();
  const gitignorePath = path.join(rootDir, ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    ignoreManager.add(fs.readFileSync(gitignorePath, "utf-8"));
  }

  return ignoreManager;
}

function scanSrcDir(
  dirPath: string,
  urlPath: string,
  rootDir: string,
  ignoreManager: ReturnType<typeof ignore>,
  text: Record<string, string>,
): SrcFolder {
  const folder: SrcFolder = {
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

    if (entry.isSymbolicLink()) continue;
    const absPath = path.join(dirPath, entry.name);
    const relPath = path.relative(rootDir, absPath).replace(/\\/g, "/");

    if (ignoreManager.ignores(relPath)) {
      continue;
    }

    const entryUrlPath = `${urlPath}/${entry.name}`;

    if (entry.isDirectory()) {
      folder.children.push(scanSrcDir(absPath, entryUrlPath, rootDir, ignoreManager, text));
    } else {
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      const hasText = TEXT_EXTS.has(ext) && fs.statSync(absPath).size <= MAX_TEXT_BYTES;
      if (hasText) text[entryUrlPath] = fs.readFileSync(absPath, "utf-8");
      folder.children.push({ kind: "file", name: entry.name, path: entryUrlPath, ext, hasText });
    }
  }

  return folder;
}

// ─── Plugin ──────────────────────────────────────────────────────────────────

interface PluginOptions {
  publicDir: string;
  srcDir: string;
  rootDir: string;
}

export function publicFilesPlugin({ publicDir, srcDir, rootDir }: PluginOptions): Plugin {
  let building = false;

  function scanSource() {
    const text: Record<string, string> = {};
    const tree = scanSrcDir(srcDir, "", rootDir, loadIgnore(rootDir), text);
    return { tree, text: JSON.stringify(text) };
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
