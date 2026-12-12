import type { WinampTrack } from "@/stores/winamp.atom";

export const abayYoutubeVideoId = "2HxvijNqD0Y";
export const abayYoutubeThumbnail = `https://i.ytimg.com/vi/${abayYoutubeVideoId}/sddefault.jpg`;
const startSeconds = 96;

export const winampStartup = {
  track: {
    id: `youtube:${abayYoutubeVideoId}`,
    title: "I Have a Dream",
    artist: "ABAY",
    duration: 303,
    youtube: { videoId: abayYoutubeVideoId, startSeconds },
  } satisfies WinampTrack,
  startSeconds,
};
