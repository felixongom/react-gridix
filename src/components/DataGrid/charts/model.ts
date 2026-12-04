/**
 * Charts: the data model. Everything here is plain functions and types (no React), so it can be tested on its own.
 *
 * A chart is described by a `ChartSpec` (what to draw, how it is named and coloured, where its window sits).
 * `buildChartData` turns a spec plus the grid's rows into numbers (`ChartData`) that the renderer draws.
 */

/** The chart types the popup can switch between. */
export type ChartType = "column" | "bar" | "line" | "area" | "stacked" | "pie" | "donut" | "scatter" | "radar";

export const ALL_CHART_TYPES: ChartType[] = ["column", "bar", "line", "area", "stacked", "pie", "donut", "scatter", "radar"];

export const CHART_TYPE_LABEL: Record<ChartType, string> = {
  column: "Column",
  bar: "Bar",
  line: "Line",
  area: "Area",
  stacked: "Stacked",
  pie: "Pie",
  donut: "Donut",
  scatter: "Scatter",
  radar: "Radar",
};

export type LegendPosition = "top" | "bottom" | "left" | "right" | "none";

/** Ready-made colour sets. A series without its own colour takes the next one of the palette. */
export const PALETTES: Record<string, string[]> = {
  default: ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#84cc16", "#f97316"],
  pastel: ["#a5b4fc", "#7dd3fc", "#6ee7b7", "#fcd34d", "#fca5a5", "#c4b5fd", "#f9a8d4", "#5eead4", "#bef264", "#fdba74"],
  vivid: ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#db2777", "#65a30d", "#ea580c", "#4b5563"],
  mono: ["#1e293b", "#475569", "#64748b", "#94a3b8", "#cbd5e1", "#334155", "#6b7280", "#9ca3af", "#d1d5db", "#111827"],
};

/** Everything that describes one chart. Plain data, so it can be saved with `JSON.stringify`. */
export interface ChartSpec {
  id: string;
  type: ChartType;
  /** The columns drawn as series (for a scatter chart the first one is the X axis). */
  fields: string[];
  /** The column whose text names each category. Without it the categories are numbered 1, 2, 3... */
  labelField?: string;
  /** The rows charted, by row id. */
  rowIds: (string | number)[];
  title: string;
  xTitle: string;
  yTitle: string;
  /** Series names typed on the chart, by field. */
  names: Record<string, string>;
  /** Category names typed on the chart, by row id. */
  labels: Record<string, string>;
  /** Series colours picked on the chart, by field. */
  colors: Record<string, string>;
  /** Hidden by clicking the legend: a field, or `c:<rowId>` for a category of a pie. */
  hidden: string[];
  /** Categories removed from the chart (row ids). The rows stay in the grid. */
  removedRows: (string | number)[];
  legend: LegendPosition;
  dataLabels: boolean;
  gridLines: boolean;
  /** Axis limits. Empty means automatic. */
  min?: number;
  max?: number;
  /** Decimal places of the numbers shown. Default: as needed. */
  decimals?: number;
  palette: string;
  /** Window placement in the page, in pixels. Ignored when `docked`. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Shown under the grid instead of floating. */
  docked: boolean;
  /** Fills the browser window (with a margin). The size it had comes back when this is switched off. */
  maximised?: boolean;
}

/** What the renderer draws. */
export interface ChartData {
  /** One entry per category, in order. */
  ids: (string | number)[];
  labels: string[];
  series: ChartSeries[];
  /** True when there is nothing to draw (no numeric column, or all rows removed). */
  empty: boolean;
}
export interface ChartSeries {
  field: string;
  name: string;
  color: string;
  hidden: boolean;
  values: (number | null)[];
}

/** One row as the chart builder needs it. */
export interface ChartRow {
  id: string | number;
  /** The raw value of a column. */
  get: (field: string) => unknown;
  /** The text of a column's cell. */
  text: (field: string) => string;
}

/** The text of a field that has no column header to ask: `first_name` becomes "First Name". */
export const nameOfField = (field: string, headerOf?: (field: string) => string) => (headerOf ? headerOf(field) : field);

/** A value as a finite number, or null. Text like "1,200" or "45%" counts; booleans and empty cells do not. */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const s = v.replace(/[,\s%]/g, "");
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** The series colour: its own pick, else the palette in order. */
export function colorFor(spec: ChartSpec, field: string, index: number): string {
  const set = PALETTES[spec.palette] ?? PALETTES.default;
  return spec.colors[field] ?? set[index % set.length];
}
/** Colour of a category (pie slices, radar spokes): the palette in order. */
export function categoryColor(spec: ChartSpec, index: number): string {
  const set = PALETTES[spec.palette] ?? PALETTES.default;
  return set[index % set.length];
}

/** Builds the numbers of a chart from its spec and the rows now in the grid (so edits show up at once). */
export function buildChartData(spec: ChartSpec, rowsById: Map<string | number, ChartRow>, headerOf: (field: string) => string): ChartData {
  const removed = new Set(spec.removedRows.map(String));
  const rows = spec.rowIds.filter((id) => !removed.has(String(id))).map((id) => rowsById.get(id)).filter((r): r is ChartRow => !!r);
  const labels = rows.map((r, i) => spec.labels[String(r.id)] ?? (spec.labelField ? r.text(spec.labelField) : String(i + 1)));
  const series: ChartSeries[] = spec.fields.map((field, i) => ({
    field,
    name: spec.names[field] ?? nameOfField(field, headerOf),
    color: colorFor(spec, field, i),
    hidden: spec.hidden.includes(field),
    values: rows.map((r) => toNumber(r.get(field))),
  }));
  return { ids: rows.map((r) => r.id), labels, series, empty: rows.length === 0 || series.length === 0 };
}

/**
 * Chooses the series and the labels for a block of columns: numeric columns become series, the first other
 * column names the categories. `isNumber` says whether a column is numeric (given its field).
 */
export function pickFields(fields: string[], isNumber: (field: string) => boolean): { series: string[]; labelField?: string } {
  const series = fields.filter(isNumber);
  const labelField = fields.find((f) => !isNumber(f));
  return { series, labelField };
}

/** The empty chart with sensible defaults; `patch` overrides. */
export function newSpec(id: string, patch: Partial<ChartSpec> = {}): ChartSpec {
  return {
    id,
    type: "column",
    fields: [],
    rowIds: [],
    title: "",
    xTitle: "",
    yTitle: "",
    names: {},
    labels: {},
    colors: {},
    hidden: [],
    removedRows: [],
    legend: "bottom",
    dataLabels: false,
    gridLines: true,
    palette: "default",
    x: 80,
    y: 80,
    w: 560,
    h: 400,
    docked: false,
    ...patch,
  };
}

/* ------------------------------ axis maths ------------------------------ */

/** "Nice" axis ticks: a step of 1, 2, 5 times a power of ten, covering [min, max] with about `count` ticks. */
export function niceScale(min: number, max: number, count = 5): { min: number; max: number; ticks: number[]; step: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1], step: 1 };
  if (min === max) {
    if (min === 0) max = 1;
    else {
      const pad = Math.abs(min) * 0.1 || 1;
      min -= pad;
      max += pad;
    }
  }
  const raw = (max - min) / Math.max(1, count);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const frac = raw / pow;
  const step = (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10) * pow;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return { min: lo, max: hi, ticks, step };
}

/** A number as text with `decimals` places (or as few as needed), with thousands separators. */
export function formatNumber(n: number, decimals?: number): string {
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString(undefined, decimals === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** The smallest and largest value over the visible series (stacked: of the running totals). */
export function valueRange(data: ChartData, stacked: boolean): { min: number; max: number } {
  const vis = data.series.filter((s) => !s.hidden);
  let min = Infinity;
  let max = -Infinity;
  if (stacked) {
    for (let i = 0; i < data.labels.length; i++) {
      let pos = 0;
      let neg = 0;
      for (const s of vis) {
        const v = s.values[i] ?? 0;
        if (v >= 0) pos += v;
        else neg += v;
      }
      max = Math.max(max, pos);
      min = Math.min(min, neg);
    }
  } else {
    for (const s of vis) for (const v of s.values) if (v !== null) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  }
  if (!Number.isFinite(min)) return { min: 0, max: 1 };
  return { min, max };
}

/* --------------------------- the in-cell charts --------------------------- */

/** The kinds of chart that fit inside a cell. */
export type CellChartType = "line" | "area" | "bar" | "winloss" | "progress" | "pie";

/** A cell chart's values as a list of numbers (anything that is not a number is skipped). */
export function cellNumbers(input: unknown): number[] {
  if (typeof input === "number") return Number.isFinite(input) ? [input] : [];
  if (typeof input === "string") {
    const parts = input.includes(",") || input.includes(" ") || input.includes(";") ? input.split(/[,;\s]+/) : [input];
    return parts.map(toNumber).filter((n): n is number => n !== null);
  }
  if (Array.isArray(input)) return input.map(toNumber).filter((n): n is number => n !== null);
  return [];
}
