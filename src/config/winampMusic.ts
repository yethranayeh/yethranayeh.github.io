import type { WinampTrack } from "@/stores/winamp.atom";

const albumPath = "Brakhage/Invitation_to_an_Emergency_Deluxe_edition";

export const brakhageTrack = {
  id: "fma:brakhage-no-coincidence-instrumental",
  title: "No Coincidence (Instrumental)",
  artist: "Brakhage",
  album: "Invitation to an Emergency (Deluxe edition)",
  assetUrl: `https://files.freemusicarchive.org/storage-freemusicarchive-org/music/no_curator/${albumPath}/Brakhage_-_10_-_No_Coincidence_Instrumental.mp3`,
  duration: 162.7596,
  kbps: 320,
  khz: 44.1,
  stereo: true,
} satisfies WinampTrack;

export const brakhageCredit = {
  sourceUrl: `https://freemusicarchive.org/music/${albumPath}/No_Coincidence_instru/`,
  licenseUrl: "https://creativecommons.org/licenses/by-nc-nd/4.0/",
};
