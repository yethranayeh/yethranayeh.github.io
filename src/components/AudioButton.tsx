import type { ButtonProps } from "react95-tailwind";

import { Button } from "react95-tailwind";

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
