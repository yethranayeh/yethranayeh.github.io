import type { WinampTrack } from "@/stores/winamp.atom";

const videoId = "2HxvijNqD0Y";
const startSeconds = 85;

export const winampStartup = {
  track: {
    id: `youtube:${videoId}`,
    title: "I Have a Dream",
    artist: "ABAY",
    youtube: { videoId, startSeconds },
  } satisfies WinampTrack,
  startSeconds,
};
