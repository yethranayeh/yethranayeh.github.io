import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import vars from "@/styles/variables.module.scss";
import { isLoggedOutKey } from "@/config/storage";
import { DotMatrixAtom } from "@/components/DotMatrixAtom";

import { loadRoom, loadRoomCode, loadShutdownPicture, type ShutdownPicture } from "./preload";
import type { RoomView } from "./roomView";
import {
  ATOM_FADE,
  ATOM_SPIN,
  TEXT_HOLD,
  atDesk,
  startZoom,
  sitAndSettle,
  wakeAndStand,
  type Timeline,
} from "./timeline";

import styles from "./WhiteRoom.module.scss";

const isPhone = () => window.innerWidth < Number(vars.mediaMd);
/** Horizontal view in degrees, as HFOV in roomView.ts (not imported: that module is the lazy Three.js chunk). */
const hfov = () => (isPhone() ? 70 : 72);
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the picture goes so its letters sit exactly where the live room draws them, on any screen shape. */
function pictureStyle({ placement }: ShutdownPicture, width: number, height: number) {
  const { full, crop, glass } = placement;
  const rad = Math.PI / 180;
  // CSS pixels per picture pixel: the picture's square view spans the page's width at the page's horizontal view.
  let scale =
    (width / full) * (Math.tan((placement.hfov / 2) * rad) / Math.tan((hfov() / 2) * rad));
  // A phone starts zoomed in on the glass, as the room does (startZoom in timeline.ts).
  if (isPhone())
    scale *= startZoom(
      ((glass.top - full / 2) * scale) / height,
      ((glass.bottom - full / 2) * scale) / height,
    );
  return {
    left: width / 2 + (crop.x - full / 2) * scale,
    top: height / 2 + (crop.y - full / 2) * scale,
    width: crop.width * scale,
    height: crop.height * scale,
  };
}

function useViewportSize() {
  const [size, setSize] = useState(() => [window.innerWidth, window.innerHeight] as const);
  useEffect(() => {
    const update = () => setSize([window.innerWidth, window.innerHeight]);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

/** The standard startup, as after the ILOVEYOU restart: the loading screen, then the login page. */
function startUp() {
  localStorage.setItem(isLoggedOutKey, "true");
  window.location.reload();
}

type Stage = "text" | "waking" | "desk" | "back";
type Rect = { left: number; top: number; width: number; height: number };

/**
 * What the visitor sees after Shut Down (PORT-82). The dot-matrix atom spins on black, then the shutdown text fades
 * in, as a picture. Once the room has
 * loaded, the page becomes the tube's screen, the room's reflection comes up in the glass and the visitor stands up
 * from the desk. Clicking the computer plays it back and starts the site up again. Without the room the text stays:
 * a reload is the only way back, as with the old shutdown page.
 */
export function WhiteRoom() {
  const { t } = useTranslation("content");
  const roomRef = useRef<HTMLDivElement>(null);
  const computerRef = useRef<HTMLButtonElement>(null);
  const [picture, setPicture] = useState<ShutdownPicture | null>(null);
  const [stage, setStage] = useState<Stage>("text");
  const [atom, setAtom] = useState<"spinning" | "leaving" | "gone">("spinning");
  const [roomShown, setRoomShown] = useState(false);
  const [pictureGone, setPictureGone] = useState(false);
  const [computer, setComputer] = useState<Rect | null>(null);
  const [width, height] = useViewportSize();
  const view = useRef<RoomView | null>(null);
  const goBack = useRef<() => void>(() => {});

  // The atom fades out, then the text fades in: one after the other, with no black between them.
  useEffect(() => {
    const leave = setTimeout(() => setAtom("leaving"), ATOM_SPIN * 1000);
    const gone = setTimeout(() => setAtom("gone"), (ATOM_SPIN + ATOM_FADE) * 1000);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadShutdownPicture().then(
      (loaded) => !cancelled && setPicture(loaded),
      // Without the picture the screen stays black, like the old shutdown page.
      (error: unknown) => console.error("Shutdown picture failed to load", error),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const room = roomRef.current;
    if (!room) return;
    // The text is fully in after the atom and both fades; the room loads meanwhile.
    const textInAt = performance.now() + (ATOM_SPIN + 2 * ATOM_FADE) * 1000;
    let disposed = false;
    let frame = 0;
    let atRest: (() => void) | null = null;
    const observer = new ResizeObserver(() => atRest?.());

    function play(timeline: Timeline, onEnd: () => void, onFirstFrame?: () => void) {
      const start = performance.now();
      const step = (now: number) => {
        const t = (now - start) / 1000;
        view.current?.draw(timeline.at(t));
        if (onFirstFrame) {
          onFirstFrame();
          onFirstFrame = undefined;
        }
        if (t < timeline.duration) frame = requestAnimationFrame(step);
        else onEnd();
      };
      frame = requestAnimationFrame(step);
    }

    function rest() {
      const v = view.current;
      if (!v) return;
      v.draw(atDesk(calm()));
      setComputer(v.computerRect());
    }

    goBack.current = () => {
      atRest = null;
      setComputer(null);
      setStage("back");
      play(sitAndSettle(calm()), startUp);
    };

    Promise.all([loadRoomCode(), loadRoom()])
      .then(([{ createRoomView }, roomFile]) => createRoomView(room, roomFile, isPhone))
      .then(
        async (created) => {
          if (disposed) return created.dispose();
          view.current = created;
          observer.observe(room);
          const wait = textInAt + TEXT_HOLD * 1000 - performance.now();
          if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
          if (disposed) return;
          // The first frame is the flat page, the same pixels as the picture; the picture goes a frame later.
          const timeline = wakeAndStand(calm());
          created.draw(timeline.at(0));
          setRoomShown(true);
          setStage("waking");
          play(
            timeline,
            () => {
              atRest = rest;
              rest();
              setStage("desk");
            },
            () => setPictureGone(true),
          );
        },
        // Without the room (no WebGL2, a failed download) the shutdown text stays: no way back but a reload.
        (error: unknown) => console.error("White room failed to load", error),
      );

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      view.current?.dispose();
      view.current = null;
    };
  }, []);

  // At the desk the computer takes the focus, so a keyboard can go back too.
  useEffect(() => {
    if (stage === "desk" && computer) computerRef.current?.focus({ preventScroll: true });
  }, [stage, computer]);

  return (
    <div className={styles.screen} style={{ "--fade": `${ATOM_FADE}s` } as CSSProperties}>
      <p className={styles.said}>{t("shutdown.safe-to-turn-off")}</p>
      <div
        ref={roomRef}
        className={styles.room}
        data-canvas-class={styles.view}
        hidden={!roomShown}
      />
      {atom !== "gone" && (
        <div className={styles.atom} data-leaving={atom === "leaving"} aria-hidden>
          <DotMatrixAtom size={100} />
        </div>
      )}
      {picture && atom === "gone" && !pictureGone && (
        <img
          className={styles.picture}
          src={picture.src}
          alt=""
          style={pictureStyle(picture, width, height)}
        />
      )}
      {stage === "desk" && computer && (
        <button
          ref={computerRef}
          type="button"
          className={styles.computer}
          style={computer}
          aria-label={t("shutdown.turn-on")}
          onClick={() => goBack.current()}
        />
      )}
    </div>
  );
}
