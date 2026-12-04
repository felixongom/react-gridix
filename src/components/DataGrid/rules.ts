import type { CSSProperties } from "react";
import type { CellParams, CellRule, CellRuleCondition } from "./types";

/** Compares two values: numbers as numbers, anything else as text. Returns null when they cannot be compared (empty values). */
function compare(a: unknown, b: unknown): number | null {
  if (a === null || a === undefined || a === "") return null;
  if (typeof a === "number" && typeof b === "number") return a - b;
  const na = typeof a === "number" ? a : typeof a === "string" && a.trim() !== "" ? Number(a) : NaN;
  const nb = typeof b === "number" ? b : typeof b === "string" && b.trim() !== "" ? Number(b) : NaN;
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb; // "45" and 50 are compared as numbers
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b));
}

/** Does the condition hold for this cell? An object condition holds when every key in it holds. */
export function matchesCondition<T>(when: CellRuleCondition<T>, params: CellParams<T>): boolean {
  if (typeof when === "function") return !!when(params);
  const v = params.value;
  const isEmpty = v === null || v === undefined || v === "";
  const text = isEmpty ? "" : String(v);
  if (when.empty !== undefined && when.empty !== isEmpty) return false;
  // The number comparisons never hold for an empty cell, so "under 50" does not colour blank marks red (use `empty: true` for that)
  const cmp = (other: unknown) => compare(v, other);
  if (when.gt !== undefined && !((cmp(when.gt) ?? NaN) > 0)) return false;
  if (when.gte !== undefined && !((cmp(when.gte) ?? NaN) >= 0)) return false;
  if (when.lt !== undefined && !((cmp(when.lt) ?? NaN) < 0)) return false;
  if (when.lte !== undefined && !((cmp(when.lte) ?? NaN) <= 0)) return false;
  if (when.eq !== undefined && cmp(when.eq) !== 0) return false;
  if (when.ne !== undefined && cmp(when.ne) === 0) return false;
  if (when.between !== undefined) {
    const lo = cmp(when.between[0]);
    const hi = cmp(when.between[1]);
    if (lo === null || hi === null || lo < 0 || hi > 0) return false;
  }
  if (when.in !== undefined && !when.in.some((o) => compare(v, o) === 0)) return false;
  if (when.contains !== undefined && !text.toLowerCase().includes(when.contains.toLowerCase())) return false;
  if (when.startsWith !== undefined && !text.toLowerCase().startsWith(when.startsWith.toLowerCase())) return false;
  if (when.endsWith !== undefined && !text.toLowerCase().endsWith(when.endsWith.toLowerCase())) return false;
  return true;
}

/** The classes and styles of every rule that holds for the cell, in the order the rules are listed (a later rule wins on the same style key). */
export function applyRules<T>(rules: CellRule<T>[], params: CellParams<T>): { className?: string; style?: CSSProperties } {
  const classes: string[] = [];
  let style: CSSProperties | undefined;
  for (const rule of rules) {
    if (!matchesCondition(rule.when, params)) continue;
    if (rule.className) classes.push(rule.className);
    if (rule.style) style = { ...style, ...rule.style };
  }
  return { className: classes.length ? classes.join(" ") : undefined, style };
}
