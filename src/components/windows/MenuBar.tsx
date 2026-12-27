import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { playButtonSoundFor } from "@/utils/interactionSounds";
import styles from "./MenuBar.module.scss";

type MenuLeafItem = {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  /** Shortcut text at the right edge. The shortcut itself is handled elsewhere. */
  hint?: string;
  /** Makes the item a checkbox item. */
  checked?: boolean;
};

type SubmenuItem = {
  label: string;
  disabled?: boolean;
  items: MenuItem[];
};

export type MenuItem = MenuLeafItem | SubmenuItem | { separator: true };

function isSubmenu(item: MenuItem): item is SubmenuItem {
  return "items" in item;
}

export interface Menu {
  label: string;
  items: MenuItem[];
}

export interface MenuBarProps {
  menus: Menu[];
  "aria-label": string;
}

/** Buttons that belong to this menu itself, not to a submenu opened inside it. */
function enabledItemsIn(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")).filter(
    (button) => button.closest('[role="menu"]') === menu,
  );
}

function SubmenuPanel({
  id,
  label,
  level,
  children,
}: {
  id: string;
  label: string;
  level: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Opens beside the parent item, flipping to its left when the right edge runs out of room.
  useLayoutEffect(() => {
    const submenu = ref.current;
    const host = submenu?.parentElement;
    if (!submenu || !host) return;
    const hostRect = host.getBoundingClientRect();
    const submenuRect = submenu.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    let left = hostRect.width;
    if (hostRect.right + submenuRect.width > viewportWidth) left = -submenuRect.width;
    const minLeft = -hostRect.left;
    const maxLeft = viewportWidth - submenuRect.width - hostRect.left;
    const rounded = Math.round(Math.max(minLeft, Math.min(left, maxLeft)));
    submenu.style.left = `${Math.max(minLeft, Math.min(rounded, maxLeft))}px`;
  }, []);

  return (
    <div
      ref={ref}
      className={`${styles.menu} ${styles.submenu}`}
      role="menu"
      id={id}
      aria-label={label}
      data-level={level}
    >
      {children}
    </div>
  );
}

export function MenuBar({ menus, "aria-label": ariaLabel }: MenuBarProps) {
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  // Index of the open submenu item at each level, innermost last.
  const [openPath, setOpenPath] = useState<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<HTMLButtonElement | null>(null);
  const skipFocusOpenRef = useRef<HTMLButtonElement | null>(null);
  const pointerDownWasOpenRef = useRef(false);

  function focusLabel(index: number) {
    rootRef.current
      ?.querySelectorAll<HTMLButtonElement>(':scope > div > button[aria-haspopup="menu"]')
      [index]?.focus();
  }

  function closeMenu() {
    setOpen(null);
    setOpenPath([]);
  }

  function showMenu(index: number | null) {
    setOpen(index);
    setOpenPath([]);
  }

  function openSubmenuAt(level: number, itemIndex: number) {
    setOpenPath((prev) =>
      prev[level] === itemIndex ? prev : [...prev.slice(0, level), itemIndex],
    );
  }

  function firstItemOfSubmenu(parentButton: HTMLButtonElement) {
    const submenu = parentButton.parentElement?.querySelector<HTMLElement>('[role="menu"]');
    return submenu ? enabledItemsIn(submenu)[0] : undefined;
  }

  useEffect(() => {
    if (open === null) return;

    const menu = rootRef.current?.querySelector<HTMLElement>('[role="menu"][data-level="0"]');
    const [firstItem] = menu ? enabledItemsIn(menu) : [];
    if (firstItem) firstItem.focus();
    else focusLabel(open);

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    // A press inside an iframe reaches this document only as a loss of focus.
    window.addEventListener("blur", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", closeMenu);
    };
  }, [open]);

  // Moves focus into a submenu opened from the keyboard once it has rendered.
  useLayoutEffect(() => {
    const parentButton = pendingFocusRef.current;
    if (!parentButton) return;
    pendingFocusRef.current = null;
    firstItemOfSubmenu(parentButton)?.focus();
  }, [openPath]);

  function handleKeyDown(event: KeyboardEvent, index: number) {
    const activeButton =
      document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    const menu = activeButton?.closest<HTMLElement>('[role="menu"]') ?? null;
    const level = menu ? Number(menu.dataset.level ?? 0) : 0;

    switch (event.key) {
      case "Escape":
        event.preventDefault();
        closeMenu();
        focusLabel(index);
        return;
      case "Tab":
        closeMenu();
        return;
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        if (
          event.key === "ArrowRight" &&
          menu &&
          activeButton?.getAttribute("aria-haspopup") === "menu"
        ) {
          const itemIndex = Number(activeButton.dataset.index);
          const alreadyOpen = openPath.length > level && openPath[level] === itemIndex;
          if (alreadyOpen) firstItemOfSubmenu(activeButton)?.focus();
          else {
            pendingFocusRef.current = activeButton;
            openSubmenuAt(level, itemIndex);
          }
          return;
        }
        if (event.key === "ArrowLeft" && menu && level > 0) {
          const parentButton = menu.parentElement?.querySelector<HTMLButtonElement>(":scope > button");
          setOpenPath((prev) => prev.slice(0, level - 1));
          if (parentButton) {
            skipFocusOpenRef.current = parentButton;
            parentButton.focus();
          }
          return;
        }
        if (menu && level > 0) return;
        const next = (index + (event.key === "ArrowRight" ? 1 : menus.length - 1)) % menus.length;
        if (open === null) focusLabel(next);
        else showMenu(next);
        return;
      }
      case "ArrowUp":
      case "ArrowDown":
      case "Home":
      case "End": {
        event.preventDefault();
        if (open === null) {
          showMenu(index);
          return;
        }
        const list =
          menu ?? rootRef.current?.querySelector<HTMLElement>('[role="menu"][data-level="0"]');
        const items = list ? enabledItemsIn(list) : [];
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const last = items.length - 1;
        const next = {
          Home: 0,
          End: last,
          ArrowUp: current <= 0 ? last : current - 1,
          ArrowDown: current === last ? 0 : current + 1,
        }[event.key];
        items[next]?.focus();
        return;
      }
    }
  }

  function renderItems(items: MenuItem[], level: number, menuIndex: number): ReactNode {
    return items.map((item, itemIndex) => {
      if ("separator" in item) {
        return (
          <div
            key={`separator-${itemIndex}`}
            className={styles.separator}
            role="separator"
          />
        );
      }

      if (isSubmenu(item)) {
        const submenuOpen = openPath.length > level && openPath[level] === itemIndex;
        const submenuId = `${id}-${level + 1}-${itemIndex}`;
        return (
          <div key={item.label} className={styles.submenuHost}>
            <button
              type="button"
              className={styles.item}
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={submenuOpen}
              aria-controls={submenuId}
              data-index={itemIndex}
              disabled={item.disabled}
              onPointerDown={() => {
                pointerDownWasOpenRef.current = submenuOpen;
              }}
              // The highlight is the focus, so the pointer and the arrow keys share one.
              onPointerMove={(event) => event.currentTarget.focus()}
              onFocus={(event) => {
                if (skipFocusOpenRef.current === event.currentTarget) {
                  skipFocusOpenRef.current = null;
                  return;
                }
                openSubmenuAt(level, itemIndex);
              }}
              onClick={(event) => {
                playButtonSoundFor(event.currentTarget);
                const wasOpen =
                  event.detail > 0 ? pointerDownWasOpenRef.current : submenuOpen;
                if (wasOpen) setOpenPath((prev) => prev.slice(0, level));
                else openSubmenuAt(level, itemIndex);
              }}
            >
              <span>{item.label}</span>
              <span className={styles.chevron} aria-hidden="true">
                ▸
              </span>
            </button>
            {submenuOpen && (
              <SubmenuPanel id={submenuId} label={item.label} level={level + 1}>
                {renderItems(item.items, level + 1, menuIndex)}
              </SubmenuPanel>
            )}
          </div>
        );
      }

      return (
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
          onFocus={() => {
            setOpenPath((prev) => (prev.length > level ? prev.slice(0, level) : prev));
          }}
          onClick={(event) => {
            playButtonSoundFor(event.currentTarget);
            closeMenu();
            focusLabel(menuIndex);
            item.onSelect?.();
          }}
        >
          <span>{item.label}</span>
          {item.hint && <span className={styles.hint}>{item.hint}</span>}
        </button>
      );
    });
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
              showMenu(open === index ? null : index);
            }}
            onPointerEnter={(event) => {
              // A tap also enters the label, and its click would then close the menu again.
              if (event.pointerType === "mouse" && open !== null && open !== index) showMenu(index);
            }}
          >
            <u>{menu.label[0]}</u>
            {menu.label.slice(1)}
          </button>

          {open === index && (
            <div
              className={styles.menu}
              role="menu"
              id={`${id}-${index}`}
              aria-label={menu.label}
              data-level={0}
            >
              {renderItems(menu.items, 0, index)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
