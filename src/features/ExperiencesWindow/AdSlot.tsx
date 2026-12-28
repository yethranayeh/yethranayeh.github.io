import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";

import Flex from "@/components/Styled/Flex";

import { adSlotFormats, pickSlotAds, type AdSlotFormatId } from "./adSlots";
import { OldWebGif } from "./OldWebGif";
import { oldWebGifs } from "./oldWebGifs";

import styles from "./AdSlot.module.scss";

interface AdSlotBoxProps {
  format: AdSlotFormatId;
  empty?: "reserve" | "collapse";
  className?: string;
  children?: ReactNode;
}

/** The box a slot format reserves, containing its ad without stretching it. */
export function AdSlotBox({ format, empty = "collapse", className, children }: AdSlotBoxProps) {
  const { width, height } = adSlotFormats[format];
  const hasContent = children !== null && children !== undefined && children !== false;
  if (!hasContent && empty === "collapse") {
    return null;
  }

  const style = {
    "--slot-width": `${width}px`,
    "--slot-height": `${height}px`,
  } as unknown as CSSProperties;

  if (!hasContent) {
    return (
      <div
        className={className ? `${styles.slot} ${styles.empty} ${className}` : `${styles.slot} ${styles.empty}`}
        style={style}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className={className ? `${styles.slot} ${className}` : styles.slot} style={style}>
      {children}
    </div>
  );
}

interface AdSlotRowProps {
  format: AdSlotFormatId;
  count: number;
  empty?: "reserve" | "collapse";
  gap?: number;
  justify?: "flex-start" | "flex-end" | "center" | "space-between" | "space-around";
  className?: string;
  /** Fixed content that sits in the row before the picked ads. */
  before?: ReactNode;
}

/** A row of slots that fills once per visit from that format's pool. */
export function AdSlotRow({
  format,
  count,
  empty = "collapse",
  gap = 12,
  justify = "flex-start",
  className,
  before,
}: AdSlotRowProps) {
  const [slots] = useState(() => pickSlotAds(format, count));

  return (
    <Flex wrap="wrap" align="center" gap={gap} justify={justify} className={className}>
      {before}
      {slots.map((id, index) => (
        <AdSlotBox key={id ?? `empty-${index}`} format={format} empty={empty}>
          {id ? <OldWebGif gif={oldWebGifs[id]} /> : null}
        </AdSlotBox>
      ))}
    </Flex>
  );
}
