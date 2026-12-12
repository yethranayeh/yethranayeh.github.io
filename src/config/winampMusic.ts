import type { WinampTrack } from "@/stores/winamp.atom";

const albumPath = "Brakhage/Invitation_to_an_Emergency_Deluxe_edition";

export const brakhageTrack = {
  id: "fma:brakhage-no-coincidence-instrumental",
  title: "No Coincidence (Instrumental)",
  artist: "Brakhage",
  album: "Invitation to an Emergency (Deluxe edition)",
  assetUrl:
    "https://res.cloudinary.com/drwbqceye/video/upload/v1797078487/Brakhage_-_No_Coincidence_Instrumental_-_128_kbps_y1ejic.mp3",
  duration: 162.899592,
  kbps: 128,
  khz: 44.1,
  stereo: true,
} satisfies WinampTrack;

export const brakhageCredit = {
  sourceUrl: `https://freemusicarchive.org/music/${albumPath}/No_Coincidence_instru/`,
  licenseUrl: "https://creativecommons.org/licenses/by-nc-nd/4.0/",
};
