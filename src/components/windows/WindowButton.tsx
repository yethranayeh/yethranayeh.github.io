import type { ButtonProps } from "react95-tailwind";

import { AudioButton } from "@/components/AudioButton";
import { playButtonSound } from "@/utils/interactionSounds";

import styles from "./WindowButton.module.scss";

export const WindowButton = ({ onClick, children, ...props }: ButtonProps) => (
  <AudioButton
    className={styles.button}
    onMouseDown={(e) => e.stopPropagation()}
    onClick={onClick}
    onTouchEnd={(e) => {
      e.preventDefault();
      if (!props.disabled && onClick) {
        playButtonSound();
      }
      (onClick as any)?.(e);
    }}
    {...props}
  >
    {children}
  </AudioButton>
);
