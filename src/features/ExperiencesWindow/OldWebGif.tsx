import { useTranslation } from "react-i18next";

import type { OldWebGif } from "./oldWebGifs";

import styles from "./OldWebGif.module.scss";

/** An old-web GIF that shows its still first frame when motion is reduced. */
export function OldWebGif({ gif }: { gif: OldWebGif }) {
  const { t } = useTranslation("content");

  return (
    <picture className={styles.picture}>
      <source srcSet={gif.still} media="(prefers-reduced-motion: reduce)" />
      <img
        className={styles.gif}
        src={gif.src}
        alt={t(`explorer.oldWeb.${gif.id}`)}
        width={gif.width}
        height={gif.height}
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
}
