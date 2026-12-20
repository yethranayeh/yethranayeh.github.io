// Starts the white room's downloads ahead of a possible shutdown: when the Shut Down dialog opens, and when the login
// page shows its turn-off button. Kept small and free of Three.js, since it lives in the main bundle.

export const WHITE_ROOM = "/white-room/";

/** Where the shutdown picture sits in a square view of `full` pixels with a horizontal view of `hfov` degrees. */
export type PicturePlacement = {
  full: number;
  hfov: number;
  crop: { x: number; y: number; width: number; height: number };
  /** The monitor glass's outline, top and bottom, in the same view: a phone starts zoomed in until it fills the screen. */
  glass: { top: number; bottom: number };
};

export type ShutdownPicture = { src: string; placement: PicturePlacement };

let picture: Promise<ShutdownPicture> | null = null;
let room: Promise<ArrayBuffer> | null = null;
let code: Promise<typeof import("./roomView")> | null = null;

function saveData() {
  return (
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  );
}

/** The text on black that shows the moment the visitor shuts down (about 9 KB). */
export function loadShutdownPicture(): Promise<ShutdownPicture> {
  picture ??= (async () => {
    const response = await fetch(WHITE_ROOM + "shutdown-text.json");
    if (!response.ok) throw new Error("shutdown-text.json: " + response.status);
    const placement = (await response.json()) as PicturePlacement;
    const src = WHITE_ROOM + "shutdown-text.webp";
    const image = new Image();
    image.src = src;
    await image.decode();
    return { src, placement };
  })();
  picture.catch(() => (picture = null));
  return picture;
}

/** The room file (about 1 MB). */
export function loadRoom(): Promise<ArrayBuffer> {
  room ??= fetch(WHITE_ROOM + "room.glb").then((response) => {
    if (!response.ok) throw new Error("room.glb: " + response.status);
    return response.arrayBuffer();
  });
  room.catch(() => (room = null));
  return room;
}

/** The room's code, Three.js included (about 150 KB compressed). */
export function loadRoomCode() {
  code ??= import("./roomView");
  code.catch(() => (code = null));
  return code;
}

/** Everything a shutdown needs. With Save-Data on, only the picture: the room loads after the click instead. */
export function preloadWhiteRoom() {
  void loadShutdownPicture().catch(() => {});
  if (saveData()) return;
  void loadRoomCode().catch(() => {});
  void loadRoom().catch(() => {});
}
