import { useEffect, useRef, type ReactNode } from "react";

import { ImgIcon } from "@/components/ImgIcon";

import styles from "./WindowBars.module.scss";

export interface AddressBarProps {
  value: string;
  /** Text before the field. */
  label?: string;
  /** Icon shown inside the field. */
  icon?: string;
  /** Makes the field editable. Enter submits; returning `false` restores `value`. */
  onSubmit?: (value: string) => boolean;
  trailing?: ReactNode;
  "aria-label": string;
}

/** A row of its own, or part of the row when placed in a `Toolbar`. */
export function AddressBar({
  value,
  label,
  icon,
  onSubmit,
  trailing,
  "aria-label": ariaLabel,
}: AddressBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.value = value;
  }, [value]);

  return (
    <div className={styles.addressBar}>
      {label && <span className={styles.addressLabel}>{label}</span>}
      <div className={styles.addressField}>
        {icon && <ImgIcon src={icon} size={16} strictSizing />}
        {onSubmit ? (
          <input
            ref={inputRef}
            className={styles.addressInput}
            defaultValue={value}
            aria-label={ariaLabel}
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              if (!onSubmit(event.currentTarget.value)) event.currentTarget.value = value;
            }}
          />
        ) : (
          <output className={styles.addressText} aria-label={ariaLabel}>
            {value}
          </output>
        )}
      </div>
      {trailing}
    </div>
  );
}
