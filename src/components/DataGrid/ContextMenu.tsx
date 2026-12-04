import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsoLayoutEffect } from "./hooks";
import { cx } from "./utils";

/** One line of the right-click menu. */
export interface ContextMenuItem {
  /** A name for the item (used as its key, and by `contextMenuItems` to find the built-in ones: "copy", "cut", "paste", "undo", "redo", "insert-above", "insert-below", "delete-rows", "sort-asc", "sort-desc", "sort-clear", "hide-column", "auto-size", "auto-size-all", "reset-state"). */
  id: string;
  label?: ReactNode;
  /** Shown at the right edge, for example "Ctrl+C". Only a hint: it does not set up a shortcut. */
  shortcut?: string;
  disabled?: boolean;
  /** Red text, for things that delete. */
  danger?: boolean;
  /** A thin line instead of an item. */
  separator?: boolean;
  onClick?: () => void;
}

export interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  theme?: string;
  className?: string;
  onClose: () => void;
}

/**
 * The menu that opens on right click. Drawn in `document.body` with `position: fixed` (so the grid can never clip it) and kept inside the window.
 * Keyboard: Up / Down / Home / End move, Enter or Space picks, Esc closes. Clicking anywhere else, scrolling or resizing closes it too.
 */
export function ContextMenu({ x, y, items, theme, className, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const enabled = items.map((it, i) => (!it.separator && !it.disabled ? i : -1)).filter((i) => i >= 0);
  const [active, setActive] = useState(enabled[0] ?? -1);

  // Keep the menu inside the window (measured once it exists)
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPos({
      left: Math.max(4, Math.min(x, window.innerWidth - el.offsetWidth - 4)),
      top: Math.max(4, Math.min(y, window.innerHeight - el.offsetHeight - 4)),
    });
  }, [x, y]);

  // Remember what had the focus, to give it back when the menu closes (so keys like Ctrl+Z keep working in the grid)
  const previous = useRef<Element | null>(typeof document !== "undefined" ? document.activeElement : null);
  useEffect(
    () => () => {
      const el = previous.current as HTMLElement | null;
      if (el && el.isConnected) el.focus?.({ preventScroll: true });
    },
    []
  );

  useEffect(() => {
    ref.current?.focus();
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // `true`: also scrolling inside the grid
    window.addEventListener("mousedown", away);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  const move = (dir: 1 | -1) => {
    if (enabled.length === 0) return;
    const at = enabled.indexOf(active);
    setActive(enabled[(at + dir + enabled.length) % enabled.length]);
  };
  const pick = (i: number) => {
    const it = items[i];
    if (!it || it.disabled || it.separator) return;
    onClose(); // close first: the action may move focus
    it.onClick?.();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Home") setActive(enabled[0] ?? -1);
    else if (e.key === "End") setActive(enabled[enabled.length - 1] ?? -1);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape" || e.key === "Tab") onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      data-rg-theme={theme || undefined}
      className={cx("rg-grid-menu", className)}
      style={{ position: "fixed", left: pos.left, top: pos.top }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((it, i) =>
        it.separator ? (
          <div key={`${it.id}-${i}`} role="separator" className="rg-grid-menu__separator" />
        ) : (
          <div
            key={`${it.id}-${i}`}
            role="menuitem"
            aria-disabled={it.disabled || undefined}
            data-rg-menu-item={it.id}
            className={cx("rg-grid-menu__item", i === active && "rg-grid-menu__item--active", it.disabled && "rg-grid-menu__item--disabled", it.danger && "rg-grid-menu__item--danger")}
            onMouseEnter={() => !it.disabled && setActive(i)}
            onClick={() => pick(i)}
          >
            <span className="rg-grid-menu__label">{it.label}</span>
            {it.shortcut && <span className="rg-grid-menu__shortcut">{it.shortcut}</span>}
          </div>
        )
      )}
    </div>,
    document.body
  );
}
