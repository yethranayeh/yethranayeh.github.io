import type { KeyboardEvent } from "react";

export function handleTabKey<T extends string>(
  event: KeyboardEvent<HTMLButtonElement>,
  values: readonly T[],
  selected: T,
  change: (value: T) => void,
) {
  const offset =
    event.key === "ArrowRight" || event.key === "ArrowDown"
      ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? -1
        : 0;
  if (!offset) {
    return;
  }
  event.preventDefault();
  const next = values[(values.indexOf(selected) + offset + values.length) % values.length];
  if (next) {
    change(next);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("[role=tab]")
      [values.indexOf(next)]?.focus();
  }
}
