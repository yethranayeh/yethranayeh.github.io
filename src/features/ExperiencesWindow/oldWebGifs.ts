// Animated banners and buttons from the old web, each with a still first frame for reduced motion.
export interface OldWebGif {
  id: string;
  src: string;
  still: string;
  width: number;
  height: number;
}

const gif = (id: string, width: number, height: number): OldWebGif => ({
  id,
  src: `/old-web/${id}.gif`,
  still: `/old-web/${id}-still.png`,
  width,
  height,
});

export const oldWebGifs = {
  "imac-ad": gif("imac-ad", 468, 60),
  "advertise-here": gif("advertise-here", 125, 125),
  "cow-icons": gif("cow-icons", 468, 60),
  "advertise-target-your-market": gif("advertise-target-your-market", 120, 90),
  "like-this-page-contact-me": gif("like-this-page-contact-me", 521, 65),
  "internet-explorer-4": gif("internet-explorer-4", 88, 31),
  "free-nokia": gif("free-nokia", 254, 111),
  "nokia-usa-official": gif("nokia-usa-official", 468, 60),
  "nokia-personal-screens": gif("nokia-personal-screens", 469, 60),
  "tum-nokia-oyunlari": gif("tum-nokia-oyunlari", 450, 66),
  "ucretsiz-kisa-mesaj": gif("ucretsiz-kisa-mesaj", 120, 80),
  "office-97-comdex": gif("office-97-comdex", 468, 60),
  "cnet-modems": gif("cnet-modems", 468, 60),
  "petersons-test-prep": gif("petersons-test-prep", 160, 412),
  "ibm-lotus-elearning": gif("ibm-lotus-elearning", 120, 600),
  "y2k-banner": gif("y2k-banner", 468, 60),
  "under-construction": gif("under-construction", 459, 28),
  "about-com": gif("about-com", 120, 90),
  "netscape-now": gif("netscape-now", 88, 31),
  "bookmark-this-page": gif("bookmark-this-page", 88, 31),
  amiga: gif("amiga", 88, 31),
  "amiga-1200": gif("amiga-1200", 88, 31),
  "adobe-photoshop": gif("adobe-photoshop", 88, 31),
  "crescendo-midi": gif("crescendo-midi", 88, 31),
  "anti-aol": gif("anti-aol", 88, 31),
  "rsac-rated": gif("rsac-rated", 88, 31),
  "sign-guestbook": gif("sign-guestbook", 88, 31),
} satisfies Record<string, OldWebGif>;

export type OldWebGifId = keyof typeof oldWebGifs;

export function oldWebGif(id: string): OldWebGif | undefined {
  return (oldWebGifs as Record<string, OldWebGif>)[id];
}

/** Pinned page content that never fills an ad slot. */
export const oldWebPinnedContentIds: readonly OldWebGifId[] = [
  "like-this-page-contact-me",
  "under-construction",
  "bookmark-this-page",
];

/** The five 468x60 banners that can take turns in the home ad slot. */
export const oldWebAdSlotBannerIds: readonly OldWebGifId[] = [
  "imac-ad",
  "cow-icons",
  "office-97-comdex",
  "cnet-modems",
  "y2k-banner",
];
