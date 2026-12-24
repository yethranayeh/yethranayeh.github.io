import { AudioButton } from "@/components/AudioButton";
import { ImgIcon } from "@/components/ImgIcon";

import styles from "./WindowTabs.module.scss";

interface TaskbarButtonProps {
  windowId: string;
  text: string;
  onClick: () => void;
  isActive?: boolean;
  iconSrc?: string;
}

export function TaskbarButton({ windowId, onClick, isActive, iconSrc, text }: TaskbarButtonProps) {
  return (
    <AudioButton
      active={isActive}
      data-window-taskbar-id={windowId}
      onClick={onClick}
      className={styles.button}
      title={text}
    >
      {iconSrc && <ImgIcon src={iconSrc} />}
      <span className={styles.text}>{text}</span>
    </AudioButton>
  );
}
