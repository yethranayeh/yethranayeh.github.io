import ClickAwayListener from "react-click-away-listener";
import clsx from "clsx";

import { useSelectableItem } from "@/hooks/useSelectableItem";
import { playButtonSound } from "@/utils/interactionSounds";
import { Flex } from "./Styled";
import { ImgIcon } from "./ImgIcon";

import styles from "./DesktopIcon.module.scss";

const isTouchDevice =
  typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);

export interface DesktopIconProps {
  id: string;
  title: string;
  iconSrc: string;
  onOpen: () => void;
  className?: string;
}

// TODO: add Draggable with "grid" prop allow dragging icons on desktop grid
export default function DesktopIcon({ id, title, iconSrc, onOpen, className }: DesktopIconProps) {
  "use memo";
  const { isSelected, onSelect, onDeselect } = useSelectableItem();

  const open = () => {
    playButtonSound();
    onOpen();
  };

  const select = () => {
    playButtonSound();
    onSelect();
  };

  return (
    <ClickAwayListener onClickAway={onDeselect}>
      <Flex
        direction="column"
        role="button"
        data-desktop-icon={id}
        tabIndex={0}
        aria-label={title}
        title={title}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
        onDoubleClick={!isTouchDevice ? onOpen : undefined}
        onClick={isTouchDevice ? open : select}
        align="center"
        gap={4}
        className={clsx("no-select", styles.icon, isSelected && styles.selected, className)}
      >
        <ImgIcon strictSizing src={iconSrc} size={48} alt={title} />
        <span className={styles.label}>{title}</span>
      </Flex>
    </ClickAwayListener>
  );
}
