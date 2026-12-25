import { AudioButton } from "@/components/AudioButton";
import { ImgIcon } from "@/components/ImgIcon";

import styles from "./WindowTabs.module.scss";

interface TaskbarButtonProps {
  windowId: string;
  text: string;
  onClick: () => void;
  isActive?: boolean;
  iconSrc?: string;
  showText?: boolean;
}

export function TaskbarButton({
  windowId,
  onClick,
  isActive,
  iconSrc,
  text,
  showText = true,
}: TaskbarButtonProps) {
  return (
    <AudioButton
      active={isActive}
      data-window-taskbar-id={windowId}
      onClick={onClick}
      className={styles.button}
      title={text}
      aria-label={text}
    >
      {iconSrc && <ImgIcon src={iconSrc} />}
      {showText && <span className={styles.text}>{text}</span>}
    </AudioButton>
  );
}
