import type { ComponentPropsWithRef, CSSProperties, ElementType } from "react";

import clsx from "clsx";

import { transformCssValue } from "@/utils/transformCssValue";

import styles from "./Text.module.scss";

interface TextOwnProps<Element extends ElementType> {
  as?: Element;
  bold?: boolean;
  underline?: boolean;
  light?: boolean;
  inheritColor?: boolean;
  variant?: "title" | "body" | "small";
  /** Padding. A number is in px. */
  p?: string | number;
  /** Margin. A number is in px. */
  m?: string | number;
}

export type TextProps<Element extends ElementType = "p"> = TextOwnProps<Element> &
  Omit<ComponentPropsWithRef<Element>, keyof TextOwnProps<Element>>;

export default function Text<Element extends ElementType = "p">({
  as,
  bold,
  underline,
  light,
  inheritColor,
  variant = "body",
  p,
  m,
  className,
  style,
  ...props
}: TextProps<Element>) {
  const Component: ElementType = as ?? "p";

  return (
    <Component
      {...props}
      className={clsx(
        styles.text,
        styles[variant],
        bold && styles.bold,
        underline && styles.underline,
        light && styles.light,
        inheritColor && styles.inheritColor,
        className,
      )}
      style={
        {
          "--text-padding": transformCssValue(p),
          "--text-margin": transformCssValue(m),
          ...style,
        } as CSSProperties
      }
    />
  );
}
