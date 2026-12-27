import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer as createNetServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const answersDir = path.join(root, "src/features/Clippy/answers");
const loaderFile = path.join(answersDir, "loader.ts");
const firstPartFiles = [
  path.join(answersDir, "engine.ts"),
  path.join(answersDir, "data/core.ts"),
  path.join(answersDir, "data/language.en.ts"),
];
const secondPartFile = path.join(answersDir, "data/more.en.ts");
const partFiles = [...firstPartFiles, secondPartFile];
const otherLanguageFiles = [
  path.join(answersDir, "data/language.de.ts"),
  path.join(answersDir, "data/language.tr.ts"),
  path.join(answersDir, "data/more.de.ts"),
  path.join(answersDir, "data/more.tr.ts"),
];

const EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];
const SPECIFIER_PATTERNS = [
  /^[ \t]*import\s+(?!type\b)(?:[^;"']|"[^"]*"|'[^']*')*?\bfrom\s*["']([^"']+)["']/gm,
  /^[ \t]*export\s+(?!type\b)(?:[^;"']|"[^"]*"|'[^']*')*?\bfrom\s*["']([^"']+)["']/gm,
  /^[ \t]*import\s+["']([^"']+)["']/gm,
];

function staticSpecifiers(source) {
  const found = [];
  for (const pattern of SPECIFIER_PATTERNS) {
    for (const match of source.matchAll(pattern)) found.push(match[1]);
  }
  return found;
}

function resolveImport(fromFile, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(root, "src", specifier.slice(2));
  else if (specifier.startsWith("./") || specifier.startsWith("../"))
    base = path.resolve(path.dirname(fromFile), specifier);
  else return null;
  const extension = path.extname(base);
  if (extension === ".scss" || extension === ".css") return null;
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const suffix of EXTENSIONS) {
    if (fs.existsSync(base + suffix)) return base + suffix;
  }
  for (const suffix of EXTENSIONS) {
    const index = path.join(base, "index" + suffix);
    if (fs.existsSync(index)) return index;
  }
  return null;
}

function staticGraph(entry) {
  const visited = new Map();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    visited.set(file, source);
    for (const specifier of staticSpecifiers(source)) {
      const next = resolveImport(file, specifier);
      if (next && !visited.has(next)) queue.push(next);
    }
  }
  return visited;
}

test("the static entry graph does not reach the engine or the answer data", () => {
  const graph = staticGraph(path.join(root, "src/layout/MainLayout.tsx"));
  assert.ok(graph.has(loaderFile), "MainLayout reaches the answers loader");
  for (const file of [...partFiles, ...otherLanguageFiles]) {
    assert.ok(!graph.has(file), `${path.relative(root, file)} is imported statically`);
  }
});

test("the loader reaches engine and data only through dynamic imports", () => {
  const source = fs.readFileSync(loaderFile, "utf8");
  for (const target of [
    "./engine",
    "./data/core",
    "./data/language.en",
    "./data/language.de",
    "./data/language.tr",
    "./data/more.en",
    "./data/more.de",
    "./data/more.tr",
  ]) {
    assert.ok(source.includes(`import("${target}")`), `loader dynamically imports ${target}`);
  }
  for (const specifier of staticSpecifiers(source)) {
    const resolved = resolveImport(loaderFile, specifier);
    assert.ok(
      !resolved || (!partFiles.includes(resolved) && !otherLanguageFiles.includes(resolved)),
      `loader statically imports ${specifier}`,
    );
  }
});

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  ];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const name of ["google-chrome", "chromium", "chromium-browser"]) {
      candidates.push(path.join(dir, name));
    }
  }
  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) ?? null;
}

function isPartUrl(url) {
  let pathname;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  return (
    pathname.endsWith("/src/features/Clippy/answers/engine.ts") ||
    pathname.includes("/answers/data/")
  );
}

function requestedPart(url) {
  try {
    const pathname = new URL(url).pathname;
    const marker = "/answers/";
    const at = pathname.indexOf(marker);
    return at < 0 ? null : "answers/" + pathname.slice(at + marker.length);
  } catch {
    return null;
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function until(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${label}`);
    await sleep(100);
  }
}

function launchChrome(chromePath, userDataDir) {
  const child = spawn(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Chrome did not publish a DevTools port"));
    }, 20000);
    child.stderr.on("data", (chunk) => {
      if (settled) return;
      output += chunk;
      const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (!match) return;
      settled = true;
      clearTimeout(timer);
      resolve({ child, port: Number(match[1]) });
    });
    child.on("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Chrome exited before opening a DevTools port (${code})`));
    });
  });
}

function connectCdp(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    let nextId = 0;
    const pending = new Map();
    const listeners = new Map();
    const openTimer = setTimeout(() => {
      socket.close();
      reject(new Error("DevTools socket did not open"));
    }, 15000);
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== undefined) {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        clearTimeout(entry.timer);
        if (message.error) entry.reject(new Error(message.error.message));
        else entry.resolve(message.result);
        return;
      }
      for (const listener of listeners.get(message.method) ?? []) listener(message.params);
    });
    function send(method, params = {}, stepMs = 15000) {
      return new Promise((res, rej) => {
        const id = ++nextId;
        const timer = setTimeout(() => {
          pending.delete(id);
          rej(new Error(`${method} timed out`));
        }, stepMs);
        pending.set(id, { resolve: res, reject: rej, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    function on(method, listener) {
      const list = listeners.get(method) ?? [];
      list.push(listener);
      listeners.set(method, list);
      return () => {
        const current = listeners.get(method) ?? [];
        const at = current.indexOf(listener);
        if (at >= 0) current.splice(at, 1);
      };
    }
    function once(method, timeoutMs) {
      return new Promise((res, rej) => {
        const off = on(method, (params) => {
          clearTimeout(timer);
          off();
          res(params);
        });
        const timer = setTimeout(() => {
          off();
          rej(new Error(`${method} event timed out`));
        }, timeoutMs);
      });
    }
    socket.addEventListener("open", () => {
      clearTimeout(openTimer);
      resolve({ send, on, once, close: () => socket.close() });
    });
    socket.addEventListener("error", () => {
      clearTimeout(openTimer);
      reject(new Error("DevTools socket failed"));
    });
  });
}

async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? "Evaluation failed");
  }
  return result.result.value;
}

const chromePath = findChrome();

test(
  "answer parts load only when the field gets the focus",
  { skip: chromePath ? false : "No Chrome executable found" },
  async () => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "clippy-chrome-"));
    const actions = JSON.parse(
      fs.readFileSync(path.join(root, "src/i18n/en/clippy.json"), "utf8"),
    ).actions;
    const placeholder = actions.ask;
    let server;
    let chrome;
    let cdp;
    try {
      const port = await freePort();
      server = await createServer({
        root,
        logLevel: "silent",
        appType: "spa",
        server: { host: "127.0.0.1", port, strictPort: false },
      });
      await server.listen();
      const baseUrl = server.resolvedUrls?.local?.[0];
      assert.ok(baseUrl, "the dev server reports a url");

      const launched = await launchChrome(chromePath, userDataDir);
      chrome = launched.child;
      const targets = await (await fetch(`http://127.0.0.1:${launched.port}/json/list`)).json();
      const target = targets.find((entry) => entry.type === "page");
      assert.ok(target?.webSocketDebuggerUrl, "Chrome exposes a page target");
      cdp = await connectCdp(target.webSocketDebuggerUrl);

      const requests = [];
      cdp.on("Network.requestWillBeSent", (params) => requests.push(params.request.url));
      await cdp.send("Network.enable");
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });

      const loaded = cdp.once("Page.loadEventFired", 30000);
      await cdp.send("Page.navigate", { url: baseUrl });
      await loaded;

      await until(
        async () => {
          const loggedOut = await evaluate(cdp, `localStorage.getItem("logged-out") === "true"`);
          assert.ok(!loggedOut, "the site shows the desktop, not the login screen");
          return evaluate(cdp, `!!document.querySelector('canvas[title="Clippy"]')`);
        },
        30000,
        "Clippy on the desktop",
      );

      assert.deepEqual(
        requests.filter(isPartUrl),
        [],
        "hook up: no answer file loads before the click",
      );

      const field = `[...document.querySelectorAll("input")].find((input) => input.placeholder === ${JSON.stringify(placeholder)})`;
      const deadline = Date.now() + 20000;
      for (;;) {
        if (await evaluate(cdp, `!!(${field})`)) break;
        const bubble = await evaluate(
          cdp,
          `!!document.querySelector('[data-desktop-dance-protect] [role="status"]')`,
        );
        if (bubble) {
          await evaluate(
            cdp,
            `(() => {
              const button = [...document.querySelectorAll('[data-desktop-dance-protect] button')].find(
                (entry) => entry.textContent.trim() === ${JSON.stringify(actions.dismiss)},
              );
              if (button) button.click();
            })()`,
          );
        } else {
          await evaluate(cdp, `document.querySelector('canvas[title="Clippy"]').click()`);
        }
        await sleep(400);
        if (Date.now() >= deadline) throw new Error("Timed out waiting for the text field");
      }
      assert.deepEqual(
        requests.filter(isPartUrl),
        [],
        "the click remark shows the field without loading an answer file",
      );

      await evaluate(cdp, `${field}.focus()`);
      await until(
        async () => {
          const seen = requests.map(requestedPart).filter(Boolean);
          return partFiles.every((file) =>
            seen.includes("answers/" + path.relative(answersDir, file).split(path.sep).join("/")),
          );
        },
        15000,
        "the answer parts after the focus",
      );

      const parts = requests.map(requestedPart).filter(Boolean);
      const secondIndex = parts.indexOf("answers/data/more.en.ts");
      const shortNames = firstPartFiles.map(
        (file) => "answers/" + path.relative(answersDir, file).split(path.sep).join("/"),
      );
      for (const name of shortNames) {
        const at = parts.indexOf(name);
        assert.ok(at >= 0, `${name} is requested`);
        assert.ok(at < secondIndex, `${name} is requested before the second part`);
      }
      for (const file of otherLanguageFiles) {
        const name = "answers/" + path.relative(answersDir, file).split(path.sep).join("/");
        assert.ok(!parts.includes(name), `${name} is not requested`);
      }
    } finally {
      cdp?.close();
      if (chrome && chrome.exitCode === null) {
        const exited = new Promise((resolve) => chrome.once("exit", resolve));
        chrome.kill("SIGKILL");
        await Promise.race([exited, sleep(3000)]);
      }
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      if (server) await server.close();
    }
  },
);
