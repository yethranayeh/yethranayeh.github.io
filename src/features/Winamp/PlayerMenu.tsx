import { useState } from "react";

import styles from "./PlayerMenu.module.scss";

export type MenuItem = {
  label: string;
  action: () => void;
  checked?: boolean;
  shortcut?: string;
  disabled?: boolean;
};
export type PlayerMenuGroup = { label: string; items: MenuItem[] };

export function PlayerMenu({ groups }: { groups: PlayerMenuGroup[] }) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className={styles.menu}>
      {groups.map(({ label, items }, index) => (
        <div
          key={label}
          className={styles.menuGroup}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setOpen((current) => (current === index ? null : current));
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open === index) {
              event.stopPropagation();
              event.currentTarget.querySelector("button")?.focus();
              setOpen(null);
            }
          }}
        >
          <button
            type="button"
            className={styles.menuTitle}
            aria-expanded={open === index}
            onClick={() => setOpen(open === index ? null : index)}
          >
            {label}
          </button>
          {open === index && (
            <div className={styles.menuPopup}>
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  aria-pressed={item.checked}
                  onClick={(event) => {
                    event.currentTarget
                      .closest(`.${styles.menuGroup}`)
                      ?.querySelector("button")
                      ?.focus();
                    setOpen(null);
                    item.action();
                  }}
                >
                  <span>{item.checked ? "✓" : ""}</span>
                  <span>{item.label}</span>
                  {item.shortcut && <kbd>{item.shortcut}</kbd>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
