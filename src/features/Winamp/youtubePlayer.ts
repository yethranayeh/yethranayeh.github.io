// Official IFrame Player API: https://developers.google.com/youtube/iframe_api_reference

const apiScriptUrl = "https://www.youtube.com/iframe_api";
const loadTimeoutMs = 12_000;

const playerStates = {
  [-1]: "unstarted",
  0: "ended",
  1: "playing",
  2: "paused",
  3: "buffering",
  5: "cued",
} as const;

export type YoutubePlayerState = (typeof playerStates)[keyof typeof playerStates];
export type YoutubePlayerError = "unavailable" | "notEmbeddable" | "loadFailed" | "invalid";

export interface YoutubePlayer {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  getTitle(): string | undefined;
}

interface YoutubePlayerOptions {
  videoId: string;
  startSeconds: number;
  title: string;
  onReady(player: YoutubePlayer): void;
  onStateChange(state: YoutubePlayerState): void;
  onError(reason: YoutubePlayerError): void;
  onAutoplayBlocked(): void;
}

interface IFramePlayer {
  playVideo(): void;
  pauseVideo(): void;
  cueVideoById(video: { videoId: string; startSeconds: number }): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  getVideoData?(): { title?: string };
  destroy(): void;
}

interface PlayerEvent {
  target: IFramePlayer;
}

interface YoutubeApi {
  Player: new (
    element: HTMLIFrameElement,
    options: {
      events: {
        onReady(event: PlayerEvent): void;
        onStateChange(event: PlayerEvent & { data: number }): void;
        onError(event: PlayerEvent & { data: number }): void;
        onAutoplayBlocked(): void;
      };
    },
  ) => IFramePlayer;
}

type YoutubeWindow = Window & {
  YT?: YoutubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let apiPending: Promise<YoutubeApi> | undefined;

function loadYoutubeApi(): Promise<YoutubeApi> {
  const page = window as YoutubeWindow;
  if (typeof page.YT?.Player === "function") {
    return Promise.resolve(page.YT);
  }
  if (apiPending) {
    return apiPending;
  }

  apiPending = new Promise<YoutubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = page.onYouTubeIframeAPIReady;
    script.async = true;
    script.src = apiScriptUrl;

    function finish() {
      window.clearTimeout(timeout);
      script.removeEventListener("error", fail);
      if (page.onYouTubeIframeAPIReady === ready) {
        page.onYouTubeIframeAPIReady = previous;
      }
    }

    function fail() {
      finish();
      script.remove();
      reject(new Error("YouTube IFrame Player API unavailable"));
    }

    function ready() {
      if (typeof page.YT?.Player === "function") {
        finish();
        resolve(page.YT);
      }
      previous?.();
    }

    const timeout = window.setTimeout(fail, loadTimeoutMs);
    script.addEventListener("error", fail);
    page.onYouTubeIframeAPIReady = ready;
    document.head.append(script);
  }).catch((error: unknown) => {
    apiPending = undefined;
    throw error;
  });

  return apiPending;
}

function normalizeSeconds(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
}

function getError(code: number): YoutubePlayerError {
  if (code === 2) {
    return "invalid";
  }
  if (code === 100 || code === 5) {
    return "unavailable";
  }
  if (code === 101 || code === 150) {
    return "notEmbeddable";
  }
  return "loadFailed";
}

export function youtubeWatchUrl(videoId: string): string {
  const url = new URL("https://www.youtube.com/watch");
  url.searchParams.set("v", videoId);
  return url.href;
}

function createFrame(videoId: string, startSeconds: number, title: string) {
  const url = new URL(`https://www.youtube.com/embed/${videoId}`);
  url.search = new URLSearchParams({
    autoplay: "0",
    controls: "0",
    enablejsapi: "1",
    origin: window.location.origin,
    playsinline: "1",
    rel: "0",
    ...(startSeconds > 0 && { start: String(Math.floor(startSeconds)) }),
  }).toString();

  const iframe = document.createElement("iframe");
  iframe.className = "winamp-youtube-iframe";
  iframe.title = title;
  iframe.width = "100%";
  iframe.height = "100%";
  iframe.style.display = "block";
  iframe.style.border = "0";
  iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.src = url.href;
  return iframe;
}

export function mountYoutubePlayer(host: HTMLElement, options: YoutubePlayerOptions): () => void {
  const { videoId, title } = options;
  let startingPosition: number | undefined = normalizeSeconds(options.startSeconds);
  let state: YoutubePlayerState = "unstarted";
  let playbackRequested = false;
  let iframe: HTMLIFrameElement | undefined;
  let player: IFramePlayer | undefined;
  let readyTimeout: number | undefined;
  let disposed = false;
  let failed = false;

  function isActive() {
    return !disposed && !failed;
  }

  function cleanup() {
    window.clearTimeout(readyTimeout);
    const activePlayer = player;
    const activeFrame = iframe;
    player = undefined;
    iframe = undefined;
    try {
      activePlayer?.destroy();
    } catch {
      // The iframe still needs removing if the API was only partially loaded.
    } finally {
      activeFrame?.remove();
    }
  }

  function fail(reason: YoutubePlayerError) {
    if (!isActive()) {
      return;
    }
    failed = true;
    cleanup();
    options.onError(reason);
  }

  function onReady({ target }: PlayerEvent) {
    if (!isActive()) {
      return;
    }
    player = target;
    window.clearTimeout(readyTimeout);

    options.onReady({
      play() {
        if (isActive()) {
          playbackRequested = true;
          target.playVideo();
        }
      },
      pause() {
        if (isActive()) {
          playbackRequested = false;
          target.pauseVideo();
        }
      },
      seek(seconds) {
        if (!isActive()) {
          return;
        }
        const startSeconds = normalizeSeconds(seconds);
        if (state === "paused" || playbackRequested) {
          startingPosition = undefined;
          target.seekTo(startSeconds, true);
        } else {
          // seekTo starts playback from a cued video. Re-cue to scrub before playback.
          startingPosition = startSeconds;
          target.cueVideoById({ videoId, startSeconds });
        }
      },
      getCurrentTime() {
        return isActive() ? (startingPosition ?? normalizeSeconds(target.getCurrentTime())) : 0;
      },
      getDuration() {
        return isActive() ? normalizeSeconds(target.getDuration()) : 0;
      },
      setVolume(volume) {
        if (isActive()) {
          target.setVolume(Math.min(100, Math.round(normalizeSeconds(volume))));
        }
      },
      setMuted(muted) {
        if (isActive()) {
          if (muted) {
            target.mute();
          } else {
            target.unMute();
          }
        }
      },
      getTitle() {
        // Some players expose video metadata. Keep the provided title as a fallback.
        if (!isActive()) {
          return undefined;
        }
        try {
          const title = target.getVideoData?.()?.title;
          return typeof title === "string" ? title.trim() || undefined : undefined;
        } catch {
          return undefined;
        }
      },
    });
  }

  async function connect() {
    if (!/^[\w-]{11}$/.test(videoId)) {
      fail("invalid");
      return;
    }

    try {
      const api = await loadYoutubeApi();
      if (!isActive()) {
        return;
      }
      iframe = createFrame(videoId, startingPosition ?? 0, title);
      host.append(iframe);
      readyTimeout = window.setTimeout(() => fail("loadFailed"), loadTimeoutMs);
      player = new api.Player(iframe, {
        events: {
          onReady,
          onStateChange({ data }) {
            const nextState = playerStates[data as keyof typeof playerStates];
            if (!isActive() || !nextState) {
              return;
            }
            state = nextState;
            if (state === "playing") {
              startingPosition = undefined;
              playbackRequested = true;
            } else if (state === "paused" || state === "ended") {
              playbackRequested = false;
            }
            options.onStateChange(state);
          },
          onError({ data }) {
            fail(getError(data));
          },
          onAutoplayBlocked() {
            if (isActive()) {
              playbackRequested = false;
              options.onAutoplayBlocked();
            }
          },
        },
      });
    } catch {
      fail("loadFailed");
    }
  }

  void connect();

  return () => {
    if (!disposed) {
      disposed = true;
      cleanup();
    }
  };
}
