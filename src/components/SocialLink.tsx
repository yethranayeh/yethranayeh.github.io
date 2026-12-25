import type { SVGIconProps } from "./SVGIcon";

import { SVGIcon } from "./SVGIcon";
import { playButtonSoundFor } from "@/utils/interactionSounds";

interface SocialLinkProps {
  Icon: SVGIconProps["Icon"];
  name: string;
  link: string;
}

export const SocialLink = ({ Icon, name, link }: SocialLinkProps) => (
  <a
    href={link}
    target="_blank"
    title={name}
    onClick={(event) => playButtonSoundFor(event.currentTarget)}
  >
    <SVGIcon Icon={Icon} />
  </a>
);
