import type { ComponentProps, ReactNode } from "react";

import { Anchor } from "./Anchor";

const contactAddress = "contact@aktasalper.com";

type MailLinkProps = Omit<ComponentProps<typeof Anchor>, "href" | "children"> & {
  address?: string;
  children?: ReactNode;
};

export function MailLink({
  address = contactAddress,
  className = "readable",
  children = address,
  ...props
}: MailLinkProps) {
  return (
    <Anchor {...props} className={className} href={`mailto:${address}`}>
      {children}
    </Anchor>
  );
}
