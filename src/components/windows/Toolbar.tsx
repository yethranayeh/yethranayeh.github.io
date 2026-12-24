import type { ComponentType, ReactNode, SVGProps } from "react";

import styles from "./WindowBars.module.scss";

export function Toolbar({
  as: Element = "div",
  children,
  "aria-label": ariaLabel,
}: {
  as?: "div" | "nav";
  children: ReactNode;
  "aria-label"?: string;
}) {
  return (
    <Element className={styles.toolbar} aria-label={ariaLabel}>
      {children}
    </Element>
  );
}

export function ToolbarButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.toolbarButton} disabled={disabled} onClick={onClick}>
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function ToolbarDivider() {
  return <span className={styles.toolbarDivider} />;
}
