import type { ComponentProps } from "react";
import { Anchor as React95TailwindAnchor } from "react95-tailwind";

import { playButtonSoundFor } from "@/utils/interactionSounds";

export function Anchor({ onClick, ...props }: ComponentProps<typeof React95TailwindAnchor>) {
  return (
    <React95TailwindAnchor
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) {
          return;
        }
        playButtonSoundFor(event.currentTarget);
      }}
    />
  );
}
