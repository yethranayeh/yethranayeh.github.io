import type { WinampTrack } from "@/stores/winamp.atom";

const youtubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);
const embedHosts = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);
const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const maxStartSeconds = 2 ** 31 - 1;

export function parseYoutubeTimestamp(value: string): number | undefined {
  const timestamp = value.trim().toLowerCase();
  let seconds: number;
  if (/^\d+$/.test(timestamp)) {
    seconds = Number(timestamp);
  } else if (/^\d+(?::[0-5]?\d){1,2}$/.test(timestamp)) {
    seconds = timestamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  } else {
    const units = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(timestamp);
    if (!timestamp || !units) {
      return undefined;
    }
    const [, hours = "0", minutes = "0", remaining = "0"] = units;
    seconds = Number(hours) * 3600 + Number(minutes) * 60 + Number(remaining);
  }
  return Number.isSafeInteger(seconds) && seconds <= maxStartSeconds ? seconds : undefined;
}

export function parseYoutubeTrack(value: string): WinampTrack | undefined {
  const link = value.trim();
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(link);
  let url: URL;
  try {
    url = new URL(hasScheme ? link : `https://${link}`);
  } catch {
    return undefined;
  }

  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password ||
    url.port
  ) {
    return undefined;
  }

  let videoId: string | null | undefined;
  if (url.hostname === "youtu.be") {
    videoId = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  } else if (youtubeHosts.has(url.hostname)) {
    videoId =
      url.pathname === "/watch" || url.pathname === "/watch/"
        ? url.searchParams.get("v")
        : /^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  } else if (embedHosts.has(url.hostname)) {
    videoId = /^\/embed\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  }
  if (!videoId || !videoIdPattern.test(videoId)) {
    return undefined;
  }

  const fragment = new URLSearchParams(url.hash.slice(1));
  const timestamp =
    url.searchParams.get("t") ??
    url.searchParams.get("start") ??
    fragment.get("t") ??
    fragment.get("start");
  return {
    id: `youtube:${videoId}`,
    title: `YouTube · ${videoId}`,
    youtube: { videoId, startSeconds: parseYoutubeTimestamp(timestamp ?? "") ?? 0 },
  };
}
