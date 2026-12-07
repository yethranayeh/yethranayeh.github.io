import type { ButtonProps } from "react95";

import { Button } from "react95";

import { playButtonSound } from "@/utils/interactionSounds";

export function AudioButton(props: ButtonProps) {
  return (
    <Button
      {...props}
      onClick={(e) => {
        playButtonSound();
        props.onClick?.(e);
      }}
    />
  );
}
