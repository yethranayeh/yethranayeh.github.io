// Turns an engine action or effect into plain site intents. No imports, no side effects.

export interface ClippyActionSpec {
  do?: string | null;
  what?: string | null;
  how?: string | null;
  link?: string | null;
  label?: string | null;
}

export type ClippyIntent =
  | { type: "open-window"; window: string; props?: { initialPath: string } }
  | { type: "open-project"; id: string }
  | { type: "open-blog" }
  | { type: "open-log"; path: string }
  | { type: "open-link"; url: string }
  | { type: "email"; address: string }
  | { type: "language"; lang: string }
  | { type: "leave" }
  | { type: "rain" };

export const CLIPPY_SITE_URL = "https://aktasalper.com/";
export const CLIPPY_LOG_PATH = "C:\\Windows\\clippy.log";

const WINDOW_KEYS = new Set([
  "resume",
  "projects",
  "computer",
  "terminal",
  "experiences",
  "winamp",
  "vigenereCipher",
]);

const PROJECT_IDS = new Set(["zinn", "playertype", "sarmal", "shades-of-space"]);

const WEBSITES: Record<string, string> = {
  zinn: "https://zinn.sh/",
  playertype: "https://playertype.gg/",
  sarmal: "https://sarmal.art",
  "shades-of-space": "https://shadesof.space/",
  benchdown: "https://yethranayeh.github.io/benchdown/",
  steerdown: "https://steerdown.pages.dev",
};

const REPOS: Record<string, string> = {
  zinn: "https://github.com/yethranayeh/zinn",
  sarmal: "https://github.com/yethranayeh/sarmal",
  "shades-of-space": "https://github.com/yethranayeh/daily-space-palette",
  benchdown: "https://github.com/yethranayeh/benchdown",
  "react95-tailwind": "https://github.com/yethranayeh/react95-tailwind",
  steerdown: "https://github.com/yethranayeh/steerdown",
};

const DRIVES: Record<string, string> = { drive_a: "A", drive_c: "C", drive_d: "D" };

function openIntent(what: unknown): ClippyIntent {
  const name = typeof what === "string" ? what : "";
  if (name === "notepad") return { type: "open-log", path: CLIPPY_LOG_PATH };
  if (name === "blog" || name === "latest" || name === "blogger-to-sanity")
    return { type: "open-blog" };
  if (WINDOW_KEYS.has(name)) return { type: "open-window", window: name };
  if (PROJECT_IDS.has(name)) return { type: "open-project", id: name };
  if (DRIVES[name])
    return {
      type: "open-window",
      window: "computer",
      props: { initialPath: DRIVES[name] + ":\\" },
    };
  if (WEBSITES[name]) return { type: "open-link", url: WEBSITES[name] };
  if (REPOS[name]) return { type: "open-link", url: REPOS[name] };
  return { type: "open-link", url: CLIPPY_SITE_URL };
}

/** Maps one resolved engine action to a site intent, or null when it has no target. */
export function mapAction(
  action: ClippyActionSpec | null | undefined,
  { address }: { address?: string | null } = {},
): ClippyIntent | null {
  if (!action || typeof action !== "object") return null;
  switch (action.do) {
    case "open":
      return openIntent(action.what);
    case "link": {
      const name = typeof action.what === "string" ? action.what : "";
      const link =
        typeof action.link === "string" && action.link
          ? action.link
          : REPOS[name] || WEBSITES[name] || "";
      return link ? { type: "open-link", url: link } : null;
    }
    case "email": {
      const mail = typeof address === "string" ? address.trim() : "";
      return mail ? { type: "email", address: mail } : null;
    }
    case "language": {
      const lang = typeof action.what === "string" ? action.what : "";
      return lang ? { type: "language", lang } : null;
    }
    case "leave":
      return { type: "leave" };
    default:
      return null;
  }
}

/** Maps a reply effect to a site intent, or null for an unknown effect. */
export function mapEffect(effect: unknown): ClippyIntent | null {
  if (effect === "rain") return { type: "rain" };
  return null;
}

/** Action and effect intents in the order they are played. */
export function mapIntents(
  action: ClippyActionSpec | null | undefined,
  effect: unknown,
  address?: string | null,
): ClippyIntent[] {
  const out: ClippyIntent[] = [];
  const act = mapAction(action, { address });
  if (act) out.push(act);
  const fx = mapEffect(effect);
  if (fx) out.push(fx);
  return out;
}
