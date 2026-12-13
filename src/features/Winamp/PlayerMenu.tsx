import { autoUpdate, shift, useFloating } from "@floating-ui/react-dom";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export type MenuItem = {
  label: string;
  action: () => void;
  checked?: boolean;
  shortcut?: string;
  disabled?: boolean;
};
export type PlayerMenuGroup = { id: string; label: string; items: MenuItem[] };

export function PlayerMenu({ groups }: { groups: PlayerMenuGroup[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const { i18n } = useTranslation();
  const { refs, floatingStyles } = useFloating<HTMLButtonElement>({
    placement: "bottom-start",
    middleware: [shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
    transform: false,
  });

  return (
    <nav className="winamp-menubar" aria-label="Winamp" lang={i18n.resolvedLanguage}>
      {groups.map(({ id, label, items }, index) => (
        <div
          key={id}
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
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const group = event.currentTarget;
              const direction = event.key === "ArrowDown" ? 1 : -1;
              if (open !== index) {
                setOpen(index);
                requestAnimationFrame(() =>
                  group
                    .querySelector<HTMLButtonElement>(".winamp-menu-popup button:not(:disabled)")
                    ?.focus(),
                );
              } else {
                const controls = Array.from(
                  group.querySelectorAll<HTMLButtonElement>(
                    ".winamp-menu-popup button:not(:disabled)",
                  ),
                );
                const focused = controls.indexOf(document.activeElement as HTMLButtonElement);
                controls.at((focused + direction + controls.length) % controls.length)?.focus();
              }
            }
          }}
        >
          <button
            type="button"
            ref={open === index ? refs.setReference : undefined}
            className={`winamp-menu-trigger-btn winamp-menu-trigger--${id}`}
            aria-expanded={open === index}
            onClick={() => setOpen(open === index ? null : index)}
          >
            <span className="mnemonic">{label[0]}</span>
            {label.slice(1)}
          </button>
          {open === index && (
            <div
              ref={refs.setFloating}
              className="winamp-menu-popup"
              data-slot="menu-content"
              data-menu={id}
              style={floatingStyles}
            >
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  data-slot="menu-item"
                  disabled={item.disabled}
                  aria-pressed={item.checked}
                  onClick={(event) => {
                    const trigger = event.currentTarget.parentElement?.previousElementSibling;
                    if (trigger instanceof HTMLElement) {
                      trigger.focus();
                    }
                    setOpen(null);
                    item.action();
                  }}
                >
                  <span data-slot="menu-item-indicator">{item.checked ? "✓" : ""}</span>
                  <span>{item.label}</span>
                  {item.shortcut && <kbd className="menu-kbd">{item.shortcut}</kbd>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}
