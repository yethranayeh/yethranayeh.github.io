import clsx from "clsx";
import styles from "./SVGIcon.module.scss";

interface ImgIconProps {
  src: string;
  size?: number;
  marginRight?: boolean;
  marginLeft?: boolean;
  alt?: string;
  /** Sets the width to `size` too. Otherwise it follows from the image's proportions. */
  strictSizing?: boolean;
}

export const ImgIcon = ({
  src,
  size = 24,
  marginLeft,
  marginRight,
  alt = "",
  strictSizing,
}: ImgIconProps) => (
  <img
    src={src}
    alt={alt}
    className={clsx(styles.image, marginLeft && styles.ml, marginRight && styles.mr)}
    style={strictSizing ? { width: size, height: size } : { height: size }}
  />
);
