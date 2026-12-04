import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsoLayoutEffect } from "./hooks";
import { cx } from "./utils";

export interface ValidationBubbleProps {
  /** The cell the message belongs to. The bubble is drawn above it. */
  anchor: HTMLElement | null;
  message: string;
  /** Replaces the text with your own content (the `renderValidation` prop). The bubble keeps its position and arrow. */
  content?: ReactNode;
  /** Theme name. It is copied onto the bubble so theme variables apply outside the grid (it lives in document.body). */
  theme?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The red message that pops up above a cell whose edit was rejected.
 *
 * It is drawn in `document.body` with `position: fixed` (like the filter popups), so the scrolling
 * grid, the sticky header or a cell's `overflow: hidden` can never clip it. It follows the cell while
 * the page or the grid scrolls, flips below the cell when there is no room above, and hides when
 * the cell is scrolled out of view.
 */
export function ValidationBubble({ anchor, message, content, theme, className, style }: ValidationBubbleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean; arrow: number; hidden: boolean } | null>(null);

  const reposition = useCallback(() => {
    const el = ref.current;
    if (!anchor || !el || !anchor.isConnected) return setPos(null);
    const cell = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const gap = 8; // room for the little arrow

    // Prefer above the cell; go below when the top of the window is too close
    const below = cell.top - h - gap < 4;
    const top = below ? cell.bottom + gap : cell.top - h - gap;
    // Start at the cell's left edge but stay inside the window
    const left = Math.max(8, Math.min(cell.left, window.innerWidth - w - 8));
    // The arrow points at the middle of the cell, clamped to the bubble's width
    const arrow = Math.max(12, Math.min(cell.left + cell.width / 2 - left, w - 12));
    // The cell has scrolled out of the visible part of the window
    const hidden = cell.bottom < 0 || cell.top > window.innerHeight || cell.right < 0 || cell.left > window.innerWidth;
    setPos({ top, left, below, arrow, hidden });
  }, [anchor]);

  // Measure after the first paint of the bubble (its size is only known once it exists)
  useIsoLayoutEffect(() => {
    reposition();
  }, [reposition, message]);

  useEffect(() => {
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true); // true: also fires for scrolling inside the grid
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [reposition]);

  if (!anchor || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={ref}
      role="alert"
      data-rg-theme={theme || undefined}
      data-placement={pos?.below ? "below" : "above"}
      className={cx("rg-grid-validation", className)}
      style={{
        position: "fixed",
        top: pos?.top ?? 0,
        left: pos?.left ?? 0,
        // Invisible until measured, so it never flashes in the wrong place
        visibility: pos && !pos.hidden ? "visible" : "hidden",
        ...({ "--rg-validation-arrow": `${pos?.arrow ?? 16}px` } as CSSProperties),
        ...style,
      }}
    >
      {content ?? message}
    </div>,
    document.body
  );
}
