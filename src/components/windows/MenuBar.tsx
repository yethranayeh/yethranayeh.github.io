import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { playButtonSoundFor } from "@/utils/interactionSounds";
import styles from "./MenuBar.module.scss";

export type MenuItem =
  | {
      label: string;
      onSelect?: () => void;
      disabled?: boolean;
      /** Shortcut text at the right edge. The shortcut itself is handled elsewhere. */
      hint?: string;
      /** Makes the item a checkbox item. */
      checked?: boolean;
    }
  | { separator: true };

export interface Menu {
  label: string;
  items: MenuItem[];
}

export interface MenuBarProps {
  menus: Menu[];
  "aria-label": string;
}

export function MenuBar({ menus, "aria-label": ariaLabel }: MenuBarProps) {
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  function focusLabel(index: number) {
    rootRef.current?.querySelectorAll<HTMLButtonElement>('[aria-haspopup="menu"]')[index]?.focus();
  }

  function enabledItems() {
    return Array.from(
      rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menu"] button:not(:disabled)') ??
        [],
    );
  }

  useEffect(() => {
    if (open === null) return;

    const [firstItem] = enabledItems();
    if (firstItem) firstItem.focus();
    else focusLabel(open);

    const close = () => setOpen(null);
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    // A press inside an iframe reaches this document only as a loss of focus.
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", close);
    };
  }, [open]);

  function handleKeyDown(event: KeyboardEvent, index: number) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        setOpen(null);
        focusLabel(index);
        return;
      case "Tab":
        setOpen(null);
        return;
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        const next = (index + (event.key === "ArrowRight" ? 1 : menus.length - 1)) % menus.length;
        if (open === null) focusLabel(next);
        else setOpen(next);
        return;
      }
      case "ArrowUp":
      case "ArrowDown":
      case "Home":
      case "End": {
        event.preventDefault();
        if (open === null) {
          setOpen(index);
          return;
        }
        const items = enabledItems();
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const last = items.length - 1;
        const next = {
          Home: 0,
          End: last,
          ArrowUp: current <= 0 ? last : current - 1,
          ArrowDown: current === last ? 0 : current + 1,
        }[event.key];
        items[next]?.focus();
      }
    }
  }

  return (
    <div ref={rootRef} className={styles.menuBar} role="menubar" aria-label={ariaLabel}>
      {menus.map((menu, index) => (
        <div
          key={menu.label}
          className={styles.group}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          <button
            type="button"
            className={styles.label}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === index}
            aria-controls={`${id}-${index}`}
            onClick={(event) => {
              playButtonSoundFor(event.currentTarget);
              setOpen(open === index ? null : index);
            }}
            onPointerEnter={(event) => {
              // A tap also enters the label, and its click would then close the menu again.
              if (event.pointerType === "mouse" && open !== null) setOpen(index);
            }}
          >
            <u>{menu.label[0]}</u>
            {menu.label.slice(1)}
          </button>

          {open === index && (
            <div className={styles.menu} role="menu" id={`${id}-${index}`} aria-label={menu.label}>
              {menu.items.map((item, itemIndex) =>
                "separator" in item ? (
                  <div
                    key={`separator-${itemIndex}`}
                    className={styles.separator}
                    role="separator"
                  />
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    className={styles.item}
                    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                    aria-checked={item.checked}
                    disabled={item.disabled}
                    // The highlight is the focus, so the pointer and the arrow keys share one. A menu that
                    // opens under a resting pointer fires "enter" but no "move".
                    onPointerMove={(event) => event.currentTarget.focus()}
                    onClick={(event) => {
                      playButtonSoundFor(event.currentTarget);
                      setOpen(null);
                      focusLabel(index);
                      item.onSelect?.();
                    }}
                  >
                    <span>{item.label}</span>
                    {item.hint && <span className={styles.hint}>{item.hint}</span>}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
