import { WindowBody } from "@/components/windows/WindowBody";
import type { WindowContentProps } from "@/config/windowContent";

import styles from "./ImageViewer.module.scss";

export function ImageViewer({ src, lunge, fullscreen }: WindowContentProps["imageViewer"]) {
  const wrapperClass = [styles.wrapper, fullscreen && styles.fullscreenWrapper]
    .filter(Boolean)
    .join(" ");

  const imgClass = [styles.image, fullscreen && styles.cover, lunge && styles.lunge]
    .filter(Boolean)
    .join(" ");

  return (
    <WindowBody className={wrapperClass}>
      <img src={src} className={imgClass} alt="" />
    </WindowBody>
  );
}
