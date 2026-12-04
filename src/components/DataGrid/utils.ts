import type { ColumnDef, ColumnGroupDef } from "./types";

/** Joins class names, skipping anything falsy. */
export const cx = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(" ");

/**
 * The text shown in a column's header. Boolean columns default to an empty string
 * (so a checkbox column is just the checkbox), every other column to its field name.
 */
export const headerLabel = <T,>(c: ColumnDef<T>) => c.headerName ?? (c.type === "boolean" ? "" : c.type === "sequence" ? "#" : humanize(c.field));

/**
 * Turns a field name into header text: `firstName` and `first_name` both become "First Name", `marks.paper_1` becomes "Marks Paper 1",
 * `userID` becomes "User ID". Used for any column that has no `headerName`.
 */
export function humanize(field: string): string {
  return field
    .replace(/[._\-\s]+/g, " ") // dots, underscores, dashes: word breaks
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2") // camelCase: break before a capital
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2") // "HTMLParser" -> "HTML Parser"
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** A name for screen readers: the visible header text, or the field when the header is empty. */
export const nameOf = <T,>(c: ColumnDef<T>) => headerLabel(c) || c.field;

/**
 * Puts `columns` in the order given by `order` (a list of fields).
 * Columns that are in the list take the places that listed columns had, in the listed order.
 * Columns that are not in the list stay exactly where they were, so a column added later does not jump around.
 */
export function applyColumnOrder<C extends { field: string }>(columns: C[], order: string[] | null | undefined): C[] {
  if (!order || order.length === 0) return columns;
  const rank = new Map<string, number>();
  order.forEach((f, i) => {
    if (!rank.has(f)) rank.set(f, i);
  });
  // The listed columns, sorted by their place in `order`
  const listed = columns.filter((c) => rank.has(c.field)).sort((a, b) => rank.get(a.field)! - rank.get(b.field)!);
  let next = 0;
  // Each slot that held a listed column now takes the next listed one
  return columns.map((c) => (rank.has(c.field) ? listed[next++] : c));
}

/** True for a column group (`{ headerName, children }`), false for a normal column. */
export function isGroupDef<T>(item: ColumnDef<T> | ColumnGroupDef<T>): item is ColumnGroupDef<T> {
  return "children" in item && Array.isArray((item as ColumnGroupDef<T>).children);
}

/** A group as the grid keeps it: with its id, the group it sits in, and where in the tree it is. */
export type FlatGroup<T> = ColumnGroupDef<T> & { groupId: string; parent: string | null };

/**
 * Splits the `columns` prop (columns and groups, groups inside groups) into
 * - `leaves`: the real columns in definition order, each with `defaultColumn` and the `defaults` of its groups applied (own settings win),
 * - `groupOf`: the innermost group of every column,
 * - `defs`: every group by id (with its `parent`),
 * - `chain(groupId)`: the groups from the outermost down to that one, for drawing several header rows.
 */
export function flattenColumns<T>(items: Array<ColumnDef<T> | ColumnGroupDef<T>>, defaultColumn?: Partial<ColumnDef<T>>) {
  const leaves: ColumnDef<T>[] = [];
  const groupOf: Record<string, string | null> = {};
  const defs = new Map<string, FlatGroup<T>>();
  const visit = (item: ColumnDef<T> | ColumnGroupDef<T>, group: string | null, inherited: Partial<ColumnDef<T>>) => {
    if (isGroupDef(item)) {
      const id = item.groupId ?? item.headerName;
      defs.set(id, { ...item, groupId: id, parent: group });
      // What the group hands down: the shortcuts, then `defaults` (which wins over them)
      const own: Partial<ColumnDef<T>> = {};
      (["pinned", "resizable", "filterable", "sortable", "editable", "hidden"] as const).forEach((k) => {
        if (item[k] !== undefined) (own as Record<string, unknown>)[k] = item[k];
      });
      const next = { ...inherited, ...own, ...item.defaults };
      item.children.forEach((child) => visit(child, id, next));
    } else {
      // Order of strength: the column itself, then its groups (nearest first), then the grid's `defaultColumn`
      const leaf = { ...defaultColumn, ...inherited, ...item } as ColumnDef<T>;
      if (leaf.customFilter && item.filterable === undefined && inherited.filterable === undefined && defaultColumn?.filterable === undefined) leaf.filterable = true; // a custom filter implies a filter
      leaves.push(leaf);
      groupOf[item.field] = group;
    }
  };
  items.forEach((item) => visit(item, null, {}));
  const chain = (groupId: string | null): string[] => {
    const out: string[] = [];
    for (let g = groupId; g && defs.has(g); g = defs.get(g)!.parent) out.unshift(g);
    return out;
  };
  return { leaves, groupOf, defs, chain };
}

/** Removes separators at the start or end of a menu and doubled ones, so a menu with parts left out still looks right. */
export function tidySeparators<I extends { separator?: boolean }>(items: I[]): I[] {
  const out: I[] = [];
  for (const it of items) {
    if (it.separator && (out.length === 0 || out[out.length - 1].separator)) continue;
    out.push(it);
  }
  while (out.length && out[out.length - 1].separator) out.pop();
  return out;
}
