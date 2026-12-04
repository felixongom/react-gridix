import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsoLayoutEffect } from "./hooks";
import { cx } from "./utils";
import type { TooltipAnimation } from "./types";

export interface TooltipProps {
  /** The element the tooltip belongs to (its screen rectangle when the tooltip was opened). */
  rect: { left: number; top: number; width: number; height: number };
  content: ReactNode;
  animation: TooltipAnimation;
  /** `"auto"`: under the element, or above it when there is no room. */
  placement: "auto" | "top" | "bottom";
  /** False while it fades away (it is removed a moment later). */
  open: boolean;
  theme?: string;
  className?: string;
}

/** Space between the element and the tooltip, and between the tooltip and the window edge. */
const GAP = 6;
const EDGE = 6;

/**
 * A tooltip drawn in `document.body` (the grid can never clip it) at the side of `rect` that has room.
 * It enters with the chosen animation (`rg-tip--<name>`: the row animation names, plus `pop` and `grow`) and fades out when `open` turns false.
 * It does not take the pointer (`pointer-events: none`), so it never steals the hover from the cell below it.
 */
export function Tooltip({ rect, content, animation, placement, open, theme, className }: TooltipProps) {
  // Measured after the first draw: where to put it, and on which side it ended up
  const [pos, setPos] = useState<{ left: number; top: number; side: "top" | "bottom"; originX: number } | null>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);

  useIsoLayoutEffect(() => {
    if (!box) return;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const below = rect.top + rect.height + GAP;
    const above = rect.top - h - GAP;
    const fitsBelow = below + h <= window.innerHeight - EDGE;
    const fitsAbove = above >= EDGE;
    // Wanted side first; the other one when there is no room (and below when neither fits)
    const side: "top" | "bottom" = placement === "top" ? (fitsAbove ? "top" : "bottom") : placement === "bottom" ? (fitsBelow ? "bottom" : "top") : fitsBelow || !fitsAbove ? "bottom" : "top";
    const centre = rect.left + rect.width / 2;
    const left = Math.max(EDGE, Math.min(centre - w / 2, window.innerWidth - w - EDGE));
    setPos({ left, top: side === "bottom" ? Math.max(EDGE, below) : Math.max(EDGE, above), side, originX: centre - left });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, rect.left, rect.top, rect.width, rect.height, placement, content]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={setBox}
      role="tooltip"
      data-rg-theme={theme || undefined}
      data-side={pos?.side}
      className={cx("rg-grid-tip", `rg-tip--${animation}`, open ? "rg-grid-tip--in" : "rg-grid-tip--out", className)}
      style={{
        position: "fixed",
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        // Hidden until it is measured and placed (otherwise it would flash at the corner)
        visibility: pos ? "visible" : "hidden",
        // Zoom-like animations grow from the edge that touches the element
        transformOrigin: pos ? `${pos.originX}px ${pos.side === "bottom" ? "0" : "100%"}` : undefined,
      }}
    >
      {content}
    </div>,
    document.body
  );
}
