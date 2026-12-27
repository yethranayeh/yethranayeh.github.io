import { flushSync } from "react-dom";

import type { WebMcpTool } from "@/features/WebMcp/model-context";
import { useWebMcpTools } from "@/features/WebMcp/useWebMcpTools";

import { favoritesPages } from "./favorites";
import { pageKey, pageUrl } from "./pages";
import type { Navigator } from "./useNavigator";

type Props = { nav: Navigator; title: string };

const bookmarks = favoritesPages.map(({ label, page }) => ({
  id: pageKey(page),
  title: label,
  url: pageUrl(page),
  page,
}));

function describeBrowser({ nav, title }: Props) {
  return {
    current: { id: pageKey(nav.page), title, url: nav.url },
    status: nav.status,
    canBack: nav.canBack,
    canForward: nav.canForward,
  };
}

function createExplorerTools(getState: () => Props): WebMcpTool[] {
  return [
    {
      name: "explorer_bookmarks",
      description:
        "List Internet Explorer Favorites and report the current page and history availability.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({
        ...describeBrowser(getState()),
        bookmarks: bookmarks.map(({ id, title, url }) => ({ id, title, url })),
      }),
    },
    {
      name: "explorer_open",
      description: "Open a page in the Internet Explorer window by ID from explorer_bookmarks.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string", enum: bookmarks.map(({ id }) => id) } },
        required: ["id"],
        additionalProperties: false,
      },
      execute(input) {
        const id = input && typeof input === "object" && "id" in input ? input.id : undefined;
        const bookmark = bookmarks.find((entry) => entry.id === id);
        if (!bookmark) {
          return { ok: false, error: "Select a bookmark ID from explorer_bookmarks." };
        }

        const { nav } = getState();
        // Commit navigation so the result and the next call see the same history entry.
        flushSync(() => nav.navigate(bookmark.page));
        return { ok: true, ...describeBrowser(getState()) };
      },
    },
    {
      name: "explorer_history",
      description: "Go back, forward, or home in Internet Explorer.",
      inputSchema: {
        type: "object",
        properties: { action: { type: "string", enum: ["back", "forward", "home"] } },
        required: ["action"],
        additionalProperties: false,
      },
      execute(input) {
        const action =
          input && typeof input === "object" && "action" in input ? input.action : undefined;
        if (action !== "back" && action !== "forward" && action !== "home") {
          return { ok: false, error: "Choose back, forward, or home." };
        }

        const { nav } = getState();
        if ((action === "back" && !nav.canBack) || (action === "forward" && !nav.canForward)) {
          return { ok: false, error: "There is no history entry in that direction." };
        }

        flushSync(nav[action]);
        return { ok: true, ...describeBrowser(getState()) };
      },
    },
  ];
}

export function ExplorerWebMcpTools(props: Props) {
  useWebMcpTools(props, createExplorerTools);
  return null;
}
