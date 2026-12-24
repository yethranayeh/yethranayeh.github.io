import { useEffect } from "react";
import { useStore } from "jotai";
import { useTranslation } from "react-i18next";

import { desktopWindows } from "@/config/desktop";
import { windows, type WindowKey } from "@/config/windows";
import {
  activeWindowIdAtom,
  activateWindowAtom,
  addWindowAtom,
  closeWindowAtom,
  minimizeWindowAtom,
  windowsAtom,
} from "@/stores/window.atom";

import { registerWebMcpTools, type WebMcpTool } from "./model-context";

const supportedWindows: WindowKey[] = [...desktopWindows, "help", "winampVisualizer"];
const windowIdSchema = {
  type: "object",
  properties: { id: { type: "string", description: "Window ID from list_windows." } },
  required: ["id"],
  additionalProperties: false,
};

function createDesktopTools(
  store: ReturnType<typeof useStore>,
  translate: (key: string) => string,
) {
  function describeWindow(key: WindowKey) {
    const app = windows[key];
    const window = store.get(windowsAtom).find(({ id }) => id === app.id);
    const state = window ? (window.minimized ? "minimized" : "open") : "closed";
    return {
      id: app.id,
      title: translate(app.title),
      state,
      active: store.get(activeWindowIdAtom) === app.id,
      // The Terminal can hold an unsent command or a running one.
      canClose: app.id !== "terminal",
    };
  }

  function windowTool(
    name: string,
    description: string,
    apply: (key: WindowKey, window: ReturnType<typeof describeWindow>) => string | void,
  ): WebMcpTool {
    return {
      name,
      description,
      inputSchema: windowIdSchema,
      execute(input) {
        const id =
          input && typeof input === "object" && "id" in input && typeof input.id === "string"
            ? input.id
            : undefined;
        const key = supportedWindows.find((candidate) => windows[candidate].id === id);
        if (!key) {
          return { ok: false, error: "Use list_windows to find a supported window ID." };
        }

        const error = apply(key, describeWindow(key));
        if (error) {
          return { ok: false, error };
        }
        return { ok: true, window: describeWindow(key) };
      },
    };
  }

  return [
    {
      name: "list_windows",
      description: "List launchable desktop windows with their IDs, open state, and active status.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({ windows: supportedWindows.map(describeWindow) }),
    },
    windowTool("open_window", "Open a desktop window, or restore and focus it.", (key) => {
      store.set(addWindowAtom, key);
    }),
    windowTool("focus_window", "Focus an open window, restoring it if minimized.", (_, window) => {
      if (window.state === "closed") {
        return "Use open_window first.";
      }
      store.set(activateWindowAtom, { windowId: window.id, requestFocus: true });
    }),
    windowTool("minimize_window", "Minimize an open window to the taskbar.", (_, window) => {
      if (window.state === "closed") {
        return "That window is closed.";
      }
      store.set(minimizeWindowAtom, window.id);
    }),
    windowTool("close_window", "Close a window whose canClose field is true.", (_, window) => {
      if (!window.canClose) {
        return "This window can hold unsaved work. Check for drafts before closing it yourself.";
      }
      if (window.state !== "closed" && !store.set(closeWindowAtom, window.id)) {
        return "The window asks the visitor a question before it closes.";
      }
    }),
  ] satisfies WebMcpTool[];
}

export function DesktopWebMcpTools() {
  const store = useStore();
  const { i18n } = useTranslation();

  useEffect(
    () =>
      registerWebMcpTools(
        document,
        createDesktopTools(store, (key) => i18n.t(key)),
      ),
    [store, i18n],
  );
  return null;
}
