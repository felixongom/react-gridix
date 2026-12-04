/**
 * The maths behind dragging columns, column groups and rows. Everything here is pure (numbers in, numbers out),
 * so the grid can ask "where would this land?" on every pointer move without touching the DOM.
 *
 * The idea: take the items that are NOT being dragged and lay them out one after the other (as if the dragged item
 * were already lifted out). The dragged item lands in the gap that is closest to it.
 * Because this layout never changes while dragging, the answer is stable and the items do not flicker.
 */

/**
 * Index (0..sizes.length) of the gap the dragged thing belongs in: the gap whose centre is closest to the centre of the
 * dragged thing. `size` is the dragged thing's width (or height) and `center` its centre, measured like the layout of `sizes`.
 * Gap k sits after the first k items, so it spans from the sum of their sizes to that plus `size`.
 */
export function slotIndex(sizes: number[], size: number, center: number): number {
  let best = 0;
  let bestDist = Infinity;
  let x = 0;
  for (let k = 0; k <= sizes.length; k++) {
    const d = Math.abs(x + size / 2 - center);
    if (d < bestDist) {
      best = k;
      bestDist = d;
    }
    x += sizes[k] ?? 0;
  }
  return best;
}

export interface LeafInfo {
  field: string;
  width: number;
  group: string | null;
}

/**
 * Where a dragged single column lands.
 *  - `remaining`: the other columns of the same pinned zone, in order, without the dragged one.
 *  - `size`: the width of the dragged column.
 *  - `center`: where the middle of the dragged column is, in the same coordinates as the layout of `remaining` (starting at 0).
 *  - `outside`: the pointer is over the master header row: the column should go outside of the group, not into it.
 * Returns the gap (`at`) and the group the column joins there.
 */
export function planLeafDrop(remaining: LeafInfo[], size: number, center: number, outside: boolean): { at: number; group: string | null } {
  const k = slotIndex(remaining.map((r) => r.width), size, center);
  const L = remaining[k - 1];
  const R = remaining[k];
  const gl = L?.group ?? null;
  const gr = R?.group ?? null;

  // Between two members of the same group: inside it, unless the pointer is on the master header (then just outside it)
  if (gl && gl === gr) {
    if (!outside) return { at: k, group: gl };
    let a = k - 1;
    while (a > 0 && remaining[a - 1].group === gl) a--;
    let b = k;
    while (b < remaining.length - 1 && remaining[b + 1].group === gl) b++;
    const start = remaining.slice(0, a).reduce((s, r) => s + r.width, 0);
    const end = remaining.slice(0, b + 1).reduce((s, r) => s + r.width, 0);
    return { at: center < (start + end) / 2 ? a : b + 1, group: null };
  }
  // Same group on both sides or no group at all next to it
  if (gl === gr) return { at: k, group: gl };
  // On the edge between two different groups (or a group and a loose column): the dragged column's centre picks a side
  if (outside) return { at: k, group: null };
  const boundary = remaining.slice(0, k).reduce((s, r) => s + r.width, 0);
  return { at: k, group: center < boundary + size / 2 ? gl : gr };
}

/** Where a dragged group (all its columns at once) lands: the index in `remaining` where its columns are inserted. */
export function planGroupDrop(remaining: LeafInfo[], size: number, center: number): number {
  // Items are whole groups or single loose columns
  const starts: number[] = [];
  const sizes: number[] = [];
  remaining.forEach((r, i) => {
    if (i > 0 && r.group && remaining[i - 1].group === r.group) sizes[sizes.length - 1] += r.width;
    else {
      starts.push(i);
      sizes.push(r.width);
    }
  });
  const k = slotIndex(sizes, size, center);
  return k < starts.length ? starts[k] : remaining.length;
}

/**
 * Puts `moving` into `order` (a list of fields) at gap `at` of `remaining` (the visible fields without the moving ones).
 * Hidden fields stay where they are; the moving ones go right before the field the gap is in front of, or after the last one.
 */
export function insertAt(order: string[], moving: string[], remaining: string[], at: number): string[] {
  const rest = order.filter((f) => !moving.includes(f));
  let index: number;
  if (remaining.length === 0) index = rest.length;
  else if (at < remaining.length) index = rest.indexOf(remaining[at]);
  else index = rest.indexOf(remaining[remaining.length - 1]) + 1;
  rest.splice(index, 0, ...moving);
  return rest;
}
