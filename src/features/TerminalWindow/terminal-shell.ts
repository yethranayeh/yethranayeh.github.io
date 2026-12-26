import type { Bash, BashOptions, BuiltinRequest, CustomBuiltin } from "@everruns/bashkit-wasm";
import type { ShellContext } from "./shell";
import { parseExtension } from "./zinn-extensions";
import { zinnCommand } from "../../../proofs/zinn-shell-bridge/commands-adapter.js";
import type { InvocationContext } from "./zinn-client";
import { VisitorWorkspace, workspacePath, textContent } from "../VisitorWorkspace/workspace";
import { splash } from "./splash";
import { projects, projectsFolderPath } from "../../config/projects";
import content from "../../i18n/en/content.json";
import { parseExplorerPath } from "../../utils/explorerPaths";

const home = "/home/guest";

const commandHelp =
  [
    "SHELL",
    "  pwd, cd, ls, cat, mkdir, touch, cp, mv, rm",
    "  echo, printf, grep, sort, head, tail, wc, find, date, whoami",
    "  Variables, quoting, pipes, redirection and scripts are supported.",
    "",
    "INSTALLED COMMANDS",
    "  zinn                  Task board and task commands",
    "  zinn --help           Released Zinn command reference",
    "  zinn -v               Released CLI version (0.44.0)",
    "  zinn task list PLAY   Explore your sample board",
    "  zinn reset --yes      Reset the sample board (browser extension)",
    "  zinn export [file]    Export a backup (browser extension)",
    "  zinn import <file>    Import a backup (browser extension)",
    "  about / projects      About this portfolio",
    "  splash                Show the startup screen",
    "  open <app|file>       Open an app, file or folder (keyboard, A:/notes, C:/Windows, D:/features)",
    "  download <file>       Save a virtual file to your computer",
    "  history               Show this session's command history",
    "  clear / exit          Clear the screen or close Terminal",
    "",
    "File > Upload file copies a file into /home/guest.",
    "File > View transcript or Save transcript opens or saves this session's output.",
    "Up/Down: history  |  Tab: complete commands and paths  |  Ctrl+L: clear  |  Ctrl+C: cancel",
    "Escape: leave editing for the menu  |  Shift+PageUp/PageDown: scrollback",
    "",
    "This shell runs in your browser with its own virtual files.",
    "My Computer shows /home/guest as drive A:, the site's own files as drive C: and the read-only",
    "source as drive D:. Its File menu has Copy disk and Format on A:.",
  ].join("\n") + "\n";

export class TerminalShell {
  private readonly bash: Bash;
  private context: ShellContext | undefined;
  private clearRequested = false;
  private exitRequested = false;
  private notices: string[] = [];
  private cancelled = false;
  private completed: string[] = [];
  private invocations = new Set<Promise<unknown>>();
  private resetGeneration: number;

  constructor(
    BashConstructor: new (options?: BashOptions) => Bash,
    readonly workspace = new VisitorWorkspace(),
  ) {
    this.resetGeneration = workspace.resetGeneration;
    const customBuiltins: Record<string, CustomBuiltin> = {
      cp: (request) => this.copyMove(request, false),
      mv: (request) => this.copyMove(request, true),
      // BashKit's host adapter cannot set timestamps. Keep file creation useful.
      touch: ({ argv, cwd }) => {
        let create = true;
        let options = true;
        const paths: string[] = [];
        for (const arg of argv) {
          if (options && arg === "--") options = false;
          else if (options && arg === "-c") create = false;
          else if (options && arg.startsWith("-"))
            throw new Error("Usage: touch [-c] [--] <file>... (timestamps are not supported)");
          else paths.push(workspacePath(arg, cwd));
        }
        if (!paths.length) throw new Error("Usage: touch [-c] [--] <file>...");
        for (const path of paths)
          if (create && !this.workspace.exists(path)) this.workspace.write(path, new Uint8Array());
        return "";
      },
      help: () => commandHelp,
      about: () =>
        "Alper Halil\nSoftware developer working with TypeScript, React, and a little nostalgia.\nTry projects or open resume.\n",
      projects: () => {
        const { columns } = this.requireContext();
        const width = Math.max(
          20,
          ((typeof columns === "function" ? columns() : columns) ?? 80) - 3,
        );
        // Breaks between words, where the screen would break within them.
        const lines = new RegExp(`(.{1,${width}})(?: +|$)`, "g");
        const list = projects.map(
          ({ name, teaser }) =>
            `${name}\n${content["project-teasers"][teaser].replace(lines, "  $1\n")}`,
        );
        return `${list.join("")}\nUse open projects to browse, or zinn to run Zinn.\nThe shortcuts are in ${projectsFolderPath}.\n`;
      },
      splash: () => splash,
      open: ({ argv, cwd }) => {
        if (argv.length !== 1) throw new Error("Usage: open <app|file>");
        const place = parseExplorerPath(argv[0]);
        if (place?.kind === "drive") {
          if (place.drive === "A") {
            // Match workspace entries case-insensitively and keep their canonical names.
            if (place.path !== home && !place.path.startsWith(`${home}/`))
              throw new Error(`Cannot find ${argv[0]}`);
            let current = home;
            let kind: "dir" | "file" = "dir";
            const segments =
              place.path === home ? [] : place.path.slice(home.length + 1).split("/");
            for (const segment of segments) {
              if (kind !== "dir") throw new Error(`Cannot find ${argv[0]}`);
              const entry = this.workspace
                .readDir(current)
                .find((item) => item.name.toLowerCase() === segment.toLowerCase());
              if (!entry) throw new Error(`Cannot find ${argv[0]}`);
              current = `${current}/${entry.name}`;
              kind = entry.type === "dir" ? "dir" : "file";
            }
            const { openFile, openFolder } = this.requireContext();
            const openPath = kind === "dir" ? openFolder : openFile;
            if (!openPath) throw new Error("File opening is unavailable.");
            if (kind === "file") {
              // Throws for a file that is not text, so the reason shows here instead of an empty Notepad.
              textContent(this.workspace.read(current));
            }
            openPath(current);
            return "";
          }
          if (place.drive === "D") {
            const { openSource } = this.requireContext();
            if (!openSource) throw new Error("File opening is unavailable.");
            openSource(place.path);
            return "";
          }
          if (place.drive === "C") {
            const { openCDrive } = this.requireContext();
            if (!openCDrive) throw new Error("File opening is unavailable.");
            openCDrive(place.path);
            return "";
          }
        }
        const path = workspacePath(argv[0], cwd);
        if (this.workspace.exists(path)) {
          const isFolder = this.workspace.stat(path).type === "dir";
          const { openFile, openFolder } = this.requireContext();
          const openPath = isFolder ? openFolder : openFile;
          if (!openPath) throw new Error("File opening is unavailable.");
          if (!isFolder) {
            // Throws for a file that is not text, so the reason shows here instead of an empty Notepad.
            textContent(this.workspace.read(path));
          }
          openPath(path);
        } else if (!this.requireContext().open(argv[0].toLowerCase()))
          throw new Error(
            "Usage: open <file>, a path on A:, C: or D:, or open projects|resume|apps|media|computer|terminal|keyboard",
          );
        return "";
      },
      download: ({ argv, cwd }) => {
        if (argv.length !== 1) throw new Error("Usage: download <file>");
        const path = workspacePath(argv[0], cwd);
        this.requireContext().download(path.split("/").pop()!, this.workspace.read(path));
        return `Downloaded ${path}\n`;
      },
      history: () =>
        this.requireContext()
          .history.map((line, index) => `${index + 1}  ${line}`)
          .join("\n") + "\n",
      clear: () => {
        this.clearRequested = true;
        return "";
      },
      cls: () => {
        this.clearRequested = true;
        return "";
      },
      exit: () => {
        this.exitRequested = true;
        return "";
      },
    };
    this.bash = new BashConstructor({
      profile: "interactive",
      username: "guest",
      hostname: "portfolio",
      cwd: home,
      env: { HOME: home, USER: "guest", TERM: "xterm-256color" },
      maxCommands: 5000,
      maxLoopIterations: 5000,
      timeoutMs: 5000,
      maxMemory: 32 * 1024 * 1024,
      customBuiltins,
      commands: {
        zinn: (ctx) =>
          zinnCommand(
            (args: string[], presentation: InvocationContext) => {
              const invocation = this.zinn(args, presentation);
              this.invocations.add(invocation);
              void invocation.finally(() => this.invocations.delete(invocation)).catch(() => {});
              return invocation;
            },
            {
              columns: () => {
                const columns = this.requireContext().columns;
                return typeof columns === "function" ? columns() : (columns ?? 80);
              },
            },
          )(ctx),
      },
      fs: workspace,
    });
  }

  private requireContext() {
    if (!this.context) throw new Error("No shell command is running.");
    return this.context;
  }

  // BashKit's host adapter only copies files. Handle folder trees through the shared drive.
  private copyMove({ argv, cwd }: BuiltinRequest, move: boolean) {
    const name = move ? "mv" : "cp";
    const paths: string[] = [];
    let options = true,
      recursive = false,
      noClobber = false,
      verbose = false;
    for (const arg of argv) {
      if (options && arg === "--") options = false;
      else if (options && arg.startsWith("-")) {
        const flags = arg === "--recursive" && !move ? "r" : arg.slice(1);
        for (const flag of flags) {
          if (!move && (flag === "r" || flag === "R")) recursive = true;
          else if (flag === "n") noClobber = true;
          else if (flag === "v") verbose = true;
          else if (flag !== "f")
            throw new Error(
              `Usage: ${name} ${move ? "[-fnv]" : "[-rRfnv]"} [--] <source>... <destination>`,
            );
        }
      } else paths.push(workspacePath(arg, cwd));
    }
    if (paths.length < 2) throw new Error(`Usage: ${name} <source>... <destination>`);
    const destination = paths.pop()!;
    const directory =
      this.workspace.exists(destination) && this.workspace.stat(destination).type === "dir";
    if (paths.length > 1 && !directory)
      throw new Error("Multiple sources need a destination folder.");
    let output = "";
    for (const source of paths) {
      const target = directory ? `${destination}/${source.split("/").pop()}` : destination;
      if (!move && !recursive && this.workspace.stat(source).type === "dir")
        throw new Error("Use cp -r to copy a folder.");
      if (noClobber && this.workspace.exists(target)) continue;
      if (move) this.workspace.rename(source, target);
      else this.workspace.copy(source, target);
      if (verbose) output += `${source} -> ${target}\n`;
    }
    return output;
  }

  private async zinn(argv: string[], context: InvocationContext) {
    try {
      const extension = parseExtension(argv);
      let bytes: Uint8Array | undefined;
      const path =
        extension && !extension.help && extension.file
          ? workspacePath(extension.file, context.cwd)
          : undefined;
      if (extension?.name === "import" && !extension.help) bytes = this.workspace.read(path!);
      const projection = [
        { path: "/home", directory: true },
        { path: home, directory: true },
        ...this.workspace.files().map((entry) => {
          const path = `${home}/${entry.path.replace(/\/$/, "")}`;
          if (entry.path.endsWith("/")) return { path, directory: true };
          try {
            return { path, text: textContent(entry.bytes) };
          } catch (error) {
            return { path, error: error instanceof Error ? error.message : "Unreadable text file" };
          }
        }),
      ];
      const result = await this.requireContext().zinn(argv, bytes, { ...context, projection });
      this.notices.push(...(result.notices ?? []));
      this.completed.push(
        `Zinn finished with status ${result.status}${result.persistence ? ` (${result.persistence === "saved" ? "saved in this browser" : "session-only"})` : ""}.`,
      );
      if (extension?.name === "export" && !extension.help && result.status === 0) {
        if (!result.bytes) throw new Error("Zinn couldn't export the board.");
        const target = path ?? workspacePath("zinn-playground.sqlite", context.cwd);
        this.workspace.write(target, result.bytes);
        return {
          ...result,
          stdout: `Exported ${target}\nUse download ${JSON.stringify(target)} to keep a copy.\n`,
        };
      }
      return result;
    } catch (error) {
      return {
        stdout: "",
        stderr: `${error instanceof Error ? error.message : "Zinn failed"}\n`,
        status: 1,
      };
    }
  }

  async execute(command: string, context: ShellContext) {
    if (this.context) throw new Error("Wait for the current command to finish.");
    if (command.length > 8000) throw new Error("Keep commands under 8,000 characters.");
    this.context = context;
    this.notices = [];
    this.cancelled = false;
    this.completed = [];
    this.clearRequested = false;
    this.exitRequested = false;
    this.bash.clearCancel();
    try {
      const result = await this.workspace.run(() => {
        if (this.resetGeneration !== this.workspace.resetGeneration) {
          this.bash.reset();
          this.resetGeneration = this.workspace.resetGeneration;
        }
        return (async () => {
          try {
            return await this.bash.execute(command);
          } catch (error) {
            if (
              !this.cancelled ||
              !(error instanceof Error) ||
              error.message !== "execution cancelled"
            )
              throw error;
            await Promise.allSettled([...this.invocations]);
            this.notices.push(
              "Shell cancelled. Already-started Zinn commands finished before returning to the prompt.",
              ...this.completed,
            );
            return { stdout: "", stderr: "", exitCode: 130 };
          } finally {
            await Promise.allSettled([...this.invocations]);
          }
        })();
      });
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        notices: [
          ...new Set([
            ...this.notices,
            ...(this.workspace.persistence === "session"
              ? ["Visitor files are session-only. Use Copy disk in My Computer before leaving."]
              : []),
          ]),
        ],
        exitCode: result.exitCode,
        clear: this.clearRequested,
        exit: this.exitRequested,
      };
    } finally {
      this.context = undefined;
    }
  }

  upload(name: string, bytes: Uint8Array) {
    if (this.context) throw new Error("Wait for the current command to finish.");
    if (bytes.length > 5 * 1024 * 1024) throw new Error("Choose a file smaller than 5 MB.");
    return this.workspace.upload(name, bytes);
  }

  async completionDirectory(path: string) {
    if (this.context) return [];
    // BashKit 0.20.3 has no cwd getter. Its public read-only commit API captures
    // cwd without running pwd, user functions, substitutions or completion scripts.
    // Objects have a compression byte, then raw DEFLATE containing a type byte and JSON.
    const snapshot = this.bash.commit({ excludeFilesystem: true, excludeFunctions: true });
    const readObject = async (id: string) => {
      const bytes = snapshot.objects[id];
      if (!bytes || bytes[0] !== 1) throw new Error("Shell completion state is unavailable.");
      const stream = new Blob([bytes.slice(1)])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      const decoded = new Uint8Array(await new Response(stream).arrayBuffer());
      return JSON.parse(new TextDecoder().decode(decoded.slice(1)));
    };
    const commit = await readObject(snapshot.id);
    const state = await readObject(commit.shell);
    const cwd = this.resetGeneration === this.workspace.resetGeneration ? state.cwd : home;
    if (typeof cwd !== "string") return [];
    return this.workspace.readDir(workspacePath(path, cwd)).map((entry) => ({
      name: entry.name,
      directory: entry.type === "dir",
    }));
  }

  cancel() {
    this.cancelled = true;
    this.bash.cancel();
  }
}
