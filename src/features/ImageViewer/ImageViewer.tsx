import { useEffect, useRef, useState } from "react";

import { WindowBody } from "@/components/windows/WindowBody";
import type { WindowContentProps } from "@/config/windowContent";

import styles from "./ImageViewer.module.scss";

export function ImageViewer({ src, lunge, fullscreen }: WindowContentProps["imageViewer"]) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [pixelated, setPixelated] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    const update = () => {
      const enlarged =
        img.naturalWidth > 0 &&
        img.naturalHeight > 0 &&
        (img.naturalWidth < img.clientWidth || img.naturalHeight < img.clientHeight);
      setPixelated(enlarged);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(img);
    img.addEventListener("load", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      img.removeEventListener("load", update);
      window.removeEventListener("resize", update);
    };
  }, [src]);

  const wrapperClass = [styles.wrapper, fullscreen && styles.fullscreenWrapper]
    .filter(Boolean)
    .join(" ");

  const imgClass = [
    styles.image,
    fullscreen && styles.cover,
    lunge && styles.lunge,
    pixelated && styles.pixelated,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <WindowBody className={wrapperClass}>
      <img ref={imgRef} src={src} className={imgClass} alt="" />
    </WindowBody>
  );
}
