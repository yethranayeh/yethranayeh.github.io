import type { ComponentPropsWithRef, CSSProperties, ElementType } from "react";

import clsx from "clsx";

import { transformCssValue } from "@/utils/transformCssValue";

import styles from "./Flex.module.scss";

interface FlexOwnProps<Element extends ElementType> {
  as?: Element;
  direction?: "row" | "column";
  wrap?: "wrap" | "nowrap";
  justify?: "flex-start" | "flex-end" | "center" | "space-between" | "space-around";
  align?: "flex-start" | "flex-end" | "center" | "baseline" | "stretch";
  alignContent?:
    | "flex-start"
    | "flex-end"
    | "center"
    | "space-between"
    | "space-around"
    | "stretch";
  /** A number is in px. */
  gap?: string | number;
}

export type FlexProps<Element extends ElementType = "div"> = FlexOwnProps<Element> &
  Omit<ComponentPropsWithRef<Element>, keyof FlexOwnProps<Element>>;

export default function Flex<Element extends ElementType = "div">({
  as,
  direction,
  wrap,
  justify,
  align,
  alignContent,
  gap,
  className,
  style,
  ...props
}: FlexProps<Element>) {
  const Component: ElementType = as ?? "div";

  return (
    <Component
      {...props}
      className={clsx(styles.flex, className)}
      style={
        {
          "--flex-direction": direction,
          "--flex-wrap": wrap,
          "--flex-justify": justify,
          "--flex-align": align,
          "--flex-align-content": alignContent,
          "--flex-gap": transformCssValue(gap),
          ...style,
        } as CSSProperties
      }
    />
  );
}
