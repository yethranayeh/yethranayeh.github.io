import { useAtomValue } from "jotai";

import { poweredOffAtom } from "@/stores/power.atom";

import styles from "./ScanLineEffect.module.scss";

export function ScanLineEffect() {
  // The white room is outside the computer's screen, so it has no scan lines.
  const poweredOff = useAtomValue(poweredOffAtom);
  if (poweredOff) return null;

  return (
    <>
      <div className={styles.crt} />
      <div className={styles.scanline} />
    </>
  );
}
