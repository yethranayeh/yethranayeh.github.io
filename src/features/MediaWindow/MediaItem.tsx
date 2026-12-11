import { useRef } from "react";
import ClickAwayListener from "react-click-away-listener";
import clsx from "clsx";

import { useSelectableItem } from "@/hooks/useSelectableItem";
import { Flex } from "@/components/Styled";
import { ImgIcon } from "@/components/ImgIcon";

import styles from "./MediaItem.module.scss";

interface MediaItemProps {
  name: string;
  onOpen: () => void;
  iconSrc: string;
}

export function MediaItem({ name, onOpen, iconSrc }: MediaItemProps) {
  const { isSelected, onSelect, onDeselect } = useSelectableItem();
  const pointer = useRef<string | null>(null);

  return (
    <ClickAwayListener onClickAway={onDeselect}>
      <Flex
        as="button"
        type="button"
        direction="column"
        align="center"
        gap={4}
        className={clsx(styles.container, isSelected && styles.selected)}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onClick={(event) => {
          if (event.detail === 0 || pointer.current === "touch") {
            onOpen();
          } else {
            onSelect();
          }
        }}
        onDoubleClick={() => {
          if (pointer.current !== "touch") {
            onOpen();
          }
        }}
      >
        <ImgIcon src={iconSrc} size={32} />
        <span className={styles.name}>{name}</span>
      </Flex>
    </ClickAwayListener>
  );
}
