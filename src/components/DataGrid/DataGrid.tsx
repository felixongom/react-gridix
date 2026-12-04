import { createPortal } from "react-dom";
import {
  Fragment,
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { DateEditor } from "./DateEditor";
import { ValidationBubble } from "./ValidationBubble";
import { Checkbox } from "../Checkbox/Checkbox";
import { ColumnFilter } from "./ColumnFilter";
import { ColumnMenu } from "./ColumnMenu";
import { downloadBlob, downloadCsv, toCsv } from "./csv";
import { ExportMenu, exportButtonLabel, type ExportScopeChoice, type MenuScope } from "./ExportMenu";
import { buildPdf } from "./pdf";
import { zipFiles } from "./zip";
import { readGridStyle } from "./gridStyle";
import { SortArrow, SortTurn } from "./SortArrow";
import { buildXlsx, type XlsxColumn, type XlsxValue } from "./xlsx";
import { formatDate, fromISODate, parseISODate, toISODate } from "./dates";
import { buildOptions, isFilterActive, matchesFilter, resolveFilterKind } from "./filters";
import { useControlled, useIsoLayoutEffect } from "./hooks";
import { getByPath, setByPath } from "./paths";
import { applyColumnOrder, cx, flattenColumns, headerLabel, nameOf, tidySeparators, type FlatGroup } from "./utils";
import { applyRules } from "./rules";
import { parseTsv, toTsv } from "./clipboard";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { Tooltip } from "./Tooltip";
import { insertAt, planGroupDrop, planLeafDrop, slotIndex, type LeafInfo } from "./layout";
import { ChartWindow, type ChartColumnInfo } from "./charts/ChartWindow";
import { useCharts } from "./charts/useCharts";
import { Sparkline } from "./charts/Sparkline";
import { ALL_CHART_TYPES, buildChartData, cellNumbers, newSpec, toNumber, type ChartRow, type ChartSpec } from "./charts/model";
import "./datagrid.css";
import "./themes.css";
import type {
  CellEditableParams,
  CellEditEvent,
  CellEditSource,
  ContextMenuContext,
  GridState,
  PasteCellsEvent,
  CellParams,
  ColumnDef,
  ColumnGroupDef,
  FooterRowOptions,
  ColumnGroupHeaderParams,
  ColumnDragEndEvent,
  DataGridProps,
  ValidationResult,
  EmptyReason,
  ExportFormat,
  ExportOptions,
  PdfExportOptions,
  ChartOptions,
  ChartRequest,
  FilterOption,
  FilterValue,
  GridQuery,
  GridSlot,
  MoveDirection,
  RowAnimationName,
  SortModel,
} from "./types";

type AnyRow = Record<string, any>;

/** One undo step. Rows and cells are remembered by id, so the step still fits after rows were moved or sorted. */
type HistoryItem<T> =
  | { kind: "cells"; edits: { id: string | number; field: string; oldValue: unknown; newValue: unknown }[] }
  | { kind: "insert"; items: { id: string | number; row: T; index: number }[] } // rows that were added
  | { kind: "remove"; items: { id: string | number; row: T; index: number }[] }; // rows that were deleted

/** A row together with its position in the data array and its id. */
interface Entry<T> {
  row: T;
  /** Index in the grid's data array (not the position on screen). */
  index: number;
  id: string | number;
}

/**
 * A row that has just been removed from the list (filtered out, deleted ...). It stays on screen, played
 * with its exit animation, and is then dropped. `afterId` is the row it sat below, so it keeps its place.
 */
interface Ghost<T> {
  id: string | number;
  entry: Entry<T>;
  /** Id of the row (or ghost) just above it; null when it was first. */
  afterId: string | number | null;
  /** Position among the rows that left together (for the stagger). */
  batch: number;
}

/** Something drawn in the table body: a live row, or a leaving one. */
type BodyItem<T> = { kind: "row"; entry: Entry<T>; i: number } | { kind: "ghost"; ghost: Ghost<T> };

/** Puts the leaving rows back between the rows they sat between. Ghosts whose anchor is gone go to the end. */
function interleave<T>(rows: Entry<T>[], ghosts: Ghost<T>[]): BodyItem<T>[] {
  if (ghosts.length === 0) return rows.map((entry, i) => ({ kind: "row", entry, i }));
  const byAnchor = new Map<string | number | null, Ghost<T>[]>();
  for (const g of ghosts) byAnchor.set(g.afterId, [...(byAnchor.get(g.afterId) ?? []), g]);
  const out: BodyItem<T>[] = [];
  const done = new Set<string | number>();
  const emit = (anchor: string | number | null) => {
    for (const g of byAnchor.get(anchor) ?? []) {
      if (done.has(g.id)) continue; // guards against a loop
      done.add(g.id);
      out.push({ kind: "ghost", ghost: g });
      emit(g.id); // rows that left below a leaving row
    }
  };
  emit(null);
  rows.forEach((entry, i) => {
    out.push({ kind: "row", entry, i });
    emit(entry.id);
  });
  ghosts.forEach((g) => !done.has(g.id) && out.push({ kind: "ghost", ghost: g }));
  return out;
}

/** True when the user asked the system for less motion. */
const prefersReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The cell that is being edited. */
interface EditState {
  id: string | number;
  field: string;
  draft: unknown;
  /** Counter value of the edit session, used to ignore late blur events from a closed editor. */
  session: number;
  select: "all" | "end";
  invalid: boolean;
}

/** Width of the selection (checkbox) column. */
/** Are two `loadRowsKey` values the same? Arrays and plain objects are compared by their contents, one level deep. */
function sameKey(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Stands in for `rows` while it is undefined / null. One shared array, so its identity never changes. */
const NO_ROWS: never[] = [];
const SELECT_W = 38;
/** Width of the handle cell that `reorderableRows` adds at the start of every row. */
const DRAG_W = 28;
/** Easing of the column slide: fast at first, gentle at the end. */
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Width of the cell with the chevron that `renderDetail` adds at the start of every row. */
const EXPAND_W = 32;
/** Width used for a column that has no width yet when the user starts resizing. */
const DEFAULT_COL_W = 150;
/** Dragging a resizable column narrower than this many pixels closes it completely (width 0). */
const COLLAPSE_SNAP = 8;
/** Size of the fill handle in pixels; it is centred on the corner of the selection. */
const FILL_HANDLE = 9;
/** How many rows Page Up / Page Down jump with keyboard navigation. */
const PAGE_STEP = 10;

const cellKey = (id: string | number, field: string) => `${typeof id}:${id}\u0000${field}`;

/** The text a cell shows: valueFormatter first, then the built-in formats for booleans and dates. */
function displayValue<T extends AnyRow>(col: ColumnDef<T>, row: T, index = -1): string {
  const value = getByPath(row, col.field);
  if (col.valueFormatter) {
    // A formatter may return a number, null or undefined by mistake (e.g. `v === 0 ? "" : v`): always hand back text.
    // It gets the same params as `cellRenderer` (without the formatted text, which is what it makes).
    const out: unknown = col.valueFormatter({ value, row, rowIndex: index, field: col.field, column: col });
    return out === null || out === undefined ? "" : String(out);
  }
  if (col.type === "boolean" && typeof value === "boolean") return value ? "Yes" : "No";
  if (col.type === "date") return formatDate(value, col.dateLocale, col.dateFormat);
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toLocaleDateString();
  return String(value);
}

/** Is a custom filter's value set? Its own `isActive` decides; by default anything but nothing, "" or an empty list counts. */
function customActive(f: NonNullable<ColumnDef<any>["customFilter"]>, v: unknown): boolean {
  if (v === undefined || v === null) return false; // `isActive` is never called with nothing
  if (f.isActive) return !!f.isActive(v);
  return !(v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0));
}

/** Default sort order of two non-empty values. Dates compare by day, numbers by size, the rest as text. */
function defaultCompare(a: unknown, b: unknown, col: ColumnDef<any>): number {
  if (col.type === "date") {
    const x = toISODate(a) ?? "";
    const y = toISODate(b) ?? "";
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

const toSortList = (s: SortModel | SortModel[] | null | undefined): SortModel[] => (!s ? [] : Array.isArray(s) ? s : [s]);

/** True when a date <input> holds text the browser cannot turn into a date yet (half-typed). */
const isBadDateInput = (el: HTMLInputElement) => el.type === "date" && el.validity.badInput;

export function DataGrid<T extends AnyRow = AnyRow>({
  columns: columnsProp,
  rows: rowsProp,
  loadRows,
  loadRowsKey,
  getRowId,
  editable = false,
  enterMovesDown = true,
  onCellEdit,
  onValidationError,
  renderValidation,
  onRowsChange,
  undoRedo = false,
  stateKey,
  stateParts,
  onStateChange,
  renderDetail,
  expandedRowIds,
  defaultExpandedRowIds,
  onExpandedRowsChange,
  groupBy,
  groupRenderer,
  defaultGroupsCollapsed = false,
  onGroupToggle,
  cellSelection = false,
  onCellSelectionChange,
  clipboard = false,
  onCopyCells,
  onPasteCells,
  createRow,
  fill = false,
  defaultColumn,
  collapsedGroups,
  defaultCollapsedGroups,
  onGroupCollapse,
  onColumnsDelete,
  headerActionScope = "page",
  chart,
  onChartChange,
  tooltipAnimation = "fade",
  tooltipDelay = 400,
  tooltipPlacement = "auto",
  onFill,
  footerRow,
  contextMenu = false,
  contextMenuItems,
  onRowAdd,
  onRowsDelete,
  rowSelection = false,
  selectedRowIds,
  defaultSelectedRowIds,
  onSelectionChange,
  isRowSelectable,
  sort: sortProp,
  defaultSort = null,
  onSortChange,
  onViewChange,
  multiSort = false,
  searchable = false,
  searchPlaceholder = "Search…",
  search: searchProp,
  onSearchChange,
  filters: filtersProp,
  onFiltersChange,
  pagination = false,
  paginationPosition = "bottom",
  showToolbar: allowToolbar = true,
  showFooter = true,
  pageSize: initialPageSize = 10,
  pageSizeOptions = [5, 10, 25, 50],
  page: pageProp,
  onPageChange,
  onPageSizeChange,
  serverSide = false,
  rowCount,
  onQueryChange,
  queryDebounce = 250,
  filterDebounce = 300,
  loading: loadingProp,
  loadingRows,
  skeletonRow,
  errorMessage = "Could not load the data.",
  columnMenu = false,
  onColumnVisibilityChange,
  reorderableColumns = false,
  columnMoveAnimation = true,
  columnOrder,
  defaultColumnOrder,
  onColumnOrderChange,
  columnGroups,
  defaultColumnGroups,
  onColumnGroupsChange,
  onColumnDragStart,
  onColumnDragEnd,
  reorderableRows = false,
  onRowMove,
  onRowDragStart,
  onRowDragEnd,
  rowMoveAnimation = true,
  keyboardNavigation = false,
  virtualize = false,
  rowHeight = 40,
  overscan = 6,
  exportable = false,
  onExportError,
  apiRef,
  onRowClick,
  toolbar,
  emptyMessage = "No rows to show",
  emptyComponent,
  sortIndicator = "default",
  sortIndicatorRotate = true,
  striped = false,
  stripeColors,
  checkboxVariant = "native",
  animateRows = true,
  rowAnimation,
  rowAnimationDuration,
  rowAnimationStagger,
  rowAnimationClassName,
  rowExitAnimationClassName,
  theme,
  maxHeight,
  stickyToolbar = false,
  stickyHeader = false,
  stickyOffset = 0,
  scrollbar = "thin",
  className,
  style,
  classNames = {},
  styles = {},
  rowClassName,
  rowStyle,
}: DataGridProps<T>) {
  /** className + style for one named part of the grid (the `classNames` / `styles` props). */
  const slot = (name: GridSlot, base: string) => ({
    className: cx(base, classNames[name]),
    style: styles[name],
  });

  // ==========================================================================================
  // State
  // ==========================================================================================

  // The grid keeps its own copy of the rows so that edits show immediately. It copies again
  // whenever the `rows` prop changes identity (new array from your state, new page from the server).
  // `rows` may be undefined / null while the data is on its way: that counts as "not loaded yet" (skeleton)
  const rows = rowsProp ?? (NO_ROWS as T[]);
  const rowsNotLoaded = rowsProp == null && !loadRows;
  const undoStack = useRef<HistoryItem<T>[]>([]);
  const redoStack = useRef<HistoryItem<T>[]>([]);
  const [data, setData] = useState<T[]>(rows);
  const dataRef = useRef<T[]>(rows);
  // Copy a new `rows` prop during the render itself (not in an effect after it): with an effect, the first render after
  // `loading` turns false still holds the OLD rows, so the grid painted an empty table for a moment before the rows.
  const [seenRows, setSeenRows] = useState(rows);
  if (rows !== seenRows) {
    // New rows from outside (not just the array we gave to onRowsChange coming back) make the old history meaningless
    if (rows !== dataRef.current) {
      undoStack.current = [];
      redoStack.current = [];
    }
    setSeenRows(rows);
    setData(rows);
    dataRef.current = rows;
  }
  const applyData = (next: T[]) => {
    dataRef.current = next;
    setData(next);
  };
  const applyDataRef = useRef(applyData);
  applyDataRef.current = applyData;

  // Each of these can be controlled from outside (pass the prop) or left to the grid.
  const [search, setSearch] = useControlled(searchProp, "", onSearchChange);
  const [filters, setFilters] = useControlled<Record<string, FilterValue>>(filtersProp, {}, onFiltersChange);
  const [rawSort, setSort] = useControlled<SortModel[]>(sortProp, toSortList(defaultSort), onSortChange);
  // Be forgiving about what the app passes: a single { field, direction } object, null, or empty / broken
  // entries (undefined, strings, ...) are cleaned up instead of crashing the grid.
  const sort = useMemo(
    () => toSortList(rawSort as SortModel | SortModel[] | null | undefined).filter((s) => !!s && typeof s.field === "string" && (s.direction === "asc" || s.direction === "desc")),
    [rawSort]
  );
  const [page, setPage] = useControlled(pageProp, 0, onPageChange);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const changePageSize = (n: number) => {
    setPageSizeState(n);
    onPageSizeChange?.(n);
  };

  // The `columns` prop may hold column groups: split it into the real columns and the group definitions
  const flat = useMemo(() => flattenColumns(columnsProp, defaultColumn), [columnsProp, defaultColumn]);
  const columns = flat.leaves;

  // Columns the user (or `hidden: true`) took out of the view
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(columns.filter((c) => c.hidden).map((c) => c.field)));
  const toggleColumn = (field: string, hide: boolean) => {
    const next = new Set(hidden);
    if (hide) next.add(field);
    else next.delete(field);
    // The column slides shut (or open) instead of jumping
    if (hide !== hidden.has(field)) runColAnim(new Set(hide ? [field] : []), new Set(hide ? [] : [field]));
    setHidden(next);
    onColumnVisibilityChange?.([...next]);
  };

  // Columns taken out with "Delete column" in the header menu (the data is untouched; `resetState` brings them back)
  const [deleted, setDeleted] = useState<Set<string>>(() => new Set());
  // Deleted columns that are still sliding shut: they stay in the table until the animation ends
  const [deleting, setDeleting] = useState<Set<string>>(() => new Set());

  // Column widths set by dragging. Empty until the user resizes something.
  const [widths, setWidths] = useState<Record<string, number>>({});

  // ==========================================================================================
  // Column layout: the order of the columns, which group each one is in, and moving them by dragging
  // ==========================================================================================

  // `columnOrder` / `columnGroups` control these from outside; otherwise the grid keeps them (starting at the `default...` props)
  const [orderValue, setOrderValue] = useControlled<string[] | null>(columnOrder, defaultColumnOrder ?? null);
  const [groupValue, setGroupValue] = useControlled<Record<string, string | null> | null>(columnGroups, defaultColumnGroups ?? null);

  // Master headers that are collapsed: the columns with `hideWhenCollapsed` inside them are out of the view
  const [collapsedValue, setCollapsedValue] = useControlled<string[]>(
    collapsedGroups,
    defaultCollapsedGroups ?? [...flat.defs.values()].filter((g) => g.defaultCollapsed).map((g) => g.groupId)
  );
  const collapsedSet = useMemo(() => new Set(collapsedValue), [collapsedValue]);
  // Columns that just came back (a group was expanded): they fade in
  const [entering, setEntering] = useState<Set<string>>(() => new Set());
  // Collapsing or expanding a master header animates the columns' widths: `out` are leaving (kept in the table until
  // they reach width 0), `inn` are coming back; `t` runs from 0 to 1.
  const [colAnim, setColAnim] = useState<{ out: Set<string>; inn: Set<string>; t: number } | null>(null);
  const colAnimRaf = useRef(0);

  /**
   * While a column is dragged the grid already shows the layout it would have after the drop: the other columns
   * slide aside and leave a gap. This is that layout (null when nothing is dragged).
   */
  const [preview, setPreview] = useState<{ order: string[]; groups: Record<string, string | null> } | null>(null);

  /** `columns` in the order the user chose. Everything below (header, cells, menu, exports) uses this. */
  const ordered = useMemo(
    () => applyColumnOrder(columns.filter((c) => !deleted.has(c.field) || deleting.has(c.field)), preview ? preview.order : orderValue),
    [columns, preview, orderValue, deleted, deleting]
  );

  /** The group a column is in now: what the user dragged it to, else the group of its definition. Null = no group. */
  const groupOf = (field: string): string | null => {
    const map = preview ? preview.groups : groupValue;
    const g = map && field in map ? map[field] : flat.groupOf[field] ?? null;
    return g && flat.defs.has(g) ? g : null;
  };

  /** What is being dragged now (a column, or a whole group): its fields. The cells of these fields draw as a gap. */
  const [drag, setDrag] = useState<{ type: "column" | "group"; fields: string[] } | null>(null);
  const ghostEl = useRef<HTMLElement | null>(null); // the faint copy that follows the pointer
  const suppressClick = useRef(false); // the click that ends a drag must not sort the column
  const dragCleanup = useRef<(() => void) | null>(null);
  const headerFocus = useRef<string | null>(null); // keep focus on a header that was moved with the keyboard

  /** Pinned columns only move inside their own zone (left, normal, right). */
  const zoneOf = (c: ColumnDef<T>) => (c.pinned === "left" ? "left" : c.pinned === "right" ? "right" : "mid");
  const canReorder = (c: ColumnDef<T>) => reorderableColumns && c.reorderable !== false;

  // Where every header was before a move, so the columns can slide from there to their new places
  const slideFrom = useRef<Map<string, number> | null>(null);
  const rememberColumnPositions = () => {
    if (!columnMoveAnimation) return;
    const m = new Map<string, number>();
    thEls.current.forEach((el, f) => m.set(f, el.getBoundingClientRect().left));
    slideFrom.current = m;
    setTimeout(() => (slideFrom.current = null), 150); // never keep an old snapshot for a later, unrelated change
  };

  /** Stores a new layout (a drop, the keyboard or the api) and tells the app about what changed. */
  const commitLayout = (order: string[] | null, groups: Record<string, string | null> | null) => {
    setOrderValue(order);
    onColumnOrderChange?.(order ?? columns.map((c) => c.field));
    setGroupValue(groups);
    onColumnGroupsChange?.(groups ?? { ...flat.groupOf });
  };

  /** The group of every column in the current layout. */
  const currentGroups = () => Object.fromEntries(columns.map((c) => [c.field, groupOf(c.field)])) as Record<string, string | null>;

  // ---- shared by column and row drags -------------------------------------------------------

  /**
   * Draws a faint copy of the cells in `els` that follows the pointer (a picture of the whole column or row being dragged).
   * It lives inside the grid, so the theme variables and cell styles apply to it. Returns where the pointer holds it.
   */
  const buildGhost = (els: HTMLElement[], x: number, y: number) => {
    const rects = els.map((el) => el.getBoundingClientRect());
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const box = document.createElement("div");
    box.className = "rg-grid__drag-ghost";
    box.style.width = `${Math.max(...rects.map((r) => r.right)) - left}px`;
    box.style.height = `${Math.max(...rects.map((r) => r.bottom)) - top}px`;
    els.forEach((el, i) => {
      const r = rects[i];
      const copy = el.cloneNode(true) as HTMLElement;
      // A copy must not be found by the grid (cells are looked up by data attributes) or behave like a pinned / selected cell
      ["data-rg-field", "data-rg-group", "data-rg-row", "data-rg-row-handle", "tabindex", "id"].forEach((a) => copy.removeAttribute(a));
      copy.classList.remove("rg-grid__pinned", "rg-grid__pinned--left", "rg-grid__pinned--right", "rg-grid__pinned--edge", "rg-grid__td--active", "rg-grid__th--dragging", "rg-grid__col--dragging");
      copy.classList.add(el.tagName === "TH" ? "rg-grid__ghost-th" : "rg-grid__ghost-td");
      Object.assign(copy.style, {
        position: "absolute", left: `${r.left - left}px`, top: `${r.top - top}px`, right: "auto", margin: "0",
        width: `${r.width}px`, height: `${r.height}px`, display: "block", overflow: "hidden",
      });
      box.appendChild(copy);
    });
    rootRef.current?.appendChild(box);
    ghostEl.current = box;
    const grab = { x: x - left, y: y - top };
    box.style.transform = `translate(${x - grab.x}px, ${y - grab.y}px)`;
    return grab;
  };
  const moveGhost = (x: number, y: number, grab: { x: number; y: number }) => {
    if (ghostEl.current) ghostEl.current.style.transform = `translate(${x - grab.x}px, ${y - grab.y}px)`;
  };
  const removeDragPicture = () => {
    ghostEl.current?.remove();
    ghostEl.current = null;
  };

  /** Near an edge of the grid: scroll so far away columns or rows can be reached while dragging. */
  const autoScroll = (ev: { clientX: number; clientY: number }, axis: "x" | "y") => {
    const box = scrollRef.current;
    if (!box) return;
    const jump = (dx: number, dy: number) => box.scrollBy({ left: dx, top: dy, behavior: "instant" as ScrollBehavior });
    const r = box.getBoundingClientRect();
    if (axis === "x") {
      if (ev.clientX < r.left + 40) jump(-14, 0);
      else if (ev.clientX > r.right - 40) jump(14, 0);
      return;
    }
    const headH = theadRef.current?.offsetHeight ?? 0;
    if (box.scrollHeight > box.clientHeight + 1) {
      if (ev.clientY < r.top + headH + 30) jump(0, -14);
      else if (ev.clientY > r.bottom - 30) jump(0, 14);
    } else if (typeof window !== "undefined") {
      // The grid has no scroll box of its own: the page scrolls
      if (ev.clientY < 40) window.scrollBy(0, -14);
      else if (ev.clientY > window.innerHeight - 40) window.scrollBy(0, 14);
    }
  };

  /**
   * One pointer drag: waits until the pointer moved 5px (so a plain click still works), then calls `begin` once,
   * `move` on every pointer move and `end` once. Esc or a cancelled pointer ends it with `commit = false`.
   */
  const runDrag = (
    e: ReactPointerEvent<HTMLElement>,
    h: { begin: (x: number, y: number) => boolean | void; move: (ev: PointerEvent) => void; end: (commit: boolean) => void }
  ) => {
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    const body = document.body;
    const before = { cursor: body.style.cursor, select: body.style.userSelect };
    const detach = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      dragCleanup.current = null;
    };
    const onMove = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        if (h.begin(startX, startY) === false) return detach(); // nothing to drag
        active = true;
        body.style.cursor = "grabbing";
        body.style.userSelect = "none";
      }
      h.move(ev);
    };
    const finish = (commit: boolean) => {
      detach();
      if (!active) return;
      active = false;
      body.style.cursor = before.cursor;
      body.style.userSelect = before.select;
      suppressClick.current = true; // the click after the drop must not sort
      setTimeout(() => (suppressClick.current = false), 150);
      h.end(commit);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: globalThis.KeyboardEvent) => ev.key === "Escape" && finish(false); // Esc drops the drag
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    dragCleanup.current = () => finish(false);
  };

  // ---- dragging a column or a whole group ---------------------------------------------------

  /**
   * Drag a header cell (a column's, or a group's master header). The other columns move aside as the pointer passes them
   * and leave a gap where the dragged column would land. A column can leave its group, or join another one:
   * over the master header row it goes outside the group, over the column headers it goes inside.
   */
  const startColumnDrag = (
    e: ReactPointerEvent<HTMLElement>,
    what: { type: "column"; col: ColumnDef<T> } | { type: "group"; id: string; leaves: ColumnDef<T>[]; el: HTMLElement }
  ) => {
    // Touch works too: reorderable headers have `touch-action: none` (see the CSS), so a finger drag on a header is a column drag
    if (!reorderableColumns || e.button !== 0) return;
    if (what.type === "column" ? !canReorder(what.col) : flat.defs.get(what.id)?.reorderable === false) return;
    // Buttons, inputs and the resize handle inside the header keep their own behaviour
    if ((e.target as HTMLElement).closest("button, input, select, textarea, a, .rg-grid__resizer")) return;

    const leaves = what.type === "column" ? [what.col] : what.leaves;
    const moving = leaves.map((c) => c.field);
    const zone = zoneOf(leaves[0]);
    // Everything measured here stays fixed for the whole drag: the layout of the OTHER columns never changes, so the answer is stable
    const baseOrdered = ordered;
    const baseOrder = ordered.map((c) => c.field);
    const baseGroups = currentGroups();
    const rest = cols.filter((c) => zoneOf(c) === zone && !moving.includes(c.field));
    const infos: LeafInfo[] = rest.map((c) => ({ field: c.field, width: thEls.current.get(c.field)?.getBoundingClientRect().width ?? 0, group: baseGroups[c.field] }));
    const restFields = rest.map((c) => c.field);
    const lockedOk = (order: string[]) => baseOrdered.every((c, i) => c.reorderable !== false || order[i] === c.field);
    let grab = { x: 0, y: 0 };
    let grabX = 0;
    let dragW = 0;
    let origin = 0;
    let scrollLeft0 = 0;
    let lastKey = "";
    let latest: { order: string[]; groups: Record<string, string | null> } | null = null;
    let toGroup: string | null = what.type === "column" ? baseGroups[what.col.field] : null;

    runDrag(e, {
      begin: (sx, sy) => {
        const ths = leaves.map((c) => thEls.current.get(c.field)).filter((t): t is HTMLTableCellElement => !!t);
        if (ths.length === 0) return false;
        const rects = ths.map((t) => t.getBoundingClientRect());
        const left = Math.min(...rects.map((r) => r.left));
        dragW = rects.reduce((sum, r) => sum + r.width, 0);
        grabX = sx - left;
        // The left edge of the zone the column lives in: positions are measured from there
        const zoneFirst = cols.find((c) => zoneOf(c) === zone);
        origin = (zoneFirst && thEls.current.get(zoneFirst.field)?.getBoundingClientRect().left) ?? left;
        scrollLeft0 = scrollRef.current?.scrollLeft ?? 0;

        // The picture that follows the pointer: the header(s) and every cell of the column that is on screen
        const els: HTMLElement[] = what.type === "group" ? [what.el, ...ths] : ths;
        const view = scrollRef.current?.getBoundingClientRect();
        let count = 0;
        leaves.forEach((c) =>
          scrollRef.current?.querySelectorAll<HTMLElement>(`td[data-rg-field="${c.field.replace(/["\\]/g, "\\$&")}"]`).forEach((td) => {
            const r = td.getBoundingClientRect();
            if (view && (r.bottom < view.top || r.top > view.bottom)) return;
            if (count++ < 60) els.push(td);
          })
        );
        grab = buildGhost(els, sx, sy);
        setDrag({ type: what.type, fields: moving });
        onColumnDragStart?.({ type: what.type, id: what.type === "column" ? what.col.field : what.id, fields: moving, fromGroup: what.type === "column" ? baseGroups[what.col.field] : null });
      },
      move: (ev) => {
        moveGhost(ev.clientX, ev.clientY, grab);
        autoScroll(ev, "x");
        // Over an open chart: dropping adds the column to it (instead of moving the column)
        const over = chartHit(ev.clientX, ev.clientY);
        if (over?.id !== chartDropRef.current?.id || over?.zone !== chartDropRef.current?.zone) {
          chartDropRef.current = over;
          setChartDrop(over);
        }
        // The pointer in the coordinates of the zone's layout (scrolling moves the normal zone, not the pinned ones)
        const shift = zone === "mid" ? (scrollRef.current?.scrollLeft ?? 0) - scrollLeft0 : 0;
        const x = ev.clientX - origin + shift;
        const center = x - grabX + dragW / 2;
        // Over the master header row (the top row) the column goes outside its group
        const topRow = theadRef.current?.rows[0]?.getBoundingClientRect();
        const outside = flat.defs.size > 0 && !!topRow && ev.clientY < topRow.bottom && ev.clientY > topRow.top - 40;

        let at: number;
        let group: string | null = null;
        if (what.type === "column") ({ at, group } = planLeafDrop(infos, dragW, center, outside));
        else at = planGroupDrop(infos, dragW, center);

        const order = insertAt(baseOrder, moving, restFields, at);
        if (!lockedOk(order)) return; // moving across a locked column is refused: keep the last good layout
        const groups = what.type === "column" ? { ...baseGroups, [what.col.field]: group } : baseGroups;
        const key = `${order.join("\u0000")}|${what.type === "column" ? group : ""}`;
        if (key === lastKey) return;
        lastKey = key;
        rememberColumnPositions();
        latest = { order, groups };
        toGroup = what.type === "column" ? group : null;
        setPreview({ order, groups });
      },
      end: (commit) => {
        removeDragPicture();
        const toChart = commit ? chartDropRef.current : null;
        chartDropRef.current = null;
        setChartDrop(null);
        if (toChart) dropOnChart(toChart, moving);
        const orderChanged = !!latest && latest.order.join("\u0000") !== baseOrder.join("\u0000");
        const groupChanged = what.type === "column" && toGroup !== baseGroups[what.col.field];
        const apply = commit && !toChart && (orderChanged || groupChanged);
        if (!apply && latest) rememberColumnPositions(); // cancelled: the columns slide back
        if (apply && latest) {
          setOrderValue(latest.order);
          if (orderChanged) onColumnOrderChange?.(latest.order);
          setGroupValue(latest.groups);
          if (groupChanged) onColumnGroupsChange?.(latest.groups);
          // Tell screen readers where it landed
          const place = latest.order.indexOf(what.type === "column" ? what.col.field : moving[0]) + 1;
          announce(`${what.type === "column" ? headerLabel(what.col) : "Group"} moved to position ${place} of ${latest.order.length}${toGroup ? `, in group ${flat.defs.get(toGroup)?.headerName ?? toGroup}` : ""}`);
        }
        setPreview(null);
        setDrag(null);
        onColumnDragEnd?.({
          type: what.type,
          id: what.type === "column" ? what.col.field : what.id,
          fields: moving,
          fromGroup: what.type === "column" ? baseGroups[what.col.field] : null,
          cancelled: !apply,
          toGroup: apply ? toGroup : what.type === "column" ? baseGroups[what.col.field] : null,
          order: apply && latest ? latest.order : baseOrder,
          groups: apply && latest ? latest.groups : baseGroups,
        } satisfies ColumnDragEndEvent);
      },
    });
  };

  /** Keyboard: Alt+Shift+Left / Right on a focused header moves its column one place (out of or into a group when it reaches the edge). */
  const moveColumnByKey = (c: ColumnDef<T>, dir: -1 | 1) => {
    const zoneCols = cols.filter((m) => zoneOf(m) === zoneOf(c));
    const i = zoneCols.findIndex((m) => m.field === c.field);
    const rest = zoneCols.filter((m) => m.field !== c.field);
    const at = i + dir;
    if (i < 0 || at < 0 || at > rest.length) return;
    const order = insertAt(ordered.map((o) => o.field), [c.field], rest.map((m) => m.field), at);
    if (!ordered.every((o, k) => o.reorderable !== false || order[k] === o.field)) return;
    // Inside a group only when both new neighbours are in the same group
    const gl = rest[at - 1] ? groupOf(rest[at - 1].field) : null;
    const gr = rest[at] ? groupOf(rest[at].field) : null;
    headerFocus.current = c.field;
    rememberColumnPositions();
    announce(`${headerLabel(c) || c.field} moved to position ${order.indexOf(c.field) + 1} of ${order.length}`);
    commitLayout(order, { ...currentGroups(), [c.field]: gl === gr ? gl : null });
  };

  // A drag that is still going when the grid unmounts must not leave listeners, a grabbing cursor or a picture behind
  useEffect(
    () => () => {
      dragCleanup.current?.();
      ghostEl.current?.remove();
    },
    []
  );
  // After a keyboard move React moves the header in the DOM, which can drop focus: give it back
  useIsoLayoutEffect(() => {
    if (!headerFocus.current) return;
    thEls.current.get(headerFocus.current)?.focus();
    headerFocus.current = null;
  });
  // Sticky offsets of pinned columns, measured from the real header cells
  const [pinOffsets, setPinOffsets] = useState<Record<string, number>>({});
  const [layoutTick, setLayoutTick] = useState(0);
  const thEls = useRef(new Map<string, HTMLTableCellElement>());

  // Editing
  const [editing, setEditing] = useState<EditState | null>(null);
  const sessionRef = useRef(0); // bumped whenever an edit starts or ends, so late blur events can be ignored
  const draftRef = useRef<unknown>(null);
  const cellEls = useRef(new Map<string, HTMLTableCellElement>());

  // The validation message popup: which cell it hangs above and what it says
  const [bubble, setBubble] = useState<{ id: string | number; field: string; message: string } | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The text of the most recent rejection. commitValue sets it, finishEdit reads it.
  const rejectRef = useRef("");

  // Keyboard navigation: the cell that owns the single tab stop, and a cell we still have to focus
  const [activeCell, setActiveCell] = useState<{ id: string | number; field: string } | null>(null);
  const pendingFocus = useRef<string | null>(null);

  // Virtualization: how far the body is scrolled and how tall the scroll area is
  const rootRef = useRef<HTMLDivElement>(null);
  // Charts (opt-in with the `chart` prop): the open chart windows, and where a dragged column is hovering over one
  const charts = useCharts();
  const [chartDrop, setChartDrop] = useState<{ id: string; zone: "series" | "labels" } | null>(null);
  const chartDropRef = useRef<{ id: string; zone: "series" | "labels" } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  // Row dragging: the row in the air and the gap it would drop into (index among the other rows), plus every row element
  const [rowDrag, setRowDrag] = useState<{ id: string | number; to: number } | null>(null);
  const rowEls = useRef(new Map<string | number, HTMLTableRowElement>());
  const [scrollInfo, setScrollInfo] = useState({ top: 0, height: 0 });

  // ==========================================================================================
  // Columns: hide, then move pinned ones to the edges
  // ==========================================================================================

  const cols = useMemo(() => {
    // A sequence column (row numbers) is display-only: it cannot be sorted, filtered or edited
    const visibleCols = ordered
      .filter((c) => (!hidden.has(c.field) || !!colAnim?.out.has(c.field)) && !(c.hideWhenCollapsed && collapsedSet.size > 0 && !colAnim?.out.has(c.field) && flat.chain(groupOf(c.field)).some((g) => collapsedSet.has(g))))
      // A column that is sliding in or out gets a width in proportion to the animation's progress
      .map((c) => {
        const f = colAnim ? (colAnim.out.has(c.field) ? 1 - ease(colAnim.t) : colAnim.inn.has(c.field) ? ease(colAnim.t) : 1) : 1;
        return f < 1 ? { ...c, width: (typeof c.width === "number" ? c.width : DEFAULT_COL_W) * f, minWidth: 0, maxWidth: undefined } : c;
      })
      .map((c) => (c.type === "sequence" ? { ...c, sortable: false, filterable: false, editable: false, filterRenderer: undefined, customFilter: undefined } : c));
    return [
      ...visibleCols.filter((c) => c.pinned === "left"),
      ...visibleCols.filter((c) => c.pinned !== "left" && c.pinned !== "right"),
      ...visibleCols.filter((c) => c.pinned === "right"),
    ];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered, hidden, collapsedSet, groupValue, preview, flat, colAnim]);

  /**
   * What the header shows. Row 0 .. depth-1 are master headers, the last row is the column headers. A master header is a run of
   * neighbouring visible columns that are in the same group (a run also ends where the pinned zone changes, so a sticky master header
   * never spans a scrolling column). A column without a group (or in a shallow one) is drawn in the row where its own chain ends and
   * spans down to the bottom row.
   */
  type HeadCell =
    | { kind: "col"; c: ColumnDef<T>; idx: number; rowSpan: number }
    | { kind: "group"; id: string; def: FlatGroup<T>; leaves: { c: ColumnDef<T>; idx: number }[]; level: number };
  const head = useMemo(() => {
    const chains = cols.map((c) => flat.chain(groupOf(c.field)));
    const depth = chains.reduce((m, ch) => Math.max(m, ch.length), 0);
    const rows: HeadCell[][] = Array.from({ length: depth + 1 }, () => []);
    cols.forEach((c, idx) => {
      const ch = chains[idx];
      ch.forEach((id, level) => {
        const last = rows[level][rows[level].length - 1];
        if (last && last.kind === "group" && last.id === id && last.leaves[last.leaves.length - 1].idx === idx - 1 && zoneOf(last.leaves[0].c) === zoneOf(c)) last.leaves.push({ c, idx });
        else rows[level].push({ kind: "group", id, def: flat.defs.get(id)!, leaves: [{ c, idx }], level });
      });
      rows[ch.length].push({ kind: "col", c, idx, rowSpan: depth + 1 - ch.length });
    });
    return { rows, depth };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cols, preview, groupValue, flat]);
  const hasGroups = head.depth > 0;
  /** How many header rows there are (the lead cells and loose columns span them). */
  const headRowCount = head.depth + 1;

  // FLIP: right after the columns changed places, move each one back to where it was and let it slide to its new place
  const orderSig = cols.map((c) => `${c.field}@${groupOf(c.field) ?? ""}`).join("\u0000");
  useIsoLayoutEffect(() => {
    const from = slideFrom.current;
    slideFrom.current = null;
    const root = scrollRef.current;
    if (!from || !columnMoveAnimation || !root) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ms = typeof columnMoveAnimation === "number" ? columnMoveAnimation : 220;
    // How far each column has to travel (old left edge minus new left edge)
    const dx = new Map<string, number>();
    thEls.current.forEach((el, f) => {
      const old = from.get(f);
      if (old === undefined) return;
      const d = old - el.getBoundingClientRect().left;
      if (Math.abs(d) > 0.5) dx.set(f, d);
    });
    if (dx.size === 0) return;
    // The header cell and every body cell of a column slide together
    root.querySelectorAll<HTMLElement>("[data-rg-field]").forEach((el) => {
      const d = dx.get(el.dataset.rgField as string);
      if (d) el.animate?.([{ transform: `translateX(${d}px)` }, { transform: "translateX(0)" }], { duration: ms, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    });
  }, [orderSig]);

  const isSortable = (c: ColumnDef<T>) => c.sortable === true; // sorting is opt-in, column by column
  const selectionMode = rowSelection === "single" ? "single" : rowSelection ? "multiple" : null;
  const leadCount = (selectionMode ? 1 : 0) + (reorderableRows ? 1 : 0) + (renderDetail ? 1 : 0); // columns before the first data column
  const colSpan = cols.length + (selectionMode ? 1 : 0) + (reorderableRows ? 1 : 0) + (renderDetail ? 1 : 0);

  // ==========================================================================================
  // Rows: entries -> search/filter/sort -> page
  // ==========================================================================================

  const warnedIds = useRef(false); // warn about bad ids only once
  const entries = useMemo<Entry<T>[]>(() => {
    const seen = new Set<string | number>();
    let problem: string | null = null;
    const list = data.map((row, index) => {
      let id: string | number = getRowId ? getRowId(row, index) : index;
      // Every row needs its own id: cells are found, focused and edited by it. A missing or repeated id would make
      // all those rows look like one row (focus jumped to the last cell and editing never started).
      if (id === undefined || id === null || id === "") {
        problem = problem ?? "returned undefined / empty for some rows";
        id = `__row-${index}`;
      } else if (seen.has(id)) {
        problem = problem ?? `returned the same id (${String(id)}) for more than one row`;
        id = `${String(id)}__dup-${index}`;
      }
      seen.add(id);
      return { row, index, id };
    });
    if (problem && !warnedIds.current) {
      warnedIds.current = true;
      console.warn(`[react-gridix] getRowId ${problem}. Return a unique value for every row (for example row.id). Using a fallback id so the grid keeps working.`);
    }
    return list;
  }, [data, getRowId]);

  const entriesRef = useRef(entries); // the latest entries, for code that runs later (undo, paste)
  entriesRef.current = entries;

  // Rows we have seen, by id. Selection can include rows that are on other pages or no longer loaded.
  const rowCache = useRef(new Map<string | number, T>());
  entries.forEach((e) => rowCache.current.set(e.id, e.row));

  // Only filters of columns that are visible and still `filterable` count
  const activeFilters = useMemo(
    () =>
      Object.entries(filters).filter(([field, v]) => {
        const col = cols.find((c) => c.field === field);
        // A custom filter says for itself when it is set; the built-in ones look at the shape of the value
        return !!col && !!col.filterable && (col.customFilter ? customActive(col.customFilter, v) : isFilterActive(v));
      }),
    [filters, cols]
  );

  // In server mode the search text is debounced so we do not query on every keystroke
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    if (!serverSide) return;
    const timer = setTimeout(() => setDebouncedSearch(search), queryDebounce);
    return () => clearTimeout(timer);
  }, [search, serverSide, queryDebounce]);
  const effectiveSearch = serverSide ? debouncedSearch : search;

  const filterKind = (c: ColumnDef<T>) => (c.filterRenderer ? "text" : resolveFilterKind(c));

  /** The group a row belongs to (text of the `groupBy` value; "" when there is none). */
  const groupKeyOf = (row: T): string => {
    const v = groupBy ? getByPath(row, groupBy) : undefined;
    return v === null || v === undefined || v === "" ? "" : String(v);
  };
  const processed = useMemo(() => {
    // The server already searched, filtered and sorted these rows
    if (serverSide) return entries;

    const q = effectiveSearch.trim().toLowerCase();
    let list = entries.filter(({ row, index }) => {
      if (q && !cols.some((c) => displayValue(c, row, index).toLowerCase().includes(q))) return false;
      return activeFilters.every(([field, v]) => {
        const col = cols.find((c) => c.field === field)!;
        // A custom filter decides by its own rule; the others by their kind
        if (col.customFilter) return col.customFilter.matches({ filterValue: v, value: getByPath(row, field), formattedValue: displayValue(col, row, index), row, column: col });
        return matchesFilter(filterKind(col), v, displayValue(col, row, index), getByPath(row, field));
      });
    });

    // Sort by every sorted column in turn. A later column only decides rows the earlier ones tie on.
    const specs = sort
      .map((s) => ({ col: cols.find((c) => c.field === s.field), dir: s.direction === "asc" ? 1 : -1 }))
      .filter((s): s is { col: ColumnDef<T>; dir: 1 | -1 } => !!s.col);
    if (specs.length) {
      list = [...list].sort((a, b) => {
        for (const { col, dir } of specs) {
          const va = getByPath(a.row, col.field);
          const vb = getByPath(b.row, col.field);
          const aEmpty = va === null || va === undefined || va === "";
          const bEmpty = vb === null || vb === undefined || vb === "";
          if (aEmpty || bEmpty) {
            if (aEmpty !== bEmpty) return aEmpty ? 1 : -1; // empty values always last, in both directions
            continue;
          }
          const result = col.comparator ? col.comparator(va, vb, a.row, b.row) : defaultCompare(va, vb, col);
          if (result !== 0) return result * dir;
        }
        return 0;
      });
    }
    // Grouping: put the rows of a group next to each other. Groups come in the order of their first row, and the (sorted) order
    // of the rows inside a group is kept.
    if (groupBy) {
      const order: string[] = [];
      const buckets = new Map<string, Entry<T>[]>();
      for (const e of list) {
        const k = groupKeyOf(e.row);
        if (!buckets.has(k)) {
          order.push(k);
          buckets.set(k, []);
        }
        buckets.get(k)!.push(e);
      }
      list = order.flatMap((k) => buckets.get(k)!);
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, cols, effectiveSearch, activeFilters, sort, serverSide, groupBy]);

  // Back to page 1 whenever what the user is looking at changes (but not on the first render)
  const resetKey = JSON.stringify([effectiveSearch, filters, sort, pageSize]);
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    setPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const total = serverSide ? rowCount ?? entries.length : processed.length;
  const pageCount = pagination ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const safePage = Math.min(page, pageCount - 1);
  // With a server, `rows` already is the current page
  // Memoised: `slice` makes a new array every time, and effects that depend on the visible rows (onViewChange) must only
  // run when the rows on screen really changed
  const pageRows = useMemo(
    () => (pagination && !serverSide ? processed.slice(safePage * pageSize, safePage * pageSize + pageSize) : processed),
    [processed, pagination, serverSide, safePage, pageSize]
  );

  // Groups (`groupBy`): which are open, and the groups of this page in order. The rows of a closed group are not in `visible`.
  const groupingOn = !!groupBy && !serverSide;
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  // A group that is opening or closing right now: its rows play the enter or the exit animation (see setGroupsOpen)
  const [groupMotion, setGroupMotion] = useState<{ keys: Set<string>; mode: "open" | "close" } | null>(null);
  const groupMotionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(groupMotionTimer.current), []);
  const isGroupOpen = (key: string) => groupOpen[key] ?? !defaultGroupsCollapsed;
  const groupSeq = useMemo(() => {
    if (!groupingOn) return null;
    const seq: { key: string; entries: Entry<T>[] }[] = [];
    for (const e of pageRows) {
      const key = groupKeyOf(e.row);
      const last = seq[seq.length - 1];
      if (last && last.key === key) last.entries.push(e);
      else seq.push({ key, entries: [e] });
    }
    return seq;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRows, groupingOn, groupBy]);

  /** The rows the user can see and move around in: the page without the rows of closed groups. */
  const visible = useMemo(() => {
    if (!groupSeq) return pageRows;
    return groupSeq.filter((g) => groupOpen[g.key] ?? !defaultGroupsCollapsed).flatMap((g) => g.entries);
  }, [groupSeq, pageRows, groupOpen, defaultGroupsCollapsed]);
  const rangeStart = total === 0 ? 0 : pagination ? safePage * pageSize + 1 : 1;
  const rangeEnd = pagination ? Math.min(total, (safePage + 1) * pageSize) : total;

  // ==========================================================================================
  // Server-side mode: ask the server for rows whenever the query changes
  // ==========================================================================================

  const query = useMemo<GridQuery>(
    () => ({
      sort: sort.filter((s) => {
        const col = columns.find((c) => c.field === s.field);
        return !!col && isSortable(col);
      }),
      filters: Object.fromEntries(activeFilters) as Record<string, FilterValue>,
      search: effectiveSearch.trim(),
      page: safePage,
      pageSize,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sort, columns, activeFilters, effectiveSearch, safePage, pageSize]
  );
  const queryKey = JSON.stringify(query);
  const queryRef = useRef(query);
  queryRef.current = query;
  const onQueryRef = useRef(onQueryChange);
  onQueryRef.current = onQueryChange;

  // Server-side mode starts as "loading": the first query only runs in an effect (browser only), so without
  // this the server-rendered HTML and the first paint after a refresh would show an empty grid instead of the skeleton.
  const [pending, setPending] = useState(() => serverSide && !!onQueryChange);
  const [failed, setFailed] = useState(false);
  const requestId = useRef(0);

  /** Calls `onQueryChange`. When it returns a promise we show the loading state until it settles. */
  const runQuery = useCallback((q: GridQuery) => {
    const id = ++requestId.current; // a newer request makes older answers irrelevant
    const result = onQueryRef.current?.(q);
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setPending(true);
      setFailed(false);
      (result as Promise<unknown>).then(
        () => {
          if (id === requestId.current) setPending(false);
        },
        () => {
          if (id === requestId.current) {
            setPending(false);
            setFailed(true);
          }
        }
      );
    } else {
      setPending(false);
      setFailed(false);
    }
  }, []);

  useEffect(() => {
    if (serverSide) runQuery(queryRef.current);
  }, [serverSide, queryKey, runQuery]);

  // If the total shrinks (rows deleted on the server), do not stay on a page that no longer exists
  useEffect(() => {
    if (serverSide && pagination && page > pageCount - 1) setPage(pageCount - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverSide, pagination, page, pageCount]);

  // ---- Client-side loading (`loadRows`): the grid runs your async function itself ----
  // It starts as "loading", so the very first render (also on the server) already shows the skeleton.
  const [clientLoading, setClientLoading] = useState(() => !!loadRows);
  const [clientFailed, setClientFailed] = useState(false);
  const loadRowsRef = useRef(loadRows);
  loadRowsRef.current = loadRows;
  const clientRequest = useRef(0);
  const reloadRows = useCallback(async () => {
    const fn = loadRowsRef.current;
    if (!fn) return;
    const id = ++clientRequest.current; // a newer load makes older answers irrelevant
    setClientLoading(true);
    setClientFailed(false);
    try {
      const result = await fn();
      if (id !== clientRequest.current) return;
      applyDataRef.current(result ?? []);
      setClientLoading(false);
    } catch {
      if (id !== clientRequest.current) return;
      setClientFailed(true);
      setClientLoading(false);
    }
  }, []);
  const hasLoadRows = !!loadRows;
  // `loadRowsKey` may be one value, an array or a plain object. An inline `[a, b]` is a new array on every
  // render, so compare the contents (one level deep) and only count a change when something inside differs.
  const keyRef = useRef<{ value: unknown; version: number }>({ value: loadRowsKey, version: 0 });
  if (!sameKey(keyRef.current.value, loadRowsKey)) keyRef.current = { value: loadRowsKey, version: keyRef.current.version + 1 };
  const keyVersion = keyRef.current.version;
  useEffect(() => {
    if (hasLoadRows) void reloadRows();
    return () => {
      clientRequest.current++; // ignore an answer that arrives after unmount
    };
  }, [hasLoadRows, keyVersion, reloadRows]);

  const isLoading = loadingProp ?? (pending || clientLoading || rowsNotLoaded);
  const hasFailed = failed || clientFailed;
  // ---- onViewChange: tell the app which rows are on screen after every sort / filter / search / page / data change ----
  const viewRef = useRef(onViewChange);
  viewRef.current = onViewChange;
  const lastView = useRef<{ rows: T[]; all: T[]; settings: string } | null>(null);
  useEffect(() => {
    if (!viewRef.current || isLoading) return; // nothing to report while the skeleton is shown
    const rows = pageRows.map((e) => e.row);
    const all = processed.map((e) => e.row);
    // `processed` is rebuilt whenever an inline `getRowId` changes, so compare the CONTENT: report only real changes
    const settings = JSON.stringify([sort, filters, search, safePage, pageSize]);
    const prev = lastView.current;
    const same = (a: T[], b: T[]) => a.length === b.length && a.every((r, i) => r === b[i]);
    if (prev && prev.settings === settings && same(prev.rows, rows) && same(prev.all, all)) return;
    lastView.current = { rows, all, settings };
    viewRef.current({ rows, filteredRows: all, totalRows: all.length, sort, filters, search, page: safePage, pageSize });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });


  // ==========================================================================================
  // Selection
  // ==========================================================================================

  const idsToRows = (ids: (string | number)[]) =>
    ids.map((id) => rowCache.current.get(id)).filter((r): r is T => r !== undefined);
  const [expandedIds, setExpandedIds] = useControlled<(string | number)[]>(expandedRowIds, defaultExpandedRowIds ?? [], (ids) => onExpandedRowsChange?.(ids));
  const expandedSet = useMemo(() => new Set(expandedIds), [expandedIds]);
  const toggleExpanded = (id: string | number) => setExpandedIds(expandedSet.has(id) ? expandedIds.filter((x) => x !== id) : [...expandedIds, id]);
  /** Opens or closes one group, or all of them (`key` undefined). */
  const setGroupsOpen = (open: boolean, key?: string) => {
    // The rows of the group slide in, or (for a group that closes) stay on screen while they slide out
    if (animateRows && !virtualize && groupingOn && exitAnim !== "none" && enterAnim !== "none" && !(typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      const keys = key !== undefined ? [key] : (groupSeq ?? []).map((g) => g.key);
      const changed = keys.filter((k) => isGroupOpen(k) !== open);
      if (changed.length) {
        clearTimeout(groupMotionTimer.current);
        setGroupMotion({ keys: new Set(changed), mode: open ? "open" : "close" });
        groupMotionTimer.current = setTimeout(() => setGroupMotion(null), (rowAnimationDuration ?? 380) + 24 * staggerMs + 60);
      }
    }
    if (key !== undefined) setGroupOpen((g) => ({ ...g, [key]: open }));
    else setGroupOpen(Object.fromEntries((groupSeq ?? []).map((g) => [g.key, open])));
  };
  const [selected, setSelected] = useControlled<(string | number)[]>(
    selectedRowIds,
    defaultSelectedRowIds ?? [],
    (ids) => onSelectionChange?.({ ids, rows: idsToRows(ids) })
  );
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const canSelect = (row: T) => (isRowSelectable ? isRowSelectable(row) : true);
  const lastClickedId = useRef<string | number | null>(null);
  const shiftHeld = useRef(false);

  /** Checks or unchecks one row. With Shift held, everything between the previous click and this one follows. */
  const toggleRow = (entry: Entry<T>, on: boolean) => {
    if (!selectionMode || !canSelect(entry.row)) return;
    if (selectionMode === "single") {
      setSelected(on ? [entry.id] : []);
      lastClickedId.current = entry.id;
      return;
    }
    const next = new Set(selected);
    const from = shiftHeld.current && lastClickedId.current !== null ? visible.findIndex((e) => e.id === lastClickedId.current) : -1;
    const to = visible.findIndex((e) => e.id === entry.id);
    if (from >= 0 && to >= 0) {
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
        if (!canSelect(visible[i].row)) continue;
        if (on) next.add(visible[i].id);
        else next.delete(visible[i].id);
      }
    } else if (on) next.add(entry.id);
    else next.delete(entry.id);
    lastClickedId.current = entry.id;
    setSelected([...next]);
  };

  // The select-all box acts on every selectable row matching the search and filters (all pages)
  const selectable = useMemo(() => processed.filter((e) => canSelect(e.row)), [processed, isRowSelectable]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedInView = selectable.filter((e) => selectedSet.has(e.id)).length;
  const allSelected = selectable.length > 0 && selectedInView === selectable.length;
  const toggleAllRows = (on: boolean) => {
    const next = new Set(selected);
    selectable.forEach((e) => (on ? next.add(e.id) : next.delete(e.id)));
    setSelected([...next]);
  };

  // ==========================================================================================
  // Cell params and permissions
  // ==========================================================================================

  const baseParams = (c: ColumnDef<T>, row: T, index: number): CellEditableParams<T> => ({
    value: getByPath(row, c.field),
    formattedValue: displayValue(c, row, index),
    row,
    rowIndex: index,
    field: c.field,
    column: c,
  });

  /** May the cell's value be changed at all (typed, picked, or through a checkbox)? */
  const cellEditable = (c: ColumnDef<T>, params: CellEditableParams<T>) => {
    const e = c.editable ?? editable;
    return typeof e === "function" ? e(params) : !!e;
  };

  /** Can the cell be opened in an editor? Checkbox cells change with one click instead. */
  const isTextEditable = (c: ColumnDef<T>, params: CellEditableParams<T>) =>
    cellEditable(c, params) && !(c.type === "boolean" && !c.cellEditor);

  const paramsFor = (c: ColumnDef<T>, entry: Entry<T>): CellParams<T> => {
    const base = baseParams(c, entry.row, entry.index);
    const canEdit = cellEditable(c, base);
    return {
      ...base,
      editable: canEdit,
      updateValue: (value: unknown) => {
        if (!canEdit) return false;
        const ok = commitValue(entry, c, { value });
        // No editor is open here (a checkbox, a button in your renderer), so show the message for a few seconds
        if (!ok && rejectRef.current) showBubble(entry.id, c.field, rejectRef.current, true);
        return ok;
      },
    };
  };

  // ==========================================================================================
  // Sorting
  // ==========================================================================================

  /**
   * Click: sort by this column only (ascending, then descending, then off).
   * Shift+click with `multiSort`: add the column to the sort list, or change/remove it there.
   */
  const toggleSort = (c: ColumnDef<T>, additive: boolean) => {
    if (!isSortable(c)) return;
    const current = sort.find((s) => s.field === c.field);
    const nextDir = !current ? "asc" : current.direction === "asc" ? "desc" : null;
    let next: SortModel[];
    if (additive && multiSort) {
      if (!nextDir) next = sort.filter((s) => s.field !== c.field);
      else if (current) next = sort.map((s) => (s.field === c.field ? { ...s, direction: nextDir } : s));
      else next = [...sort, { field: c.field, direction: nextDir }];
    } else {
      next = nextDir ? [{ field: c.field, direction: nextDir }] : [];
    }
    setSort(next);
  };

  // ==========================================================================================
  // Editing
  // ==========================================================================================

  const focusCell = (id: string | number, field: string) => cellEls.current.get(cellKey(id, field))?.focus();

  /** Hides the validation popup (and cancels its auto-hide timer). */
  const hideBubble = () => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = null;
    setBubble((prev) => (prev ? null : prev));
  };

  /** Shows the validation popup above a cell. `autoHide` is for edits that were thrown away, so nothing else would close it. */
  const showBubble = (id: string | number, field: string, message: string, autoHide = false) => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = autoHide ? setTimeout(() => setBubble(null), 3500) : null;
    setBubble({ id, field, message });
  };

  // Do not leave a timer running after the grid is gone
  useEffect(() => () => { if (bubbleTimer.current) clearTimeout(bubbleTimer.current); }, []);

  /** Turns what `validate` returned into the popup text, or null when the value is accepted. */
  const messageFor = (c: ColumnDef<T>, result: ValidationResult): string | null => {
    if (result === false) return c.validationMessage ?? "Invalid value";
    if (typeof result === "string" && result.trim() !== "") return result;
    return null;
  };

  const stopEditing = () => {
    sessionRef.current += 1;
    hideBubble();
    setEditing(null);
  };

  /**
   * The edit was rejected and the editor stays open: mark it invalid, show the popup and tell `onValidationError`.
   * Used for typed text that is not a number / date as well as for `validate`.
   */
  const rejectEdit = (entry: Entry<T>, c: ColumnDef<T>, message: string, value: unknown) => {
    rejectRef.current = message;
    onValidationError?.({ rowId: entry.id, rowIndex: entry.index, field: c.field, value, message, row: dataRef.current[entry.index] ?? entry.row });
    return false;
  };

  /** Closes an editor whose value was rejected (the user clicked away) but still shows why, for a few seconds. */
  const abandonRejected = (entry: Entry<T>, c: ColumnDef<T>) => {
    const message = rejectRef.current;
    stopEditing();
    if (message) showBubble(entry.id, c.field, message, true);
  };

  /** A sample of what the column holds, used to save a date in the same kind (string, Date, number). */
  const sampleValue = (c: ColumnDef<T>) => {
    for (const r of dataRef.current) {
      const v = getByPath(r, c.field);
      if (v !== null && v !== undefined && v !== "") return v;
    }
    return undefined;
  };

  const startEdit = (
    entry: Entry<T>,
    c: ColumnDef<T>,
    opts: { text?: string; select?: "all" | "end" } = {}
  ): boolean => {
    if (!isTextEditable(c, baseParams(c, entry.row, entry.index))) return false;
    const raw = getByPath(entry.row, c.field);
    let draft: unknown;
    if (c.cellEditor) draft = raw;
    else if (c.type === "date") draft = toISODate(raw) ?? ""; // the date picker works with "YYYY-MM-DD"
    else draft = opts.text ?? (raw === null || raw === undefined ? "" : String(raw));
    draftRef.current = draft;
    sessionRef.current += 1;
    setRange(null); // typing into a cell drops the block
    hideBubble(); // a message from the previous cell does not follow us here
    setEditing({
      id: entry.id,
      field: c.field,
      draft,
      session: sessionRef.current,
      select: opts.select ?? "end",
      invalid: false,
    });
    return true;
  };

  /** Writes the value into the data. Returns false when the value was rejected. */
  const commitValue = (entry: Entry<T>, c: ColumnDef<T>, input: { text: string } | { value: unknown }, source: CellEditSource = "edit"): boolean => {
    rejectRef.current = ""; // set again by rejectEdit if this value is refused
    const current = dataRef.current[entry.index] ?? entry.row;
    const oldValue = getByPath(current, c.field);
    let newValue: unknown;
    if ("value" in input) {
      newValue = input.value;
    } else if (c.valueParser) {
      newValue = c.valueParser(input.text, current);
    } else if (c.type === "date") {
      // The date picker gives "YYYY-MM-DD" or "". Save the same kind of value the cell held before.
      if (input.text !== "" && !parseISODate(input.text)) return rejectEdit(entry, c, "Enter a valid date (YYYY-MM-DD)", input.text);
      newValue = fromISODate(input.text, oldValue ?? sampleValue(c));
    } else if (c.type === "number") {
      if (input.text.trim() === "") newValue = null;
      else {
        const n = Number(input.text);
        if (!Number.isFinite(n)) return rejectEdit(entry, c, "Enter a valid number", input.text);
        newValue = n;
      }
    } else {
      newValue = input.text;
    }

    if (c.type === "date") {
      // Two Date objects are never "the same object", so compare the days they stand for
      if (toISODate(newValue) === toISODate(oldValue)) return true;
      const day = toISODate(newValue);
      if (day && ((c.dateMin && day < c.dateMin) || (c.dateMax && day > c.dateMax))) {
        const range = c.dateMin && c.dateMax ? `between ${c.dateMin} and ${c.dateMax}` : c.dateMin ? `on or after ${c.dateMin}` : `on or before ${c.dateMax}`;
        return rejectEdit(entry, c, `Pick a date ${range}`, day);
      }
    } else if (Object.is(newValue, oldValue)) {
      return true;
    }
    // `validate` may return false, an error text or nothing / true (fine)
    const problem = c.validate ? messageFor(c, c.validate(newValue, current)) : null;
    if (problem) return rejectEdit(entry, c, problem, newValue);

    const nextRow = setByPath(current, c.field, newValue); // copies the row (and nested objects), never mutates
    const next = dataRef.current.map((r, i) => (i === entry.index ? nextRow : r));
    applyData(next);
    pushHistory({ kind: "cells", edits: [{ id: entry.id, field: c.field, oldValue, newValue }] });
    onCellEdit?.({ source, rowId: entry.id, rowIndex: entry.index, field: c.field, oldValue, newValue, row: nextRow });
    onRowsChange?.(next);
    return true;
  };

  // ==========================================================================================
  // History (undo / redo) and adding / deleting rows
  // ==========================================================================================

  const historyLimit = typeof undoRedo === "number" ? Math.max(1, Math.floor(undoRedo)) : undoRedo ? 100 : 0;
  const [, setHistoryTick] = useState(0); // re-renders so `canUndo()` in a menu is up to date
  const batchRef = useRef<Extract<HistoryItem<T>, { kind: "cells" }> | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** Says something to screen reader users (a polite live region). */
  const announce = (message: string) => setAnnouncement((prev) => (prev === message ? `${message} ` : message));

  /** Remembers a step so it can be undone. A new step clears what could be redone. */
  const pushHistory = (item: HistoryItem<T>) => {
    if (!historyLimit) return;
    if (batchRef.current && item.kind === "cells") {
      batchRef.current.edits.push(...item.edits);
      return;
    }
    undoStack.current.push(item);
    if (undoStack.current.length > historyLimit) undoStack.current.shift();
    redoStack.current = [];
    setHistoryTick((t) => t + 1);
  };

  /** Runs `fn`; every cell edit made inside it becomes ONE undo step (pasting 20 cells is undone with one Ctrl+Z). */
  const inOneStep = <R,>(fn: () => R): R => {
    if (!historyLimit) return fn();
    const group: Extract<HistoryItem<T>, { kind: "cells" }> = { kind: "cells", edits: [] };
    batchRef.current = group;
    try {
      return fn();
    } finally {
      batchRef.current = null;
      if (group.edits.length) pushHistory(group);
    }
  };

  /** Removes rows (by id) from the data. Used by deleteRows and by undo / redo. */
  const removeRows = (ids: (string | number)[], source: "delete" | "undo" | "redo") => {
    const set = new Set(ids);
    const hit = entriesRef.current.filter((e) => set.has(e.id));
    if (hit.length === 0) return [];
    const items = hit.map((e) => ({ id: e.id, row: dataRef.current[e.index] ?? e.row, index: e.index }));
    const gone = new Set(hit.map((e) => e.index));
    const next = dataRef.current.filter((_, i) => !gone.has(i));
    applyData(next);
    if (selected.some((id) => set.has(id))) setSelected(selected.filter((id) => !set.has(id)));
    if (editing && set.has(editing.id)) stopEditing();
    onRowsDelete?.({ rows: items.map((x) => x.row), rowIds: items.map((x) => x.id), source });
    onRowsChange?.(next);
    return items;
  };

  /** Puts rows back (undo of a delete, redo of an add) at their old positions. */
  const insertRows = (items: { id: string | number; row: T; index: number }[], source: "add" | "undo" | "redo") => {
    const next = dataRef.current.slice();
    [...items].sort((a, b) => a.index - b.index).forEach((it) => next.splice(Math.min(it.index, next.length), 0, it.row));
    applyData(next);
    items.forEach((it) => onRowAdd?.({ row: it.row, rowId: it.id, index: it.index, source }));
    onRowsChange?.(next);
  };

  /** Adds a row (see DataGridApi.addRow). */
  const addRow = (partial?: Partial<T>, options?: { index?: number; position?: "start" | "end" }): string | number | null => {
    const row = { ...(createRow?.() ?? {}), ...(partial ?? {}) } as T;
    const length = dataRef.current.length;
    const index = Math.max(0, Math.min(length, options?.index ?? (options?.position === "start" ? 0 : length)));
    const id = getRowId ? getRowId(row, index) : index;
    insertRows([{ id, row, index }], "add");
    pushHistory({ kind: "insert", items: [{ id, row, index }] });
    announce("Row added");
    return id === undefined || id === null || id === "" ? null : id;
  };

  /** Deletes rows (see DataGridApi.deleteRows). */
  const deleteRows = (ids: (string | number)[] = selected): number => {
    const items = removeRows(ids, "delete");
    if (items.length === 0) return 0;
    pushHistory({ kind: "remove", items });
    announce(items.length === 1 ? "1 row deleted" : `${items.length} rows deleted`);
    return items.length;
  };

  /** Applies one history step forwards ("redo") or backwards ("undo"). Returns false when it no longer fits (its rows are gone). */
  const applyHistory = (item: HistoryItem<T>, dir: "undo" | "redo"): boolean => {
    if (item.kind === "cells") {
      const byId = new Map(entriesRef.current.map((e) => [e.id, e.index]));
      const next = dataRef.current.slice();
      const events: CellEditEvent<T>[] = [];
      for (const ed of dir === "undo" ? [...item.edits].reverse() : item.edits) {
        const index = byId.get(ed.id);
        if (index === undefined) continue; // the row is gone
        const value = dir === "undo" ? ed.oldValue : ed.newValue;
        next[index] = setByPath(next[index], ed.field, value);
        events.push({ source: dir, rowId: ed.id, rowIndex: index, field: ed.field, oldValue: dir === "undo" ? ed.newValue : ed.oldValue, newValue: value, row: next[index] });
      }
      if (events.length === 0) return false;
      applyData(next);
      events.forEach((ev) => onCellEdit?.(ev));
      onRowsChange?.(next);
      // Show where it happened: focus the (last) cell that changed
      const last = events[events.length - 1];
      setActiveCell({ id: last.rowId, field: last.field });
      pendingFocus.current = cellKey(last.rowId, last.field);
      announce(`${dir === "undo" ? "Undone" : "Redone"}: ${events.length === 1 ? "1 cell" : `${events.length} cells`}`);
      return true;
    }
    // Undoing an add or redoing a delete removes rows; the other two bring them back
    const removing = (item.kind === "insert") === (dir === "undo");
    if (removing) return removeRows(item.items.map((x) => x.id), dir).length > 0;
    insertRows(item.items, dir);
    return true;
  };

  const undo = (): boolean => {
    const item = undoStack.current.pop();
    if (!item) return false;
    const ok = applyHistory(item, "undo");
    if (ok) redoStack.current.push(item);
    setHistoryTick((t) => t + 1);
    return ok;
  };
  const redo = (): boolean => {
    const item = redoStack.current.pop();
    if (!item) return false;
    const ok = applyHistory(item, "redo");
    if (ok) undoStack.current.push(item);
    setHistoryTick((t) => t + 1);
    return ok;
  };

  /** Ctrl+Z / Ctrl+Y (or Cmd) anywhere in the grid except inside a text box, where the browser's own undo works. */
  const onRootKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Ctrl+D: fill down (only with `fill`). The browser's "bookmark this page" is cancelled when a cell is selected.
    if (fill && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "d" && !inTextBox(e.target)) {
      if (selectedBlock()) {
        e.preventDefault();
        fillDown();
      }
      return;
    }
    if (!historyLimit || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) {
      if (undo()) e.preventDefault();
    } else if (k === "y" || (k === "z" && e.shiftKey)) {
      if (redo()) e.preventDefault();
    }
  };

  // ==========================================================================================
  // Cell range selection (a block of cells) and the clipboard
  // ==========================================================================================

  type CellRef = { id: string | number; field: string };
  /** The block of selected cells: from the cell where it started (`a`) to the cell it reaches now (`b`). */
  const [range, setRange] = useState<{ a: CellRef; b: CellRef } | null>(null);
  const [selecting, setSelecting] = useState(false); // true while the block is being dragged (text selection is off then)
  const posById = useMemo(() => new Map(visible.map((e, i) => [e.id, i])), [visible]);
  const idByAttr = useMemo(() => new Map(visible.map((e) => [String(e.id), e.id])), [visible]);
  /** The block as rows and columns of the screen (positions in `visible` and `cols`). */
  const rangeRect = useMemo(() => {
    if (!range) return null;
    const ra = posById.get(range.a.id);
    const rb = posById.get(range.b.id);
    const ca = cols.findIndex((c) => c.field === range.a.field);
    const cb = cols.findIndex((c) => c.field === range.b.field);
    if (ra === undefined || rb === undefined || ca < 0 || cb < 0) return null;
    return { r0: Math.min(ra, rb), r1: Math.max(ra, rb), c0: Math.min(ca, cb), c1: Math.max(ca, cb) };
  }, [range, posById, cols]);

  /** What the clipboard and delete work on: the block, else the focused cell. */
  const selectedBlock = () => {
    if (rangeRect) return { rows: visible.slice(rangeRect.r0, rangeRect.r1 + 1), cs: cols.slice(rangeRect.c0, rangeRect.c1 + 1) };
    if (activeCell) {
      const entry = visible.find((v) => v.id === activeCell.id);
      const col = cols.find((x) => x.field === activeCell.field);
      if (entry && col) return { rows: [entry], cs: [col] };
    }
    return null;
  };
  const describeBlock = (b: { rows: Entry<T>[]; cs: ColumnDef<T>[] }) => ({ rowIds: b.rows.map((r) => r.id), fields: b.cs.map((c) => c.field), rows: b.rows.map((r) => dataRef.current[r.index] ?? r.row) });

  // Tell the app when the block changes
  const lastRangeKey = useRef("");
  useEffect(() => {
    const key = rangeRect ? JSON.stringify(rangeRect) : "";
    if (key === lastRangeKey.current) return;
    lastRangeKey.current = key;
    // (no `return` of the callback's result: an effect may only return a cleanup function)
    if (!rangeRect) {
      onCellSelectionChange?.(null);
      return;
    }
    const block = selectedBlock();
    if (block) onCellSelectionChange?.(describeBlock(block));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeRect]);

  /** The cell under a screen position (used while dragging a block). */
  const cellAt = (x: number, y: number): CellRef | null => {
    const td = document.elementFromPoint(x, y)?.closest<HTMLElement>("td[data-rg-field]");
    if (!td || !rootRef.current?.contains(td)) return null;
    const attr = td.closest<HTMLElement>("tr[data-rg-row]")?.dataset.rgRow;
    const id = attr === undefined ? undefined : idByAttr.get(attr);
    return id === undefined ? null : { id, field: td.dataset.rgField as string };
  };

  /** Mouse down on a cell: Shift+click grows the block from the focused cell; dragging starts a new block. */
  const onCellMouseDown = (e: ReactMouseEvent<HTMLTableCellElement>, entry: Entry<T>, c: ColumnDef<T>) => {
    if (!cellSelection || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, button, a, label")) return; // editors and checkboxes keep their own clicks
    const here: CellRef = { id: entry.id, field: c.field };
    if (e.shiftKey) {
      e.preventDefault(); // keep the focus (and the ring) on the first cell
      setRange({ a: range?.a ?? activeCell ?? here, b: here });
      return;
    }
    setRange(null);
    let moved = false;
    const move = (ev: MouseEvent) => {
      autoScroll(ev, "x");
      autoScroll(ev, "y");
      const cell = cellAt(ev.clientX, ev.clientY);
      if (!cell || (!moved && cell.id === here.id && cell.field === here.field)) return;
      if (!moved) {
        moved = true;
        setSelecting(true);
        window.getSelection()?.removeAllRanges();
      }
      setRange((prev) => (prev && prev.b.id === cell.id && prev.b.field === cell.field ? prev : { a: here, b: cell }));
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setSelecting(false);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  // ==========================================================================================
  // Fill (Ctrl+D and the fill handle). Only when `fill` is on.
  // ==========================================================================================

  /**
   * Copies the cells of `sources` into `targets`, column by column. Source rows repeat when there are more targets than sources.
   * One undo step. Returns how many cells changed.
   */
  const fillRows = (sources: Entry<T>[], targets: Entry<T>[], cs: ColumnDef<T>[], how: "drag" | "shortcut"): number => {
    if (sources.length === 0 || targets.length === 0) return 0;
    let filled = 0;
    inOneStep(() => {
      targets.forEach((entry, k) => {
        const src = sources[k % sources.length];
        const srcRow = dataRef.current[src.index] ?? src.row;
        cs.forEach((c) => {
          if (c.type === "sequence") return; // row numbers are not data
          if (!cellEditable(c, baseParams(c, dataRef.current[entry.index] ?? entry.row, entry.index))) return; // locked cells stay as they are
          // A checkbox column copies the true / false; everything else goes through the same text parsing and `validate` as a paste
          const input = c.type === "boolean" && !c.cellEditor ? { value: getByPath(srcRow, c.field) === true } : { text: clipText(c, srcRow) };
          if (commitValue(entry, c, input, "fill")) filled++;
        });
      });
    });
    onFill?.({ source: how, rowIds: targets.map((t) => t.id), fields: cs.map((c) => c.field), rows: targets.map((t) => dataRef.current[t.index] ?? t.row), filled });
    announce(`${filled} ${filled === 1 ? "cell" : "cells"} filled`);
    return filled;
  };

  /** Ctrl+D: the first row of the block goes down through the block; one cell copies the cell above it. */
  const fillDown = (): boolean => {
    const block = selectedBlock();
    if (!fill || !block) return false;
    if (block.rows.length > 1) return fillRows([block.rows[0]], block.rows.slice(1), block.cs, "shortcut") >= 0;
    const pos = posById.get(block.rows[0].id);
    if (pos === undefined || pos === 0) return false; // the first row has nothing above it
    return fillRows([visible[pos - 1]], block.rows, block.cs, "shortcut") >= 0;
  };

  /** Where the fill handle is drawn: the bottom right cell of the block, or the focused cell. Null while editing, selecting or when `fill` is off. */
  const fillAnchor = useMemo(() => {
    if (!fill || selecting || editing) return null;
    if (rangeRect) {
      const row = visible[rangeRect.r1];
      const col = cols[rangeRect.c1];
      return row && col ? { id: row.id, field: col.field } : null;
    }
    return activeCell;
  }, [fill, selecting, editing, rangeRect, visible, cols, activeCell]);

  /**
   * Where the fill handle goes, measured from the cell itself: its bottom right corner in the scroll box's own coordinates.
   * The handle is drawn in the scroll box (not inside the cell), so it sits exactly ON the corner and the cell's `overflow: hidden` cannot clip it.
   */
  const [handlePos, setHandlePos] = useState<{ left: number; top: number } | null>(null);
  useIsoLayoutEffect(() => {
    const box = scrollRef.current;
    const td = fillAnchor && box ? box.querySelector<HTMLElement>(`tr[data-rg-row="${String(fillAnchor.id).replace(/["\\]/g, "\\$&")}"] td[data-rg-field="${fillAnchor.field.replace(/["\\]/g, "\\$&")}"]`) : null;
    if (!box || !td) return setHandlePos((p) => (p === null ? p : null));
    const b = box.getBoundingClientRect();
    const r = td.getBoundingClientRect();
    const left = Math.round(r.right - b.left + box.scrollLeft - box.clientLeft);
    const top = Math.round(r.bottom - b.top + box.scrollTop - box.clientTop);
    setHandlePos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
  });

  /** Mouse down on the handle: drag down to extend the block, let go to fill it. */
  const startFill = (e: ReactMouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation(); // not a new block selection
    const block = selectedBlock();
    if (!block) return;
    const startPos = posById.get(block.rows[block.rows.length - 1].id) ?? 0; // the last row that is copied FROM
    const first: CellRef = { id: block.rows[0].id, field: block.cs[0].field };
    const lastField = block.cs[block.cs.length - 1].field;
    let endPos = startPos;
    setSelecting(true); // hides the handle and the text selection while dragging
    setRange({ a: first, b: { id: block.rows[block.rows.length - 1].id, field: lastField } });
    const move = (ev: MouseEvent) => {
      autoScroll(ev, "y");
      const cell = cellAt(ev.clientX, ev.clientY);
      const p = cell ? posById.get(cell.id) : undefined;
      if (p === undefined || p === endPos || p < startPos) return;
      endPos = p;
      // The tint grows with the pointer, so you can see what will be filled
      setRange({ a: first, b: { id: visible[p].id, field: lastField } });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setSelecting(false);
      if (endPos > startPos) fillRows(block.rows, visible.slice(startPos + 1, endPos + 1), block.cs, "drag");
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  /** The text of a cell on the clipboard: the real value (a date as YYYY-MM-DD), not the formatted one, so it pastes back cleanly. */
  const clipText = (c: ColumnDef<T>, row: T): string => {
    if (c.type === "sequence") return "";
    const v = getByPath(row, c.field);
    if (v === null || v === undefined) return "";
    if (v instanceof Date) return toISODate(v) ?? "";
    return String(v);
  };

  /** Empties the cells of the block that can be edited (Delete, cut). One undo step. */
  const clearBlock = (block: { rows: Entry<T>[]; cs: ColumnDef<T>[] }, source: CellEditSource) =>
    inOneStep(() => {
      block.rows.forEach((entry) =>
        block.cs.forEach((c) => {
          if (!cellEditable(c, baseParams(c, dataRef.current[entry.index] ?? entry.row, entry.index))) return;
          commitValue(entry, c, c.type === "boolean" && !c.cellEditor ? { value: false } : { text: "" }, source);
        })
      );
    });

  /** Copy (or cut) the block to the clipboard as tab-separated text. */
  const copyBlock = (cut: boolean, data: DataTransfer | null, given?: { rows: Entry<T>[]; cs: ColumnDef<T>[] }): boolean => {
    const block = given ?? selectedBlock();
    if (!block) return false;
    const text = toTsv(block.rows.map((entry) => block.cs.map((c) => clipText(c, dataRef.current[entry.index] ?? entry.row))));
    data?.setData("text/plain", text);
    onCopyCells?.({ text, cut, ...describeBlock(block) });
    const n = block.rows.length * block.cs.length;
    announce(`${n} ${n === 1 ? "cell" : "cells"} ${cut ? "cut" : "copied"}`);
    if (cut) clearBlock(block, "clear");
    return true;
  };

  /** Paste tab-separated text into the cells, starting at the top-left cell of the block (or the focused cell). */
  const pasteText = (text: string, given?: { rows: Entry<T>[]; cs: ColumnDef<T>[] }): boolean => {
    const block = given ?? selectedBlock();
    if (!block || text === "") return false;
    const matrix = parseTsv(text);
    // Paste goes down a list of rows: the rows of the block itself when it comes from a header menu (they may be
    // more than the page, see `headerActionScope`), otherwise the rows on screen starting at the block's first row.
    const pool: Entry<T>[] = given ? given.rows : visible;
    const r0 = given ? 0 : posById.get(block.rows[0].id) ?? 0;
    const c0 = cols.indexOf(block.cs[0]);
    // One value pasted into a bigger block fills all of it, like a spreadsheet
    const fill = matrix.length === 1 && matrix[0].length === 1 && (block.rows.length > 1 || block.cs.length > 1);
    const rowCount = fill ? block.rows.length : matrix.length;
    const colCount = fill ? block.cs.length : matrix.reduce((m, r) => Math.max(m, r.length), 0);
    const rejected: PasteCellsEvent<T>["rejected"] = [];
    let pasted = 0;
    inOneStep(() => {
      for (let i = 0; i < rowCount; i++) {
        const entry = pool[r0 + i];
        if (!entry) break; // the pasted block is longer than the rows we have
        for (let j = 0; j < colCount; j++) {
          const col = cols[c0 + j];
          const value = fill ? matrix[0][0] : matrix[i]?.[j];
          if (!col) break;
          if (value === undefined) continue; // a short line in the pasted text
          if (!cellEditable(col, baseParams(col, dataRef.current[entry.index] ?? entry.row, entry.index))) continue; // locked cells are skipped
          let input: { text: string } | { value: unknown } = { text: value };
          if (col.type === "boolean" && !col.cellEditor) {
            const v = value.trim().toLowerCase();
            if (/^(true|yes|y|1|x|✓)$/.test(v)) input = { value: true };
            else if (/^(false|no|n|0|)$/.test(v)) input = { value: false };
            else {
              rejected.push({ rowId: entry.id, field: col.field, value, message: "Enter true or false" });
              continue;
            }
          }
          if (commitValue(entry, col, input, "paste")) pasted++;
          else rejected.push({ rowId: entry.id, field: col.field, value, message: rejectRef.current });
        }
      }
    });
    // Select what was pasted, and say why anything was refused
    const lastRow = pool[Math.min(pool.length - 1, r0 + rowCount - 1)];
    const lastCol = cols[Math.min(cols.length - 1, c0 + colCount - 1)];
    // (a row of another page is not on screen, so there is nothing to tint)
    if (rowCount * colCount > 1 && lastRow && lastCol && posById.has(lastRow.id) && posById.has(block.rows[0].id)) setRange({ a: { id: block.rows[0].id, field: block.cs[0].field }, b: { id: lastRow.id, field: lastCol.field } });
    if (rejected.length) showBubble(rejected[0].rowId, rejected[0].field, rejected[0].message, true);
    const area = pool.slice(r0, r0 + rowCount);
    onPasteCells?.({ pasted, rejected, ...describeBlock({ rows: area, cs: cols.slice(c0, c0 + colCount) }) });
    announce(`${pasted} ${pasted === 1 ? "cell" : "cells"} pasted${rejected.length ? `, ${rejected.length} refused` : ""}`);
    return true;
  };

  const inTextBox = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");
  // Copy, cut and paste events bubble up from the focused cell. In a text box the browser's own behaviour stays.
  const onRootCopy = (e: ReactClipboardEvent<HTMLDivElement>, cut: boolean) => {
    if (clipboard && !inTextBox(e.target) && copyBlock(cut, e.clipboardData)) e.preventDefault();
  };
  const onRootPaste = (e: ReactClipboardEvent<HTMLDivElement>) => {
    if (clipboard && !inTextBox(e.target) && pasteText(e.clipboardData.getData("text/plain"))) e.preventDefault();
  };

  /** The next editable cell in a direction. Up and down stay in the column, left and right wrap across rows. */
  const findNextCell = (
    entry: Entry<T>,
    field: string,
    move: Exclude<MoveDirection, "none">
  ): { entry: Entry<T>; col: ColumnDef<T> } | null => {
    const rowPos = visible.findIndex((e) => e.id === entry.id);
    const colPos = cols.findIndex((c) => c.field === field);
    if (rowPos < 0 || colPos < 0) return null;
    const ok = (e: Entry<T>, c: ColumnDef<T>) => isTextEditable(c, baseParams(c, e.row, e.index));

    if (move === "down" || move === "up") {
      const step = move === "down" ? 1 : -1;
      for (let r = rowPos + step; r >= 0 && r < visible.length; r += step) {
        if (ok(visible[r], cols[colPos])) return { entry: visible[r], col: cols[colPos] };
      }
      return null;
    }

    const step = move === "right" ? 1 : -1;
    let r = rowPos;
    let c = colPos + step;
    while (r >= 0 && r < visible.length) {
      while (c >= 0 && c < cols.length) {
        if (ok(visible[r], cols[c])) return { entry: visible[r], col: cols[c] };
        c += step;
      }
      r += step;
      c = step > 0 ? 0 : cols.length - 1;
    }
    return null;
  };

  /** Saves the edit and either moves to the neighbouring cell or closes the editor. */
  const finishEdit = (
    entry: Entry<T>,
    c: ColumnDef<T>,
    input: { text: string } | { value: unknown },
    opts: { move?: MoveDirection; focus?: boolean } = {}
  ): boolean => {
    const { move = "none", focus = true } = opts;
    if (!commitValue(entry, c, input)) {
      // Keep the editor open, red, with the reason in a popup above the cell
      setEditing((prev) => (prev ? { ...prev, invalid: true } : prev));
      if (rejectRef.current) showBubble(entry.id, c.field, rejectRef.current);
      return false;
    }
    const target = move === "none" ? null : findNextCell(entry, c.field, move);
    if (target) {
      startEdit(target.entry, target.col, { select: "all" });
    } else {
      stopEditing();
      if (focus) focusCell(entry.id, c.field);
    }
    return true;
  };

  const onTextEditorKeyDown = (e: KeyboardEvent<HTMLInputElement>, entry: Entry<T>, c: ColumnDef<T>) => {
    if (e.nativeEvent.isComposing) return;
    const text = e.currentTarget.value;
    // A half-typed date cannot be saved yet: keep the editor open and mark it invalid
    const badDate = isBadDateInput(e.currentTarget);
    if (e.key === "Enter") {
      e.preventDefault();
      if (badDate) {
        rejectEdit(entry, c, "Enter a valid date (YYYY-MM-DD)", text);
        setEditing((prev) => (prev ? { ...prev, invalid: true } : prev));
        return showBubble(entry.id, c.field, rejectRef.current);
      }
      const move: MoveDirection = enterMovesDown ? (e.shiftKey ? "up" : "down") : "none";
      finishEdit(entry, c, { text }, { move });
    } else if (e.key === "Escape") {
      e.preventDefault();
      stopEditing();
      focusCell(entry.id, c.field);
    } else if (e.key === "Tab" && !badDate) {
      const move = e.shiftKey ? "left" : "right";
      if (findNextCell(entry, c.field, move)) {
        e.preventDefault();
        finishEdit(entry, c, { text }, { move });
      }
      // No next cell: let Tab move focus normally. The blur handler saves the value.
    }
  };

  // ==========================================================================================
  // Keyboard navigation (opt-in)
  // ==========================================================================================

  /** Moves the single tab stop to a cell and focuses it, scrolling to it first when rows are virtualized. */
  const moveFocus = (rowPos: number, colPos: number) => {
    const target = visible[rowPos];
    const col = cols[colPos];
    if (!target || !col) return;
    setActiveCell({ id: target.id, field: col.field });
    pendingFocus.current = cellKey(target.id, col.field);
    const box = scrollRef.current;
    if (virtualize && box) {
      // The row might not be rendered yet. Scroll so that it is, then the effect below focuses it.
      const headH = box.querySelector("thead")?.clientHeight ?? 0;
      const top = rowPos * rowHeight;
      if (top < box.scrollTop) box.scrollTo({ top, behavior: "auto" });
      else if (top + rowHeight > box.scrollTop + box.clientHeight - headH) {
        box.scrollTo({ top: top + rowHeight - box.clientHeight + headH, behavior: "auto" });
      }
    }
  };

  // Focus the cell we were asked to focus as soon as it exists in the DOM
  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    const el = cellEls.current.get(key);
    if (el) {
      pendingFocus.current = null;
      el.focus();
    }
  });

  /** Arrow keys, Home, End, Page Up and Page Down. With Shift (and `cellSelection`) they grow the block of selected cells. Returns true when the key was a navigation key. */
  const navigate = (e: KeyboardEvent<HTMLTableCellElement>, entry: Entry<T>, c: ColumnDef<T>): boolean => {
    if (!keyboardNavigation) return false;
    const extend = cellSelection && e.shiftKey;
    // Growing the block moves its far corner; moving the focus moves from the focused cell
    const from = extend && range ? range.b : { id: entry.id, field: c.field };
    let r = visible.findIndex((v) => v.id === from.id);
    let k = cols.findIndex((x) => x.field === from.field);
    if (r < 0 || k < 0) return false;
    switch (e.key) {
      case "ArrowDown": r += 1; break;
      case "ArrowUp": r -= 1; break;
      case "ArrowRight": k += 1; break;
      case "ArrowLeft": k -= 1; break;
      case "PageDown": r += PAGE_STEP; break;
      case "PageUp": r -= PAGE_STEP; break;
      case "Home":
        k = 0;
        if (e.ctrlKey || e.metaKey) r = 0;
        break;
      case "End":
        k = cols.length - 1;
        if (e.ctrlKey || e.metaKey) r = visible.length - 1;
        break;
      default:
        return false;
    }
    e.preventDefault();
    r = Math.max(0, Math.min(visible.length - 1, r));
    k = Math.max(0, Math.min(cols.length - 1, k));
    if (extend) {
      const target = { id: visible[r].id, field: cols[k].field };
      setRange({ a: range?.a ?? { id: entry.id, field: c.field }, b: target });
      cellEls.current.get(cellKey(target.id, target.field))?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      return true;
    }
    setRange(null); // moving the focus drops the block
    moveFocus(r, k);
    return true;
  };

  const onCellKeyDown = (e: KeyboardEvent<HTMLTableCellElement>, entry: Entry<T>, c: ColumnDef<T>, params: CellParams<T>) => {
    if (e.target !== e.currentTarget) return; // keys typed inside an editor or checkbox are not ours
    if (navigate(e, entry, c)) return;
    // Ctrl+A selects every cell, Esc drops the block, Delete empties the selected cells
    if (cellSelection && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && visible.length && cols.length) {
      e.preventDefault();
      setRange({ a: { id: visible[0].id, field: cols[0].field }, b: { id: visible[visible.length - 1].id, field: cols[cols.length - 1].field } });
      return;
    }
    if (e.key === "Escape" && range) {
      setRange(null);
      return;
    }
    if (e.key === "Delete" && (clipboard || cellSelection)) {
      const block = selectedBlock();
      if (block) {
        e.preventDefault();
        clearBlock(block, "clear");
        return;
      }
    }
    if (!isTextEditable(c, params)) return;
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(entry, c);
    } else if (!c.cellEditor && c.type !== "date" && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      startEdit(entry, c, { text: e.key }); // typing replaces the value, like a spreadsheet
    }
  };

  // ==========================================================================================
  // Virtualization (opt-in): render only the rows that are on screen
  // ==========================================================================================

  useIsoLayoutEffect(() => {
    if (!virtualize || !scrollRef.current) return;
    const box = scrollRef.current;
    const measure = () => setScrollInfo((s) => (s.height === box.clientHeight ? s : { ...s, height: box.clientHeight }));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [virtualize]);

  const virtualOn = virtualize && !isLoading && visible.length > 0 && !renderDetail && !groupingOn;
  const viewH = scrollInfo.height || (typeof maxHeight === "number" ? maxHeight : 400);
  const first = virtualOn ? Math.max(0, Math.floor(scrollInfo.top / rowHeight) - overscan) : 0;
  const last = virtualOn ? Math.min(visible.length, Math.ceil((scrollInfo.top + viewH) / rowHeight) + overscan) : visible.length;
  // While a row is dragged the rows already stand in their new order, with a gap where the row would land
  const shownVisible = useMemo(() => {
    if (!rowDrag) return visible;
    const dragged = visible.find((e) => e.id === rowDrag.id);
    if (!dragged) return visible;
    const list = visible.filter((e) => e !== dragged);
    list.splice(rowDrag.to, 0, dragged);
    return list;
  }, [visible, rowDrag]);
  const windowRows = virtualOn ? shownVisible.slice(first, last) : shownVisible;

  // Replay the row animation and scroll back to the top whenever the visible rows change
  const viewKey = `${safePage}|${pageSize}|${JSON.stringify(sort)}|${effectiveSearch}|${JSON.stringify(filters)}`;
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    setRange(null); // a block of cells means nothing once the rows changed
    const el = scrollRef.current;
    if (el && typeof el.scrollTo === "function" && el.scrollTop > 0) el.scrollTo({ top: 0, behavior: "smooth" });
  }, [viewKey]);

  // ==========================================================================================
  // Row animations: rows that stay are left alone, new rows add themselves, removed rows animate out
  // ==========================================================================================

  // Which animation each direction uses. `rowAnimation="zoom"` sets both; `{ enter, exit }` mixes.
  const enterAnim: RowAnimationName = (typeof rowAnimation === "string" ? rowAnimation : rowAnimation?.enter) ?? "slide-up";
  const exitAnim: RowAnimationName = (typeof rowAnimation === "string" ? rowAnimation : rowAnimation?.exit ?? rowAnimation?.enter) ?? "slide-up";
  const animOn = animateRows && !virtualize && !groupingOn; // leaving rows cannot stay in a grouped list
  // Leaving rows are only kept on screen when there is an exit animation to play
  const exitOn = animOn && (exitAnim !== "none" || !!rowExitAnimationClassName);
  const enterMs = rowAnimationDuration ?? 380;
  const staggerMs = rowAnimationStagger ?? 28;

  // Every row gets its stagger position (--rg-i) once, when it first appears, so later renders never
  // change the delay of an animation that is already running.
  const enterIndex = useRef(new Map<string | number, number>());
  let newRowCount = 0; // reset on every render: counts the rows that are new in this render
  const enterIndexOf = (id: string | number) => {
    let k = enterIndex.current.get(id);
    if (k === undefined) {
      k = newRowCount++;
      enterIndex.current.set(id, k);
    }
    return Math.min(k, 24);
  };

  // Rows that appeared in an empty grid (the first load, after the skeleton) are not animated: the skeleton already
  // told the user something is coming, and the staggered fade-in would show blank rows for a moment.
  const calmIds = useRef(new Set<string | number>());

  const [ghosts, setGhosts] = useState<Ghost<T>[]>([]);
  // What was on screen after the previous commit: the rows, the order (rows and leaving rows), and which page it was
  const shown = useRef<{ rows: Entry<T>[]; order: (string | number)[]; pageKey: string; loading: boolean }>({ rows: [], order: [], pageKey: "", loading: false });
  const ghostTimers = useRef(new Map<string | number, ReturnType<typeof setTimeout>>());
  const pageKey = `${safePage}|${pageSize}|${serverSide}`;

  /** Drops a leaving row once its animation is over. Rows that were anchored to it move up to its anchor. */
  const removeGhost = useCallback((id: string | number) => {
    const timer = ghostTimers.current.get(id);
    if (timer !== undefined) clearTimeout(timer);
    ghostTimers.current.delete(id);
    setGhosts((list) => {
      const gone = list.find((g) => g.id === id);
      if (!gone) return list;
      return list.filter((g) => g.id !== id).map((g) => (g.afterId === id ? { ...g, afterId: gone.afterId } : g));
    });
  }, []);

  // Runs before the browser paints, so a removed row never flashes away: it is swapped for its leaving copy at once
  useIsoLayoutEffect(() => {
    const prev = shown.current;
    const currentIds = new Set(visible.map((e) => e.id));

    // Forget the stagger positions of rows that are gone (they start fresh if they ever come back)
    enterIndex.current.forEach((_, id) => !currentIds.has(id) && enterIndex.current.delete(id));
    calmIds.current.forEach((id) => !currentIds.has(id) && calmIds.current.delete(id));

    // Nothing to keep when animations are off, while loading, after an error, when the page changed (a
    // whole new set of rows replaces the old one), or for people who asked for less motion
    const skip = !exitOn || isLoading || hasFailed || prev.pageKey !== pageKey || prefersReducedMotion();

    let next = ghosts;
    if (skip) {
      next = [];
    } else {
      // A row that came back before its exit finished is just a row again
      next = next.filter((g) => !currentIds.has(g.id));
      // Rows that were on screen and no longer are
      const removed = prev.rows.filter((e) => !currentIds.has(e.id) && !next.some((g) => g.id === e.id));
      if (removed.length > 0) {
        const added = removed.map((entry, batch) => {
          const at = prev.order.indexOf(entry.id);
          return { id: entry.id, entry, afterId: at > 0 ? prev.order[at - 1] : null, batch } as Ghost<T>;
        });
        next = [...next, ...added];
      }
    }
    if (next.length !== ghosts.length || next.some((g, i) => g !== ghosts[i])) setGhosts(next);

    shown.current = { rows: visible, order: interleave(visible, next).map((it) => (it.kind === "row" ? it.entry.id : it.ghost.id)), pageKey, loading: isLoading };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ghosts, isLoading, hasFailed, pageKey, exitOn]);

  // Every leaving row is removed when its animation ends. The timer is a safety net for custom classes
  // and for browsers that skip animations (display: none, hidden tabs ...).
  useEffect(() => {
    const custom = !!rowExitAnimationClassName;
    ghosts.forEach((g) => {
      if (ghostTimers.current.has(g.id)) return;
      const wait = custom ? 2500 : enterMs * 0.8 + staggerMs * Math.min(g.batch, 24) + 250;
      ghostTimers.current.set(g.id, setTimeout(() => removeGhost(g.id), wait));
    });
    // Timers of rows that were dropped for another reason
    ghostTimers.current.forEach((timer, id) => {
      if (!ghosts.some((g) => g.id === id)) {
        clearTimeout(timer);
        ghostTimers.current.delete(id);
      }
    });
  }, [ghosts, enterMs, staggerMs, rowExitAnimationClassName, removeGhost]);
  useEffect(
    () => () => {
      ghostTimers.current.forEach((timer) => clearTimeout(timer));
      ghostTimers.current.clear();
    },
    []
  );

  // What to draw: the live rows (or the window of them, when virtualizing) with the leaving rows between them
  const bodyItems = useMemo(() => interleave(windowRows, ghosts), [windowRows, ghosts]);

  // ==========================================================================================
  // Moving rows: the handle at the start of a row is dragged; the other rows slide aside and leave a gap
  // ==========================================================================================

  // Rows can only be moved while the grid shows them in their own order (a sort would just put them back)
  const canDragRows = reorderableRows && !serverSide && sort.length === 0 && !isLoading;
  const rowSlideFrom = useRef<Map<string | number, number> | null>(null);
  const rowFocus = useRef<string | number | null>(null);
  const rememberRowPositions = () => {
    if (!rowMoveAnimation) return;
    const m = new Map<string | number, number>();
    rowEls.current.forEach((el, id) => m.set(id, el.getBoundingClientRect().top));
    rowSlideFrom.current = m;
    setTimeout(() => (rowSlideFrom.current = null), 150);
  };
  // FLIP for rows: after the gap moved, every row slides from where it was to where it is
  const rowSig = rowDrag ? `${String(rowDrag.id)}\u0000${rowDrag.to}` : "";
  useIsoLayoutEffect(() => {
    const from = rowSlideFrom.current;
    rowSlideFrom.current = null;
    if (!from || !rowMoveAnimation) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ms = typeof rowMoveAnimation === "number" ? rowMoveAnimation : 180;
    rowEls.current.forEach((el, id) => {
      const old = from.get(id);
      if (old === undefined) return;
      const d = old - el.getBoundingClientRect().top;
      if (Math.abs(d) > 0.5) el.animate?.([{ transform: `translateY(${d}px)` }, { transform: "translateY(0)" }], { duration: ms, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    });
  }, [rowSig, data]);
  // After a keyboard move React may drop focus from the handle: give it back
  useIsoLayoutEffect(() => {
    if (rowFocus.current === null) return;
    scrollRef.current?.querySelector<HTMLElement>(`[data-rg-row-handle="${String(rowFocus.current).replace(/["\\]/g, "\\$&")}"]`)?.focus();
    rowFocus.current = null;
  });

  /** Puts `entry` before / after `target` in the data, then tells the app. `target` null = nowhere to go. */
  const commitRowMove = (entry: Entry<T>, target: Entry<T> | null, side: "before" | "after") => {
    const next = dataRef.current.slice();
    const from = entry.index;
    const [moved] = next.splice(from, 1);
    let at = from;
    if (target) {
      const t = target.index > from ? target.index - 1 : target.index; // the removal shifted everything after `from`
      at = side === "before" ? t : t + 1;
    }
    next.splice(at, 0, moved);
    if (at === from) return false;
    applyData(next);
    onRowsChange?.(next);
    announce(`Row moved from position ${from + 1} to ${at + 1}`);
    onRowMove?.({ row: entry.row, rowId: entry.id, index: from, fromIndex: from, toIndex: at, targetId: target ? target.id : null, side, rows: next });
    return true;
  };

  /** Drag a row by its handle. Needs the pointer to move 5px first. */
  const startRowDrag = (e: ReactPointerEvent<HTMLElement>, entry: Entry<T>) => {
    if (!canDragRows || e.button !== 0) return;
    const list = visible;
    const from = list.findIndex((x) => x.id === entry.id);
    if (from < 0) return;
    const rest = list.filter((x) => x.id !== entry.id);
    let heights: number[] = [];
    let dragH = 0;
    let grab = { x: 0, y: 0 };
    let grabY = 0;
    let to = from;

    runDrag(e, {
      begin: (sx, sy) => {
        const tr = rowEls.current.get(entry.id);
        if (!tr) return false;
        const rect = tr.getBoundingClientRect();
        dragH = rect.height;
        grabY = sy - rect.top;
        // Heights of the other rows (fixed when virtualizing, so rows that are not on screen count too)
        heights = rest.map((x) => {
          if (virtualOn) return rowHeight;
          const el = rowEls.current.get(x.id);
          // An open detail panel moves together with its row, so it counts as part of the row
          const detail = el?.nextElementSibling?.classList.contains("rg-grid__detail-row") ? (el.nextElementSibling as HTMLElement).offsetHeight : 0;
          return (el?.offsetHeight ?? rowHeight) + detail;
        });
        grab = buildGhost(Array.from(tr.children) as HTMLElement[], sx, sy);
        setRowDrag({ id: entry.id, to: from });
        onRowDragStart?.({ row: entry.row, rowId: entry.id, index: entry.index });
      },
      move: (ev) => {
        moveGhost(ev.clientX, ev.clientY, grab);
        autoScroll(ev, "y");
        const top = tbodyRef.current?.getBoundingClientRect().top ?? 0;
        const center = ev.clientY - top - grabY + dragH / 2;
        const k = slotIndex(heights, dragH, center);
        if (k === to) return;
        to = k;
        rememberRowPositions();
        setRowDrag({ id: entry.id, to: k });
      },
      end: (commit) => {
        removeDragPicture();
        const moved = commit && to !== from;
        if (!moved && to !== from) rememberRowPositions(); // cancelled: the rows slide back
        if (moved) {
          // The gap sits before rest[to], or after the last row
          const before = rest[to];
          commitRowMove(entry, before ?? rest[rest.length - 1] ?? null, before ? "before" : "after");
        }
        setRowDrag(null);
        onRowDragEnd?.({ row: entry.row, rowId: entry.id, index: entry.index, cancelled: !moved });
      },
    });
  };

  /** Keyboard: Alt+Shift+Up / Down on the focused handle moves the row one place. */
  const moveRowByKey = (entry: Entry<T>, dir: -1 | 1) => {
    if (!canDragRows) return;
    const i = visible.findIndex((x) => x.id === entry.id);
    const neighbour = visible[i + dir];
    if (!neighbour) return;
    rowFocus.current = entry.id;
    rememberRowPositions();
    commitRowMove(entry, neighbour, dir < 0 ? "before" : "after");
  };


  // ==========================================================================================
  // Resizing and pinning
  // ==========================================================================================

  // Height of the toolbar, so a sticky header can sit right under a sticky toolbar
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarH, setToolbarH] = useState(0);
  useIsoLayoutEffect(() => {
    const el = toolbarRef.current;
    if (!el || !stickyToolbar) return;
    const measure = () => setToolbarH(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stickyToolbar]);

  const resizing = Object.keys(widths).length > 0;

  // Width of the scroll box: columns with `flex` share what the other columns leave of it
  const [boxW, setBoxW] = useState(0);
  useIsoLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setBoxW(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const hasFlex = cols.some((c) => typeof c.flex === "number" && c.flex > 0);
  /** Width of the leading cells: the row handle and the selection checkbox. */
  const dragW = reorderableRows ? DRAG_W : 0;
  const expandW = renderDetail ? EXPAND_W : 0;
  const leadW = dragW + expandW + (selectionMode ? SELECT_W : 0);
  /** The pixel width every flex column gets (flex columns the user has resized already count as fixed). */
  const flexWidths = useMemo(() => {
    if (!hasFlex || boxW === 0) return null;
    const isFlex = (c: ColumnDef<T>) => typeof c.flex === "number" && c.flex > 0 && widths[c.field] === undefined;
    const fixed = cols.reduce((sum, c) => (isFlex(c) ? sum : sum + (widths[c.field] ?? (typeof c.width === "number" ? c.width : DEFAULT_COL_W))), leadW);
    const weight = cols.reduce((sum, c) => (isFlex(c) ? sum + (c.flex as number) : sum), 0);
    const free = Math.max(0, boxW - fixed);
    const out = new Map<string, number>();
    cols.forEach((c) => {
      if (!isFlex(c)) return;
      const share = Math.floor((free * (c.flex as number)) / weight);
      out.set(c.field, Math.min(c.maxWidth ?? Infinity, Math.max(typeof c.minWidth === "number" ? c.minWidth : 50, share)));
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFlex, boxW, cols, widths, leadW]);
  /** True when the table has to be laid out with exact pixel widths (after a resize, or with `flex` columns). */
  const sized = resizing || hasFlex;
  /** 1 normally; below 1 while this column is sliding in or out (see `colAnim`). */
  const animF = (c: ColumnDef<T>) => (colAnim ? (colAnim.out.has(c.field) ? 1 - ease(colAnim.t) : colAnim.inn.has(c.field) ? ease(colAnim.t) : 1) : 1);
  // A width that was set by a resize or by `flex` is scaled here; a plain `width` was already scaled in `cols`
  const widthOf = (c: ColumnDef<T>) => {
    const set = widths[c.field] ?? flexWidths?.get(c.field);
    return set !== undefined ? set * animF(c) : typeof c.width === "number" ? c.width : DEFAULT_COL_W;
  };
  /** Styles of a cell in a column that is sliding in or out: no padding, clipped, fading. */
  const animStyle = (c: ColumnDef<T>): CSSProperties | null => {
    const f = animF(c);
    return f < 1 ? { padding: 0, overflow: "hidden", opacity: f, borderLeftWidth: 0, borderRightWidth: 0 } : null;
  };
  /** Smallest width a drag can reach. A resizable column can be dragged all the way to 0 (hidden) unless `collapsible: false` or a `minWidth` says otherwise. */
  const minWidthOf = (c: ColumnDef<T>) => (typeof c.minWidth === "number" ? Math.max(0, c.minWidth) : c.collapsible === false ? 60 : 0);
  /** A resizable column that was dragged to width 0: its content is hidden and a double bar marks the spot. */
  const isCollapsed = (c: ColumnDef<T>) => !!c.resizable && widths[c.field] === 0;
  /** Double-clicking the marker gives the column its width back. */
  const restoreWidth = (c: ColumnDef<T>) =>
    setWidths((w) => ({ ...w, [c.field]: Math.min(c.maxWidth ?? Infinity, typeof c.width === "number" && c.width > 0 ? c.width : DEFAULT_COL_W) }));

  /** Where the content sits in this column (header and cells): `align` as a flex `justify-content` value. Left is the default and needs nothing. */
  const justifyOf = (c: ColumnDef<T>) => (c.align === "center" ? "center" : c.align === "right" ? "flex-end" : undefined);
  /** How overflowing text is handled in this column (see ColumnDef.overflow). */
  const overflowOf = (c: ColumnDef<T>) =>
    c.overflow ?? (typeof c.width === "number" && c.width < 40 ? "clip" : c.width !== undefined && c.width !== "" ? "wrap" : undefined);
  /** Very narrow numeric widths (under 40px) drop the side padding so the width can really be that small. */
  const narrowPad = (c: ColumnDef<T>) => (typeof c.width === "number" && c.width < 40 ? { paddingLeft: 0, paddingRight: 0 } : null);

  // Custom widths (before any dragging): the table uses a fixed layout so the browser takes the widths
  // literally instead of stretching columns to fit their content. Columns without a width share what is left.
  const hasCustomWidth = cols.some((c) => c.width !== undefined && c.width !== null && c.width !== "");
  const allNumericWidths = cols.length > 0 && cols.every((c) => typeof c.width === "number");

  /** Drag the right edge of a header cell. Uses pointer capture so the drag survives leaving the handle. */
  const startResize = (e: ReactPointerEvent<HTMLElement>, c: ColumnDef<T>) => {
    e.preventDefault();
    e.stopPropagation();
    // On the first drag, fix every column at the width it has right now, so nothing jumps
    const snapshot: Record<string, number> = { ...widths };
    if (!resizing) cols.forEach((col) => (snapshot[col.field] = thEls.current.get(col.field)?.offsetWidth ?? widthOf(col)));
    const startX = e.clientX;
    const startW = snapshot[c.field] ?? widthOf(c);
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    setWidths(snapshot);

    const minW = minWidthOf(c);
    const clamp = (w: number) => {
      const r = Math.round(w);
      // Near the left edge the column snaps shut, so reaching exactly 0 does not take pixel-perfect aim
      if (minW === 0 && r < COLLAPSE_SNAP) return 0;
      return Math.min(c.maxWidth ?? Infinity, Math.max(minW, r));
    };
    const onMove = (ev: PointerEvent) => setWidths((w) => ({ ...w, [c.field]: clamp(startW + ev.clientX - startX) }));
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  };

  /**
   * Makes a column exactly as wide as its widest content (header and the cells that are on screen), like a double-click
   * on the edge in a spreadsheet. Text is measured with a canvas, so wrapping and ellipsis do not hide the real width.
   * With `base` it only returns the new widths (so several columns can be sized in one go).
   */
  const autoSizeColumn = (c: ColumnDef<T>, base?: Record<string, number>) => {
    const box = scrollRef.current;
    if (!box || typeof document === "undefined") return base;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return base;
    /** Width of `text` in the font of `el`, plus the padding and borders of `el`. */
    const textWidth = (el: HTMLElement, text: string) => {
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const longest = text.split("\n").reduce((m, line) => Math.max(m, ctx.measureText(line).width), 0);
      return longest + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
    };
    let best = 0;
    // The header: the label measured as one line, plus whatever else sits next to it (sort arrow, filter dot)
    const th = thEls.current.get(c.field);
    const content = th?.querySelector<HTMLElement>(".rg-grid__th-content");
    if (th && content) {
      const label = content.querySelector<HTMLElement>(".rg-grid__th-label");
      const others = Array.from(content.children).filter((k) => k !== label);
      const extras = others.reduce((sum, k) => sum + (k as HTMLElement).offsetWidth + 6, 0);
      best = Math.max(best, textWidth(th, label?.textContent ?? content.textContent ?? "") + (label ? extras : 0) + (c.resizable ? 6 : 0));
    }
    // The cells that are rendered now (with virtualization that is the rows on screen)
    box.querySelectorAll<HTMLElement>(`td[data-rg-field="${c.field.replace(/["\\]/g, "\\$&")}"]`).forEach((td) => {
      if (td.closest(".rg-grid__row--exit")) return;
      // A checkbox or your own component has no text: use what it really takes
      const inner = td.firstElementChild as HTMLElement | null;
      const text = td.innerText ?? td.textContent ?? "";
      let w = textWidth(td, text);
      if (inner && !text.trim()) w = Math.max(w, inner.offsetWidth + 16);
      best = Math.max(best, w);
    });
    const lower = typeof c.minWidth === "number" ? c.minWidth : 40;
    const upper = c.maxWidth ?? 600;
    const width = Math.min(upper, Math.max(lower, Math.ceil(best) + 2));
    // Like the first resize drag: fix every column at the width it has now so nothing else jumps
    const snapshot: Record<string, number> = { ...(base ?? widths) };
    if (!base && !resizing) cols.forEach((col) => (snapshot[col.field] = thEls.current.get(col.field)?.offsetWidth ?? widthOf(col)));
    snapshot[c.field] = width;
    if (!base) setWidths(snapshot);
    return snapshot;
  };
  /** Auto-sizes every visible column. */
  const autoSizeAll = () => {
    let snap: Record<string, number> = { ...widths };
    if (!resizing) cols.forEach((col) => (snap[col.field] = thEls.current.get(col.field)?.offsetWidth ?? widthOf(col)));
    cols.forEach((c) => (snap = autoSizeColumn(c, snap) ?? snap));
    setWidths(snap);
  };

  // A pinned column sticks at an offset equal to the widths of the pinned columns before it.
  // Measure the real header cells after every render and only update state when something moved.
  useIsoLayoutEffect(() => {
    const next: Record<string, number> = {};
    let left = cols.some((c) => c.pinned === "left") ? leadW : 0;
    for (const c of cols) {
      if (c.pinned !== "left") continue;
      next[c.field] = left;
      left += thEls.current.get(c.field)?.offsetWidth ?? 0;
    }
    let right = 0;
    for (const c of [...cols].reverse()) {
      if (c.pinned !== "right") continue;
      next[c.field] = right;
      right += thEls.current.get(c.field)?.offsetWidth ?? 0;
    }
    const keys = Object.keys(next);
    if (keys.length !== Object.keys(pinOffsets).length || keys.some((k) => next[k] !== pinOffsets[k])) setPinOffsets(next);
  });
  useEffect(() => {
    const onResize = () => setLayoutTick((t) => t + 1); // widths change with the window, so measure again
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  void layoutTick;

  const lastLeft = cols.map((c) => c.pinned).lastIndexOf("left");
  const firstRight = cols.findIndex((c) => c.pinned === "right");
  const hasLeftPinned = lastLeft >= 0;

  /** Classes and inline style that make a column sticky (nothing for unpinned columns). */
  const pinProps = (c: ColumnDef<T>, idx: number) => ({
    className: c.pinned
      ? cx("rg-grid__pinned", `rg-grid__pinned--${c.pinned}`, idx === lastLeft && "rg-grid__pinned--edge", idx === firstRight && "rg-grid__pinned--edge")
      : undefined,
    style: (c.pinned === "left" ? { left: pinOffsets[c.field] ?? 0 } : c.pinned === "right" ? { right: pinOffsets[c.field] ?? 0 } : undefined) as
      | CSSProperties
      | undefined,
  });

  // ==========================================================================================
  // Export and the imperative API
  // ==========================================================================================

  const exportDefaults: ExportOptions = typeof exportable === "object" ? exportable : {};
  /** Formats the toolbar button offers. Just CSV unless `exportable.formats` says more. */
  const exportFormats: ExportFormat[] = useMemo(() => {
    const list = exportDefaults.formats?.length ? exportDefaults.formats : (["csv"] as ExportFormat[]);
    return list.filter((f, i) => list.indexOf(f) === i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportable]);

  /** The PDF layouts set in `exportable.pdf`: one object, or an array of them. */
  const pdfDefaults: PdfExportOptions[] = useMemo(() => {
    const p = exportDefaults.pdf;
    return p === undefined ? [] : Array.isArray(p) ? p : [p];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportable]);
  const pdfLabels = pdfDefaults.map((p, i) => p.label ?? (i === 0 ? "PDF" : `PDF ${i + 1}`));

  /**
   * Which PDF layout an export uses, and its file name. `pdf` given when calling is either a list (used instead of the
   * defaults), or an object that is merged onto the chosen default layout. `pdfPreset` chooses the layout (position or id).
   */
  const resolvePdf = (options: ExportOptions): { pdf: PdfExportOptions | undefined; filename?: string } => {
    const list = Array.isArray(options.pdf) ? options.pdf : pdfDefaults;
    const wanted = options.pdfPreset ?? 0;
    const at = typeof wanted === "number" ? wanted : list.findIndex((p) => p.id === wanted);
    const base = list[at >= 0 && at < list.length ? at : 0];
    const pdf = Array.isArray(options.pdf) ? base : { ...base, ...options.pdf };
    // The file name: the layout's own, else the export's name (later layouts get -2, -3 so downloads do not overwrite each other)
    const named = pdf?.filename ?? (list.length > 1 && at > 0 ? `${options.filename ?? exportDefaults.filename ?? "export"}-${at + 1}` : undefined);
    return { pdf, filename: named };
  };

  /**
   * Collects what an export contains: the rows of the chosen scope and, for each, the value in every column
   * in three forms: `display` (text, for CSV and PDF), `typed` (real numbers / booleans, for Excel) and
   * `records` (objects, for JSON).
   */
  const buildTable = (options: ExportOptions = {}) => {
    const opts: ExportOptions = { ...exportDefaults, ...options, pdf: resolvePdf(options).pdf };
    const scope = opts.scope ?? "filtered";
    const isPage = scope === "page" || scope === "visible";
    const source = isPage ? pageRows : scope === "selected" ? entries.filter((e) => selectedSet.has(e.id)) : processed;
    const exportCols = opts.includeHidden ? ordered : cols;
    // A page export continues the page's row numbers (11, 12 ...) unless the column restarts on every page
    const pageOffset = isPage && pagination ? safePage * pageSize : 0;

    const headers = exportCols.map((c) => headerLabel(c) || c.field);
    const display: (string | number | boolean | null | undefined)[][] = [];
    const typed: XlsxValue[][] = [];
    const records: Record<string, unknown>[] = [];
    const raws: unknown[][] = [];
    const sources: unknown[] = [];

    source.forEach(({ row, index }, n) => {
      const shown: (string | number | boolean | null | undefined)[] = [];
      const values: XlsxValue[] = [];
      const record: Record<string, unknown> = {};
      const rawRow: unknown[] = [];
      exportCols.forEach((c, k) => {
        const raw = getByPath(row, c.field);
        rawRow.push(raw);
        let text: string | number | boolean | null | undefined;
        let value: XlsxValue;
        if (c.type === "sequence") {
          // Row numbers: the position in the exported list
          const num = sequenceNumber(c, n, c.sequenceRestartEachPage ? 0 : pageOffset);
          text = num;
          value = num;
        } else if (c.exportValue) {
          text = c.exportValue(raw, row);
          value = text ?? null;
        } else if (c.type === "date") {
          text = toISODate(raw) ?? ""; // spreadsheets read ISO dates reliably
          value = text;
        } else {
          text = displayValue(c, row, index);
          // Keep real numbers, booleans and plain values where there is no formatter that changes the text
          if (c.type === "number" && typeof raw === "number" && Number.isFinite(raw)) value = raw;
          else if (c.type === "boolean" && typeof raw === "boolean") value = raw;
          else if (c.valueFormatter) value = text;
          else if (raw === null || raw === undefined) value = null;
          else if (typeof raw === "string" || typeof raw === "boolean" || (typeof raw === "number" && Number.isFinite(raw))) value = raw;
          else if (raw instanceof Date) value = Number.isNaN(raw.getTime()) ? null : raw.toISOString();
          else value = text;
        }
        shown.push(text);
        values.push(value);
        const key = opts.jsonKeys === "header" ? headers[k] : c.field;
        record[key] = c.type === "date" && value === "" ? null : value ?? null;
      });
      display.push(shown);
      typed.push(values);
      records.push(record);
      raws.push(rawRow);
      sources.push(row);
    });
    // Master headers: one line of names per level, above the column names. A run of neighbouring columns in the same group becomes one cell.
    let groupRows: { label: string; span: number }[][] | null = null;
    if (opts.groupHeaders !== false && hasGroups) {
      const chains = exportCols.map((c) => flat.chain(groupOf(c.field)));
      const depth = chains.reduce((m, ch) => Math.max(m, ch.length), 0);
      groupRows = Array.from({ length: depth }, (_, level) => {
        const row: { label: string; span: number }[] = [];
        let lastId: string | undefined;
        chains.forEach((ch) => {
          const id = ch[level];
          const last = row[row.length - 1];
          if (id && id === lastId && last) last.span++;
          else row.push({ label: id ? flat.defs.get(id)?.headerName ?? "" : "", span: 1 });
          lastId = id;
        });
        return row;
      });
      if (groupRows.every((row) => row.every((g) => g.label === ""))) groupRows = null; // nothing in a group is being exported
    }
    return { opts, cols: exportCols, headers, groupRows, display, typed, records, raws, sources };
  };

  const fileName = (opts: ExportOptions, extension: string) => `${opts.filename ?? "export"}.${extension}`;

  const buildCsv = (options: ExportOptions = {}) => {
    const t = buildTable(options);
    return toCsv(t.headers, t.display, { sanitize: t.opts.sanitize, groupRows: t.groupRows });
  };
  const runExport = (options: ExportOptions = {}) => {
    const opts = { ...exportDefaults, ...options };
    downloadCsv(buildCsv(options), fileName(opts, "csv"));
  };

  const buildJson = (options: ExportOptions = {}) => {
    const t = buildTable(options);
    return JSON.stringify(t.records, null, t.opts.jsonIndent ?? 2);
  };
  const runExportJson = (options: ExportOptions = {}) => {
    const opts = { ...exportDefaults, ...options };
    downloadBlob(new Blob([buildJson(options)], { type: "application/json;charset=utf-8" }), fileName(opts, "json"));
  };

  const buildXlsxFile = async (options: ExportOptions = {}) => {
    const t = buildTable(options);
    const xcols: XlsxColumn[] = t.cols.map((c) => ({
      header: headerLabel(c) || c.field,
      kind: c.type === "number" || c.type === "sequence" ? "number" : c.type === "date" ? "date" : c.type === "boolean" ? "boolean" : "text",
      align: c.align ?? (c.type === "number" || c.type === "sequence" ? "right" : undefined),
    }));
    return buildXlsx(xcols, t.typed, { sheetName: t.opts.sheetName, groupRows: t.groupRows });
  };
  const runExportXlsx = async (options: ExportOptions = {}) => {
    const opts = { ...exportDefaults, ...options };
    downloadBlob(await buildXlsxFile(options), fileName(opts, "xlsx"));
  };

  const buildPdfFile = async (options: ExportOptions = {}) => {
    // A PDF only ever holds the rows on screen or the selected rows: "all matching rows" (filtered) becomes "visible"
    const wanted = options.scope ?? exportDefaults.scope;
    const t = buildTable({ ...options, scope: wanted === "selected" ? "selected" : "visible" });
    // pdf.ts loads jsPDF only now, when someone really exports a PDF
    return buildPdf(
      {
        headers: t.headers,
        groupRows: t.groupRows,
        rows: t.display.map((r) => r.map((v) => (v === null || v === undefined ? "" : String(v)))),
        aligns: t.cols.map((c) => c.align ?? (c.type === "number" || c.type === "sequence" ? "right" : undefined)),
        fields: t.cols.map((c) => c.field),
        sources: t.sources,
        raw: t.raws,
      },
      t.opts.pdf as PdfExportOptions | undefined,
      // Only when asked: read the grid's colours, stripes and borders from the page
      (t.opts.pdf as PdfExportOptions | undefined)?.matchGridStyle ? readGridStyle(rootRef.current) : undefined
    );
  };
  const runExportPdf = async (options: ExportOptions = {}) => {
    const opts = { ...exportDefaults, ...options, filename: resolvePdf(options).filename ?? options.filename ?? exportDefaults.filename };
    downloadBlob(await buildPdfFile(options), fileName(opts, "pdf"));
  };

  /**
   * Every PDF layout of `exportable.pdf` (the array), one after the other: as separate downloads, or packed in one ZIP.
   * With one layout (or an object) it is just that PDF.
   */
  const runExportAllPdfs = async (options: ExportOptions = {}, as: "files" | "zip" = "files") => {
    const list = Array.isArray(options.pdf) ? options.pdf : pdfDefaults;
    const count = Math.max(1, list.length);
    const used = new Set<string>();
    const files: { name: string; blob: Blob }[] = [];
    for (let i = 0; i < count; i++) {
      const o: ExportOptions = { ...options, pdfPreset: i };
      const opts = { ...exportDefaults, ...o, filename: resolvePdf(o).filename ?? o.filename ?? exportDefaults.filename };
      // Two layouts must not end up with the same file name: the second would replace the first
      let name = fileName(opts, "pdf");
      for (let n = 2; used.has(name); n++) name = fileName({ ...opts, filename: `${opts.filename ?? "export"}-${n}` }, "pdf");
      used.add(name);
      files.push({ name, blob: await buildPdfFile(o) });
    }
    if (as === "zip" && files.length > 1) {
      downloadBlob(await zipFiles(files), `${options.filename ?? exportDefaults.filename ?? "export"}-pdfs.zip`);
      return;
    }
    // Separate files. Browsers may ask once to allow several downloads; a short pause between them keeps each one apart.
    for (const f of files) {
      downloadBlob(f.blob, f.name);
      if (files.length > 1) await new Promise((r) => setTimeout(r, 350));
    }
  };

  /** Exports in any format. Rejects when the export fails (for example a PDF library is missing). */
  const exportAs = async (format: ExportFormat, options: ExportOptions = {}) => {
    if (format === "csv") return runExport(options);
    if (format === "json") return runExportJson(options);
    if (format === "xlsx") return runExportXlsx(options);
    return runExportPdf(options);
  };
  const exportAllFromToolbar = async (scope: MenuScope, as: "files" | "zip") => {
    try {
      await runExportAllPdfs({ scope }, as);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      if (onExportError) onExportError(err, "pdf");
      else console.error("[react-gridix] PDF export failed:", err);
    }
  };
  /** The toolbar's version: a failure goes to `onExportError` (or the console) instead of becoming an unhandled rejection. */
  const exportFromToolbar = async (format: ExportFormat, options: ExportOptions = {}) => {
    try {
      await exportAs(format, options);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      if (onExportError) onExportError(err, format);
      else console.error(`[react-gridix] ${format.toUpperCase()} export failed:`, err);
    }
  };

  // The export menu: which rows, and how many each choice would export
  const [menuScope, setMenuScope] = useState<MenuScope>("visible");
  const selectedCount = entries.filter((e) => selectedSet.has(e.id)).length;
  const scopeChoices: ExportScopeChoice[] = [
    { value: "visible", label: "Visible rows", count: pageRows.length },
    // Without pagination the visible rows already are every matching row
    ...(pagination ? [{ value: "filtered" as const, label: "All matching rows", count: processed.length }] : []),
    ...(selectionMode ? [{ value: "selected" as const, label: "Selected rows", count: selectedCount }] : []),
  ];
  // A choice that is gone (selection emptied, pagination switched off) falls back to the visible rows
  const activeScope: MenuScope = scopeChoices.some((c) => c.value === menuScope && c.count > 0) ? menuScope : "visible";

  // ==========================================================================================
  // Saving and restoring the state (order, groups, widths, hidden columns, sort, filters ...)
  // ==========================================================================================

  // ==========================================================================================
  // Charts
  // ==========================================================================================

  const chartsOn = !!chart;
  const chartOpts: ChartOptions = typeof chart === "object" ? chart : {};
  const colByField = useMemo(() => new Map<string, ColumnDef<T>>(ordered.map((c) => [c.field as string, c])), [ordered]);
  /** The rows by id, in the form the chart builder reads. Built only while a chart is open. */
  const chartRows = useMemo(() => {
    if (!charts.charts.length) return null;
    return new Map<string | number, ChartRow>(
      entries.map((e) => [
        e.id,
        {
          id: e.id,
          get: (f) => getByPath(dataRef.current[e.index] ?? e.row, f),
          text: (f) => {
            const col = colByField.get(f);
            const row = dataRef.current[e.index] ?? e.row;
            return col ? displayValue(col, row, e.index) : String(getByPath(row, f) ?? "");
          },
        },
      ])
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, colByField, charts.charts.length, data]);
  const headerFor = (f: string) => {
    const c = colByField.get(f);
    return c ? headerLabel(c) || f : f;
  };
  const chartDatas = chartRows ? charts.charts.map((spec) => buildChartData(spec, chartRows, headerFor)) : [];

  /** Does a column hold numbers? Its `type`, else most of the non-empty values in `pool` are numbers. */
  const isNumericCol = (c: ColumnDef<T>, pool: Entry<T>[] = visible) => {
    if (c.type === "number") return true;
    if (c.type === "boolean" || c.type === "date" || c.type === "sequence" || c.cellChart) return false;
    let n = 0;
    let num = 0;
    for (const e of pool.slice(0, 40)) {
      const v = getByPath(dataRef.current[e.index] ?? e.row, c.field);
      if (v === null || v === undefined || v === "") continue;
      n++;
      if (toNumber(v) !== null) num++;
    }
    return n > 0 && num / n >= 0.6;
  };
  const chartColumns: ChartColumnInfo[] = ordered.filter((c) => c.type !== "sequence" && !c.cellChart).map((c) => ({ field: c.field, label: headerLabel(c) || c.field, numeric: isNumericCol(c) }));

  /** Opens a chart window. See `DataGridApi.openChart`. */
  const openChart = (req: ChartRequest = {}): string => {
    const block = selectedBlock();
    const multi = !!block && (block.rows.length > 1 || block.cs.length > 1);
    const { rows: rowsWanted, fields: fieldsWanted, labelField: labelWanted, ...rest } = req;
    let pool: Entry<T>[];
    if (Array.isArray(rowsWanted)) pool = entries.filter((e) => rowsWanted.includes(e.id));
    else if (rowsWanted === "selected") pool = entries.filter((e) => selectedSet.has(e.id));
    else if (rowsWanted === "filtered") pool = processed;
    else if (rowsWanted === "all") pool = entries;
    else if (rowsWanted === "page" || !multi) pool = visible;
    else pool = block!.rows;
    const from = fieldsWanted ? (fieldsWanted.map((f) => colByField.get(f)).filter(Boolean) as ColumnDef<T>[]) : multi ? block!.cs : cols;
    const isNum = (c: ColumnDef<T>) => isNumericCol(c, pool);
    const series = fieldsWanted ?? from.filter(isNum).map((c) => c.field).slice(0, 6);
    // The labels: the first text column of the block, else the first text column of the grid (a name column, say)
    const textCol = (list: ColumnDef<T>[]) => list.find((c) => !isNum(c) && c.type !== "sequence" && c.type !== "boolean" && !c.cellChart);
    const labelField = labelWanted ?? textCol(from)?.field ?? textCol(cols)?.field;
    const w = rest.w ?? chartOpts.width ?? 560;
    const h = rest.h ?? chartOpts.height ?? 400;
    const rootBox = rootRef.current?.getBoundingClientRect();
    const id = charts.open({
      type: chartOpts.defaultType ?? "column",
      fields: series,
      labelField,
      rowIds: pool.slice(0, 2000).map((e) => e.id),
      palette: chartOpts.palette ?? "default",
      legend: chartOpts.legend ?? "bottom",
      docked: chartOpts.docked ?? false,
      w,
      h,
      // Start beside the grid's top left corner, inside the window of the browser
      x: Math.max(8, Math.min((rootBox?.left ?? 80) + 40, window.innerWidth - w - 8)),
      y: Math.max(8, Math.min((rootBox?.top ?? 80) + 40, window.innerHeight - h - 8)),
      ...rest,
    });
    announce("Chart opened");
    return id;
  };
  /** The open chart under the pointer (the front one when they overlap) and which drop zone it is over. */
  const chartHit = (x: number, y: number): { id: string; zone: "series" | "labels" } | null => {
    if (!charts.charts.length) return null;
    let best: { id: string; zone: "series" | "labels" } | null = null;
    let bestZ = -1;
    document.querySelectorAll<HTMLElement>("[data-rg-chart-id]").forEach((el) => {
      const id = el.dataset.rgChartId as string;
      const r = el.getBoundingClientRect();
      const z = charts.order.indexOf(id);
      if (z < 0 || x < r.left || x > r.right || y < r.top || y > r.bottom || z < bestZ) return;
      bestZ = z;
      best = { id, zone: x < r.left + r.width * 0.33 ? "labels" : "series" };
    });
    return best;
  };
  /** A column was dropped on a chart: as its labels, or as a new series (only number columns can be series). */
  const dropOnChart = (hit: { id: string; zone: "series" | "labels" }, fields: string[]) => {
    if (hit.zone === "labels") {
      charts.update(hit.id, { labelField: fields[0] });
      announce(`${headerFor(fields[0])} is now the chart's labels`);
      return;
    }
    const spec = charts.charts.find((c) => c.id === hit.id);
    if (!spec) return;
    const add = fields.filter((f) => !spec.fields.includes(f) && colByField.get(f) && isNumericCol(colByField.get(f) as ColumnDef<T>, spec.rowIds.length ? entries.filter((e) => spec.rowIds.includes(e.id)) : visible));
    if (!add.length) return announce("Only number columns can be added to a chart");
    charts.update(hit.id, (c) => ({ fields: [...c.fields, ...add] }));
    announce(`${add.map(headerFor).join(", ")} added to the chart`);
  };
  // Tell the app when the charts change
  const lastChartsKey = useRef("");
  useEffect(() => {
    const key = JSON.stringify(charts.charts);
    if (key === lastChartsKey.current) return;
    const first = lastChartsKey.current === "" && charts.charts.length === 0;
    lastChartsKey.current = key;
    if (!first) onChartChange?.(charts.charts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charts.charts]);
  const chartScope = headerActionScope === "all" ? "all" : headerActionScope === "filtered" ? "filtered" : "page";
  // The PDF layout of the chart's PDF button: its own (`chart.pdf`), else the first layout of `exportable.pdf`
  const chartPdf: PdfExportOptions | undefined = chartOpts.pdf ?? pdfDefaults[0];
  const chartMenuOn = chartsOn && chartOpts.menu !== false;

  const gridState: GridState = {
    columnOrder: orderValue,
    columnGroups: groupValue,
    columnWidths: widths,
    hiddenColumns: [...hidden],
    deletedColumns: [...deleted],
    collapsedGroups: collapsedValue,
    sort,
    filters,
    search,
    pageSize,
    page,
    groupsOpen: groupOpen,
    charts: charts.charts,
  };
  const stateJson = JSON.stringify(gridState);

  /** Applies the parts of a state that are present. Anything that is not the right shape is ignored (saved data can be old or edited). */
  const applyState = (st: Partial<GridState>) => {
    const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
    const known = new Set<string>(columns.map((c) => c.field as string));
    if (st.columnOrder === null || Array.isArray(st.columnOrder)) {
      setOrderValue(st.columnOrder === null ? null : st.columnOrder.filter((f) => typeof f === "string" && known.has(f)));
    }
    if (st.columnGroups === null || isObj(st.columnGroups)) setGroupValue(st.columnGroups as Record<string, string | null> | null);
    if (isObj(st.columnWidths)) {
      setWidths(Object.fromEntries(Object.entries(st.columnWidths).filter(([f, w]) => known.has(f) && typeof w === "number" && w >= 0)) as Record<string, number>);
    }
    if (Array.isArray(st.hiddenColumns)) setHidden(new Set(st.hiddenColumns.filter((f) => known.has(f))));
    if (Array.isArray(st.deletedColumns)) setDeleted(new Set(st.deletedColumns.filter((f) => known.has(f))));
    if (Array.isArray(st.collapsedGroups)) setCollapsedValue(st.collapsedGroups.filter((g) => typeof g === "string" && flat.defs.has(g)));
    if (Array.isArray(st.sort)) setSort(st.sort.filter((x) => x && known.has(x.field) && (x.direction === "asc" || x.direction === "desc")));
    if (isObj(st.filters)) setFilters(st.filters as Record<string, FilterValue>);
    if (typeof st.search === "string") setSearch(st.search);
    if (typeof st.pageSize === "number" && st.pageSize > 0) changePageSize(st.pageSize);
    if (typeof st.page === "number" && st.page >= 0) setPage(st.page);
    if (isObj(st.groupsOpen)) setGroupOpen(st.groupsOpen as Record<string, boolean>);
    if (Array.isArray(st.charts)) charts.replaceAll(st.charts.filter((c) => c && typeof c.id === "string" && Array.isArray(c.fields)).map((c) => newSpec(c.id, c)));
  };
  const resetState = () =>
    applyState({
      columnOrder: null,
      columnGroups: null,
      columnWidths: {},
      hiddenColumns: columns.filter((c) => c.hidden).map((c) => c.field),
      deletedColumns: [],
      collapsedGroups: defaultCollapsedGroups ?? [...flat.defs.values()].filter((g) => g.defaultCollapsed).map((g) => g.groupId),
      sort: toSortList(defaultSort),
      filters: {},
      search: "",
      pageSize: initialPageSize,
      page: 0,
      groupsOpen: {},
    });

  const partsKey = (stateParts ?? ["columnOrder", "columnGroups", "columnWidths", "hiddenColumns", "sort", "filters", "pageSize"]).join(",");
  const storageName = stateKey ? `rg-state:${stateKey}` : null;
  const stateReady = useRef(false); // false until the saved state (if any) has been applied

  // Restore once, after the first render (the browser only, so server rendering and hydration are not affected)
  useEffect(() => {
    if (storageName) {
      try {
        const saved = window.localStorage.getItem(storageName);
        if (saved) applyState(JSON.parse(saved));
      } catch {
        /* storage blocked or the saved text is broken: start from the defaults */
      }
    }
    // Saving starts one tick later, so the defaults of the first render never overwrite what was saved
    const t = setTimeout(() => (stateReady.current = true), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save and report changes, after a short pause so a drag (many small changes) is one save
  useEffect(() => {
    if (!stateReady.current || (!storageName && !onStateChange)) return;
    const t = setTimeout(() => {
      if (storageName) {
        try {
          const parts = partsKey.split(",") as (keyof GridState)[];
          window.localStorage.setItem(storageName, JSON.stringify(Object.fromEntries(parts.map((k) => [k, gridState[k]]))));
        } catch {
          /* storage full or blocked: nothing to do */
        }
      }
      onStateChange?.(JSON.parse(stateJson) as GridState);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateJson, partsKey, storageName]);

  // ==========================================================================================
  // Context menu (right click)
  // ==========================================================================================

  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[] } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  /** The built-in menu for a cell. Items that cannot work (nothing to paste into, no undo history) are left out or greyed. */
  const cellMenuItems = (entry: Entry<T>, c: ColumnDef<T>, targets: (string | number)[]): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];
    if (clipboard) {
      const editable = cellEditable(c, baseParams(c, dataRef.current[entry.index] ?? entry.row, entry.index));
      items.push(
        { id: "copy", label: "Copy", shortcut: "Ctrl+C", onClick: () => copyViaMenu(false) },
        { id: "cut", label: "Cut", shortcut: "Ctrl+X", disabled: !editable, onClick: () => copyViaMenu(true) },
        { id: "paste", label: "Paste", shortcut: "Ctrl+V", disabled: !editable, onClick: () => pasteViaMenu() },
        { id: "sep-clip", separator: true }
      );
    }
    if (undoRedo) {
      items.push(
        { id: "undo", label: "Undo", shortcut: "Ctrl+Z", disabled: undoStack.current.length === 0, onClick: () => void undo() },
        { id: "redo", label: "Redo", shortcut: "Ctrl+Y", disabled: redoStack.current.length === 0, onClick: () => void redo() },
        { id: "sep-undo", separator: true }
      );
    }
    if (chartMenuOn) {
      const block = selectedBlock();
      items.push({ id: "chart", label: block && (block.rows.length > 1 || block.cs.length > 1) ? "Chart selected cells…" : "Chart…", onClick: () => openChart() });
    }
    if (createRow) {
      items.push(
        { id: "insert-above", label: "Insert row above", onClick: () => addRow(undefined, { index: entry.index }) },
        { id: "insert-below", label: "Insert row below", onClick: () => addRow(undefined, { index: entry.index + 1 }) }
      );
    }
    if (onRowsDelete || onRowsChange || createRow) {
      items.push({ id: "delete-rows", label: targets.length > 1 ? `Delete ${targets.length} rows` : "Delete row", danger: true, onClick: () => void deleteRows(targets) });
    }
    // Drop a separator that ended up first, last or doubled
    return tidySeparators(items);
  };

  /**
   * Copy / cut / paste / clear / hide / unhide / delete for one or more neighbouring columns (a column header, or a master header).
   * They work on the rows chosen by `headerActionScope` (default: the rows shown, this page): the columns are treated as a selected block.
   */
  const columnActionItems = (cs: ColumnDef<T>[]): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];
    // Which rows the actions work on: the page (default), every row matching the search and filters, or every row.
    const pool = headerActionScope === "all" ? entries : headerActionScope === "filtered" ? processed : visible;
    const block = pool.length && cs.length ? { rows: pool, cs } : null;
    const first = pool[0];
    // Can anything in these columns be changed? (Looks at the first row, as the rule is normally the same for the whole column.)
    const editable = !!first && cs.some((c) => cellEditable(c, baseParams(c, dataRef.current[first.index] ?? first.row, first.index)));
    if (clipboard && block) {
      items.push(
        { id: "copy", label: "Copy", shortcut: "Ctrl+C", onClick: () => copyViaMenu(false, block) },
        { id: "cut", label: "Cut", shortcut: "Ctrl+X", disabled: !editable, onClick: () => copyViaMenu(true, block) },
        { id: "paste", label: "Paste", shortcut: "Ctrl+V", disabled: !editable, onClick: () => pasteViaMenu(block) }
      );
    }
    if (block && editable) {
      items.push({
        id: "clear-content",
        label: "Clear content",
        onClick: () => {
          clearBlock(block, "clear");
          announce(`${cs.length === 1 ? nameOf(cs[0]) : `${cs.length} columns`} cleared`);
        },
      });
    }
    items.push({ id: "sep-edit", separator: true });
    items.push({ id: "hide-column", label: cs.length === 1 ? "Hide column" : `Hide ${cs.length} columns`, onClick: () => hideColumns(cs.map((c) => c.field)) });
    // Every column that is hidden can be brought back from any header (a hidden column has no header of its own to click)
    const gone = ordered.filter((c) => hidden.has(c.field));
    if (gone.length > 0) {
      gone.slice(0, 8).forEach((c) => items.push({ id: `unhide:${c.field}`, label: `Show "${nameOf(c)}"`, onClick: () => toggleColumn(c.field, false) }));
      if (gone.length > 8) items.push({ id: "unhide-more", label: `${gone.length - 8} more hidden...`, disabled: true });
      items.push({ id: "unhide-all", label: "Show all hidden columns", onClick: () => showColumns(gone.map((c) => c.field)) });
    }
    items.push({ id: "delete-column", label: cs.length === 1 ? "Delete column" : `Delete ${cs.length} columns`, danger: true, onClick: () => deleteColumns(cs.map((c) => c.field)) });
    return items;
  };

  /** Hide several columns at once (one event). */
  const hideColumns = (fields: string[]) => {
    const next = new Set(hidden);
    fields.forEach((f) => next.add(f));
    const going = fields.filter((f) => !hidden.has(f) && !deleted.has(f));
    runColAnim(new Set(going), new Set());
    setHidden(next);
    onColumnVisibilityChange?.([...next]);
  };
  /** Show several hidden columns at once (one event). */
  const showColumns = (fields: string[]) => {
    const next = new Set(hidden);
    fields.forEach((f) => next.delete(f));
    runColAnim(new Set(), new Set(fields.filter((f) => hidden.has(f))));
    setHidden(next);
    onColumnVisibilityChange?.([...next]);
  };
  /** "Delete column": takes the columns out of the grid (the row data is not touched). `resetState()` brings them back. */
  const deleteColumns = (fields: string[]) => {
    rememberColumnPositions();
    // Columns that are on screen slide shut first (like "Hide"); then they are dropped from the table
    const going = fields.filter((f) => !hidden.has(f) && !deleted.has(f) && cols.some((c) => c.field === f));
    setDeleted(new Set([...deleted, ...fields]));
    if (going.length > 0) {
      setDeleting(new Set(going));
      runColAnim(new Set(going), new Set(), () => setDeleting(new Set()));
    }
    // A deleted column must not keep sorting or filtering the rows
    setSort(sort.filter((x) => !fields.includes(x.field)));
    if (fields.some((f) => f in filters)) setFilters(Object.fromEntries(Object.entries(filters).filter(([f]) => !fields.includes(f))));
    onColumnsDelete?.(fields);
    announce(`${fields.length} ${fields.length === 1 ? "column" : "columns"} deleted`);
  };

  /** The built-in menu for a column header. */
  const headerMenuItems = (c: ColumnDef<T>): ContextMenuItem[] => {
    const items: ContextMenuItem[] = columnActionItems([c]);
    if (chartMenuOn) items.push({ id: "chart", label: "Chart column…", onClick: () => openChart({ fields: [c.field], rows: chartScope }) });
    items.push({ id: "sep-sort-top", separator: true });
    if (isSortable(c)) {
      const dir = sort.find((x) => x.field === c.field)?.direction;
      items.push(
        { id: "sort-asc", label: "Sort ascending", disabled: dir === "asc", onClick: () => setSort([{ field: c.field, direction: "asc" }]) },
        { id: "sort-desc", label: "Sort descending", disabled: dir === "desc", onClick: () => setSort([{ field: c.field, direction: "desc" }]) },
        { id: "sort-clear", label: "Clear sort", disabled: !dir, onClick: () => setSort(sort.filter((x) => x.field !== c.field)) },
        { id: "sep-sort", separator: true }
      );
    }
    items.push({ id: "auto-size", label: "Fit column to content", onClick: () => setWidths((w) => autoSizeColumn(c, w) ?? w) });
    items.push({ id: "auto-size-all", label: "Fit all columns", onClick: () => autoSizeAll() });
    // Groups this column is in that are collapsed: a way to open them again
    flat.chain(groupOf(c.field)).filter((g) => collapsedSet.has(g)).forEach((g) => items.push({ id: `expand:${g}`, label: `Expand "${flat.defs.get(g)?.headerName ?? g}"`, onClick: () => toggleGroup(g, false) }));
    if (stateKey || reorderableColumns) items.push({ id: "sep-reset", separator: true }, { id: "reset-state", label: "Reset layout", onClick: () => resetState() });
    return tidySeparators(items);
  };

  /** The built-in menu for a master header: the same actions, for every column under it. */
  const groupMenuItems = (id: string, cs: ColumnDef<T>[]): ContextMenuItem[] => {
    const items: ContextMenuItem[] = columnActionItems(cs);
    if (chartMenuOn) items.push({ id: "chart", label: "Chart columns…", onClick: () => openChart({ fields: cs.filter((c) => c.type !== "sequence").map((c) => c.field), rows: chartScope }) });
    if (isCollapsible(id)) {
      const closed = collapsedSet.has(id);
      items.push({ id: "sep-collapse", separator: true }, { id: "toggle-collapse", label: closed ? "Expand group" : "Collapse group", onClick: () => toggleGroup(id) });
    }
    items.push({ id: "sep-fit", separator: true }, { id: "auto-size", label: "Fit columns to content", onClick: () => setWidths((w) => cs.reduce((acc, c) => autoSizeColumn(c, acc) ?? acc, w)) });
    if (stateKey || reorderableColumns) items.push({ id: "reset-state", label: "Reset layout", onClick: () => resetState() });
    return tidySeparators(items);
  };

  /** Copy through the menu: the browser only allows the clipboard from a user action, and a click is one. */
  const copyViaMenu = (cut: boolean, given?: { rows: Entry<T>[]; cs: ColumnDef<T>[] }) => {
    let text = "";
    const sink = { setData: (_: string, t: string) => void (text = t) } as unknown as DataTransfer;
    if (copyBlock(cut, sink, given)) void navigator.clipboard?.writeText(text).catch(() => undefined);
  };
  /** Paste through the menu. Browsers may ask permission to read the clipboard, or refuse. */
  const pasteViaMenu = (given?: { rows: Entry<T>[]; cs: ColumnDef<T>[] }) => {
    const read = navigator.clipboard?.readText;
    if (!read) return announce("This browser does not allow pasting from the menu. Use Ctrl+V.");
    navigator.clipboard.readText().then((t) => void pasteText(t, given), () => announce("Paste was not allowed. Use Ctrl+V."));
  };

  /** Right click: find the cell or header, make the menu for it, and show it where the pointer is. */
  const onRootContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!contextMenu || inTextBox(e.target)) return;
    const el = e.target as HTMLElement;
    const th = el.closest<HTMLElement>("th[data-rg-field]");
    const td = el.closest<HTMLElement>("td[data-rg-field]");
    const field = (th ?? td)?.dataset.rgField;
    let defaults: ContextMenuItem[];
    let ctx: ContextMenuContext<T>;
    const gid = th?.dataset.rgGroup;
    const col = field ? cols.find((x) => x.field === field) : undefined;
    if (th && gid !== undefined) {
      // A master header: act on the run of columns under it
      const unit = head.rows.flat().find((u) => u.kind === "group" && u.id === gid && `\u0001g:${u.id}:${u.leaves[0].c.field}` === field);
      if (!unit || unit.kind !== "group") return;
      const cs = unit.leaves.map((l) => l.c);
      defaults = groupMenuItems(gid, cs);
      ctx = { area: "group", column: cs[0], field: cs[0].field, groupId: gid, fields: cs.map((c) => c.field) };
    } else if (!col) {
      return; // not on a cell or header: the browser's own menu
    } else if (th) {
      defaults = headerMenuItems(col);
      ctx = { area: "header", column: col, field: col.field };
    } else {
      const id = td!.closest<HTMLElement>("tr[data-rg-row]")?.dataset.rgRow;
      const entry = id === undefined ? undefined : entriesRef.current.find((x) => String(x.id) === id);
      if (!entry) return;
      // Right click outside the current block selects the cell, like a spreadsheet
      const block = selectedBlock();
      const inside = block && block.rows.some((r) => r.id === entry.id) && block.cs.some((x) => x.field === col.field);
      if (!inside) {
        setRange(null);
        setActiveCell({ id: entry.id, field: col.field });
        td!.focus();
      }
      const targets = selected.includes(entry.id) ? selected : [entry.id];
      defaults = cellMenuItems(entry, col, targets);
      ctx = { area: "cell", column: col, field: col.field, row: entry.row, rowId: entry.id, targetRowIds: targets };
    }
    const items = contextMenuItems ? contextMenuItems(ctx, defaults) : defaults;
    if (items.length === 0) return;
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  // ==========================================================================================
  // Footer row (summaries). Only when `footerRow` is on and a column has `footer`.
  // ==========================================================================================

  const footerOpts: FooterRowOptions = typeof footerRow === "object" && footerRow ? footerRow : {};
  const footerScope = footerOpts.scope ?? "filtered";
  /** The summary of every column that has one, ready to draw. Null when the footer is off. */
  const footerCells = useMemo(() => {
    if (!footerRow || !cols.some((c) => c.footer)) return null;
    // Which rows are summarised ("selected" falls back to every row when nothing is selected)
    const source =
      footerScope === "page" ? pageRows : footerScope === "selected" && selectedSet.size > 0 ? processed.filter((e) => selectedSet.has(e.id)) : processed;
    const rowsOf = source.map((e) => e.row);
    const out = new Map<string, ReactNode>();
    for (const c of cols) {
      if (!c.footer) continue;
      const values = rowsOf.map((r) => getByPath(r, c.field));
      if (typeof c.footer === "function") {
        out.set(c.field, c.footer({ values, rows: rowsOf, column: c }));
        continue;
      }
      // Numbers only (a number typed as text, like "75", counts too); empty cells are left out
      const nums = values.map((v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN)).filter((n) => Number.isFinite(n));
      let result: number | null = null;
      if (c.footer === "count") result = values.filter((v) => v !== null && v !== undefined && v !== "").length;
      else if (nums.length) {
        if (c.footer === "sum") result = nums.reduce((a, b) => a + b, 0);
        else if (c.footer === "avg") result = nums.reduce((a, b) => a + b, 0) / nums.length;
        else if (c.footer === "min") result = Math.min(...nums);
        else if (c.footer === "max") result = Math.max(...nums);
      }
      out.set(c.field, result === null ? "" : c.footerFormatter ? c.footerFormatter(result) : result.toLocaleString(undefined, { maximumFractionDigits: 2 }));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [footerRow, footerScope, cols, pageRows, processed, selectedSet]);

  // ==========================================================================================
  // Tooltips (column `tooltip` / `headerTooltip`, group `tooltip`): functions that return JSX, shown after a short rest of the pointer
  // ==========================================================================================

  const [tip, setTip] = useState<{ rect: { left: number; top: number; width: number; height: number }; content: ReactNode } | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const tipShowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tipHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tipTarget = useRef<HTMLElement | null>(null); // the cell or header the pointer is on
  const tipVisible = useRef(false);

  /** Fade the tooltip away, then remove it. */
  const hideTip = () => {
    if (tipShowTimer.current) clearTimeout(tipShowTimer.current);
    tipTarget.current = null;
    if (!tipVisible.current) return;
    tipVisible.current = false;
    setTipOpen(false);
    if (tipHideTimer.current) clearTimeout(tipHideTimer.current);
    tipHideTimer.current = setTimeout(() => setTip(null), 150);
  };

  /** What the tooltip of a cell or header says (null: it has none). The user's function runs only now, not on every mouse move. */
  const tooltipContent = (el: HTMLElement): ReactNode => {
    const field = el.dataset.rgField as string;
    if (el.tagName === "TH") {
      const gid = el.dataset.rgGroup;
      if (gid !== undefined) {
        const def = flat.defs.get(gid);
        return def?.tooltip?.({ groupId: gid, headerName: def.headerName, fields: groupLeaves(gid).map((c) => c.field), collapsed: collapsedSet.has(gid) });
      }
      const c = cols.find((x) => x.field === field);
      return c?.headerTooltip?.({ column: c, field, headerName: headerLabel(c) });
    }
    const c = cols.find((x) => x.field === field);
    if (!c?.tooltip) return null;
    const attr = el.closest<HTMLElement>("tr[data-rg-row]")?.dataset.rgRow;
    const id = attr === undefined ? undefined : idByAttr.get(attr);
    const entry = id === undefined ? undefined : visible.find((v) => v.id === id);
    if (!entry || (editing && editing.id === entry.id && editing.field === c.field)) return null;
    return c.tooltip(baseParams(c, dataRef.current[entry.index] ?? entry.row, entry.index));
  };

  const showTip = (el: HTMLElement) => {
    const content = tooltipContent(el);
    if (content === null || content === undefined || content === false || content === "") return hideTip();
    const r = el.getBoundingClientRect();
    if (tipHideTimer.current) clearTimeout(tipHideTimer.current);
    tipVisible.current = true;
    setTip({ rect: { left: r.left, top: r.top, width: r.width, height: r.height }, content });
    setTipOpen(true);
  };

  /** The pointer moved over something in the grid: find the cell or header it is on and (re)start the wait. */
  const onRootMouseOver = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (drag || rowDrag) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("th[data-rg-field], td[data-rg-field]");
    if (!el || !rootRef.current?.contains(el)) return hideTip();
    if (el === tipTarget.current) return; // still the same cell
    tipTarget.current = el;
    if (tipShowTimer.current) clearTimeout(tipShowTimer.current);
    // Moving from one tooltip to the next shows the next one almost at once
    tipShowTimer.current = setTimeout(() => tipTarget.current === el && showTip(el), tipVisible.current ? 60 : tooltipDelay);
  };

  // A scroll anywhere moves the cell away from under the tooltip
  useEffect(() => {
    if (!tip) return;
    window.addEventListener("scroll", hideTip, true);
    return () => window.removeEventListener("scroll", hideTip, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tip]);
  useEffect(() => () => {
    if (tipShowTimer.current) clearTimeout(tipShowTimer.current);
    if (tipHideTimer.current) clearTimeout(tipHideTimer.current);
  }, []);

  // Expose methods through `apiRef`. Reassigned every render so they always see the latest state.
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      reload: async () => {
        if (loadRowsRef.current) await reloadRows();
        else if (serverSide) runQuery(queryRef.current);
      },
      getCsv: buildCsv,
      exportCsv: runExport,
      getJson: buildJson,
      exportJson: runExportJson,
      getXlsx: buildXlsxFile,
      exportXlsx: runExportXlsx,
      getPdf: buildPdfFile,
      exportPdf: runExportPdf,
      exportAllPdfs: runExportAllPdfs,
      exportAs,
      getRows: (scope = "filtered") =>
        (scope === "visible" ? pageRows : scope === "selected" ? entries.filter((e) => selectedSet.has(e.id)) : processed).map((e) => e.row),
      getColumnOrder: () => ordered.map((c) => c.field),
      setColumnOrder: (fields) => {
        rememberColumnPositions();
        // `null` goes back to the definition: the original order and the original groups
        if (fields === null) commitLayout(null, null);
        else {
          setOrderValue(fields);
          onColumnOrderChange?.(fields);
        }
      },
      undo,
      redo,
      canUndo: () => undoStack.current.length > 0,
      canRedo: () => redoStack.current.length > 0,
      clearHistory: () => {
        undoStack.current = [];
        redoStack.current = [];
        setHistoryTick((t) => t + 1);
      },
      addRow,
      deleteRows,
      getState: () => JSON.parse(stateJson) as GridState,
      setState: applyState,
      resetState,
      expandRow: (id) => !expandedSet.has(id) && setExpandedIds([...expandedIds, id]),
      collapseRow: (id) => expandedSet.has(id) && setExpandedIds(expandedIds.filter((x) => x !== id)),
      expandAllGroups: () => setGroupsOpen(true),
      collapseAllGroups: () => setGroupsOpen(false),
      autoSizeColumn: (field) => {
        const c = cols.find((x) => x.field === field);
        if (c) autoSizeColumn(c);
      },
      autoSizeColumns: autoSizeAll,
      getColumnGroups: () => currentGroups(),
      collapseColumnGroup: (id) => toggleGroup(id, true),
      expandColumnGroup: (id) => toggleGroup(id, false),
      getCollapsedColumnGroups: () => [...collapsedSet],
      deleteColumns,
      showColumns,
      hideColumns,
      openChart,
      closeChart: (id) => (id ? charts.close(id) : charts.charts.forEach((c) => charts.close(c.id))),
      getCharts: () => charts.charts,
      setCharts: (list) => charts.replaceAll(list.map((c) => newSpec(c.id, c))),
      setColumnGroups: (groups) => {
        rememberColumnPositions();
        if (groups === null) commitLayout(null, null);
        else {
          setGroupValue(groups);
          onColumnGroupsChange?.(groups);
        }
      },
      getSelectedRows: () => idsToRows(selected),
      getSelectedRowIds: () => selected,
      selectAll: () => toggleAllRows(true),
      clearSelection: () => setSelected([]),
      refresh: () => {
        if (serverSide) runQuery(queryRef.current);
      },
    };
  });
  useEffect(
    () => () => {
      if (apiRef) apiRef.current = null;
    },
    [apiRef]
  );

  // ==========================================================================================
  // Rendering helpers
  // ==========================================================================================

  /** Variant, classes and styles of a column's checkboxes: grid-level settings first, then the column's. */
  const checkboxLook = (c: ColumnDef<T>) => {
    const opts = c.checkbox ?? {};
    return {
      variant: opts.variant ?? checkboxVariant,
      indicator: opts.indicator,
      className: opts.className,
      style: opts.style,
      classNames: {
        root: cx(classNames.checkbox, opts.classNames?.root),
        control: cx(classNames.checkboxControl, opts.classNames?.control),
        indicator: cx(classNames.checkboxIndicator, opts.classNames?.indicator),
        label: opts.classNames?.label,
      },
      styles: {
        root: { ...styles.checkbox, ...opts.styles?.root },
        control: { ...styles.checkboxControl, ...opts.styles?.control },
        indicator: { ...styles.checkboxIndicator, ...opts.styles?.indicator },
        label: opts.styles?.label,
      },
    };
  };

  // A click on a checkbox should not also count as a click or double-click on the row or header.
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  /** The checkbox in a `type: "boolean"` column. One click saves the new value. */
  const renderCheckbox = (c: ColumnDef<T>, params: CellParams<T>) => (
    <span className="rg-grid__checkbox-cell" onClick={stop} onDoubleClick={stop}>
      <Checkbox
        {...checkboxLook(c)}
        checked={Boolean(params.value)}
        disabled={!params.editable}
        aria-label={`Toggle ${nameOf(c)}`}
        onChange={(next) => params.updateValue(next)}
      />
    </span>
  );

  /** The rows a header checkbox acts on: rows matching the search and filters (all pages) whose cell is editable. */
  const headerTargets = (c: ColumnDef<T>) => processed.filter((e) => cellEditable(c, baseParams(c, e.row, e.index)));

  /** Sets the column to `value` in every target row, then fires onCellEdit per changed row and onRowsChange once. */
  const setAllInColumn = (c: ColumnDef<T>, value: boolean) => {
    const targets = new Map(headerTargets(c).map((e) => [e.index, e]));
    const changes: CellEditEvent<T>[] = [];
    const next = dataRef.current.map((row, i) => {
      const entry = targets.get(i);
      if (!entry) return row;
      const oldValue = getByPath(row, c.field);
      if (Boolean(oldValue) === value) return row;
      if (c.validate && messageFor(c, c.validate(value, row))) return row; // rejected rows stay as they are
      const nextRow = setByPath(row, c.field, value);
      changes.push({ rowId: entry.id, rowIndex: i, field: c.field, oldValue, newValue: value, row: nextRow });
      return nextRow;
    });
    if (changes.length === 0) return;
    applyData(next);
    changes.forEach((ev) => onCellEdit?.(ev));
    onRowsChange?.(next);
  };

  /** The select-all checkbox shown in the header of a column with `headerCheckbox`. */
  const renderHeaderCheckbox = (c: ColumnDef<T>) => {
    const targets = headerTargets(c);
    // With no editable rows the box is disabled but still shows the real state of the matching rows.
    const base = targets.length > 0 ? targets : processed;
    const on = base.filter((e) => Boolean(getByPath(e.row, c.field))).length;
    const all = base.length > 0 && on === base.length;
    return (
      <span className="rg-grid__header-checkbox" onClick={stop} onDoubleClick={stop}>
        <Checkbox
          {...checkboxLook(c)}
          checked={all}
          indeterminate={on > 0 && !all}
          disabled={targets.length === 0}
          label={headerLabel(c) || undefined}
          aria-label={`Select all ${nameOf(c)}`}
          onChange={(next) => setAllInColumn(c, next)}
        />
      </span>
    );
  };

  const renderEditor = (entry: Entry<T>, c: ColumnDef<T>, ed: EditState) => {
    if (c.cellEditor) {
      return (
        <div
          className="rg-grid__custom-editor"
          onBlur={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            if (ed.session !== sessionRef.current) return;
            if (!finishEdit(entry, c, { value: draftRef.current }, { focus: false })) abandonRejected(entry, c);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              stopEditing();
              focusCell(entry.id, c.field);
            }
          }}
        >
          {createElement(c.cellEditor, {
            value: ed.draft,
            row: entry.row,
            rowIndex: entry.index,
            field: c.field,
            column: c,
            onChange: (value: unknown) => {
              draftRef.current = value;
              hideBubble(); // the user is fixing the value: drop the old message
              setEditing((prev) => (prev && prev.session === ed.session ? { ...prev, draft: value, invalid: false } : prev));
            },
            onCommit: (value?: unknown, move: MoveDirection = "none") => {
              if (ed.session !== sessionRef.current) return;
              finishEdit(entry, c, { value: value === undefined ? draftRef.current : value }, { move });
            },
            onCancel: () => {
              stopEditing();
              focusCell(entry.id, c.field);
            },
          })}
        </div>
      );
    }

    // The built-in editor: a text box, or the browser's date picker for `type: "date"`
    const isDate = c.type === "date";

    // Dates: a text box with a calendar that drops down under it (see DateEditor)
    if (isDate) {
      return (
        <DateEditor
          value={ed.draft === null || ed.draft === undefined ? "" : String(ed.draft)}
          label={`Edit ${nameOf(c)}`}
          invalid={ed.invalid}
          min={c.dateMin}
          max={c.dateMax}
          locale={c.dateLocale}
          theme={theme}
          className={cx("rg-grid__editor", ed.invalid && "rg-grid__editor--invalid", classNames.editor)}
          style={{ textAlign: c.align, ...styles.editor }}
          onChange={(text) => {
            hideBubble();
            setEditing((prev) => (prev ? { ...prev, draft: text, invalid: false } : prev));
          }}
          // Clicking a day saves it right away (an empty string, from Clear, saves "no date")
          onPick={(iso) => {
            if (ed.session !== sessionRef.current) return;
            if (!finishEdit(entry, c, { text: iso }, { focus: true })) return;
          }}
          onBlur={(e) => {
            if (ed.session !== sessionRef.current) return;
            if (!finishEdit(entry, c, { text: e.currentTarget.value }, { focus: false })) abandonRejected(entry, c);
          }}
          onKeyDown={(e) => onTextEditorKeyDown(e, entry, c)}
        />
      );
    }

    return (
      <input
        autoFocus
        type={isDate ? "date" : "text"}
        min={isDate ? c.dateMin : undefined}
        max={isDate ? c.dateMax : undefined}
        className={cx("rg-grid__editor", ed.invalid && "rg-grid__editor--invalid", classNames.editor)}
        style={{ textAlign: c.align, ...styles.editor }}
        value={ed.draft === null || ed.draft === undefined ? "" : String(ed.draft)}
        inputMode={c.type === "number" ? "decimal" : undefined}
        aria-label={`Edit ${nameOf(c)}`}
        aria-invalid={ed.invalid || undefined}
        onChange={(e) => {
          const text = e.target.value;
          hideBubble();
          setEditing((prev) => (prev ? { ...prev, draft: text, invalid: false } : prev));
        }}
        onFocus={(e) => {
          const el = e.currentTarget;
          if (isDate) return; // date inputs have no text selection to set
          if (ed.select === "all") el.select();
          else el.setSelectionRange(el.value.length, el.value.length);
        }}
        onBlur={(e) => {
          if (ed.session !== sessionRef.current) return;
          // Clicking away from a half-typed date throws the edit away instead of clearing the date
          if (isBadDateInput(e.currentTarget)) return stopEditing();
          if (!finishEdit(entry, c, { text: e.currentTarget.value }, { focus: false })) abandonRejected(entry, c);
        }}
        onKeyDown={(e) => onTextEditorKeyDown(e, entry, c)}
      />
    );
  };

  // What a custom filter component is given as `values`: every raw value of its column. Only built for columns that have one.
  const customValuesByField = useMemo(() => {
    const map = new Map<string, unknown[]>();
    for (const c of cols) if (c.filterable && c.customFilter) map.set(c.field, data.map((r) => getByPath(r, c.field)));
    return map;
  }, [cols, data]);

  // Options for "select" filters, built from the rows. Only computed for columns that need them.
  const optionsByField = useMemo(() => {
    const map = new Map<string, FilterOption[]>();
    for (const c of cols) {
      if (c.filterable && !c.filterRenderer && !c.customFilter && resolveFilterKind(c) === "select") {
        map.set(c.field, buildOptions(c, data, (r) => getByPath(r, c.field), (r, i) => displayValue(c, r, i)));
      }
    }
    return map;
  }, [cols, data]);

  // ==========================================================================================
  // Rendering: toolbar, pager, header, rows
  // ==========================================================================================

  // Animation timing from the props becomes CSS variables on the root (the CSS reads them)
  const animationVars = {
    ...(rowAnimationDuration !== undefined ? { "--rg-row-duration": `${rowAnimationDuration}ms`, "--rg-row-exit-duration": `${Math.round(rowAnimationDuration * 0.8)}ms` } : null),
    ...(rowAnimationStagger !== undefined ? { "--rg-row-stagger": `${rowAnimationStagger}ms` } : null),
  } as CSSProperties;

  const isStriped = striped || !!stripeColors;
  const stripeVars = (stripeColors ? { "--rg-stripe-a": stripeColors[0], "--rg-stripe-b": stripeColors[1] } : undefined) as CSSProperties | undefined;

  const showTopPager = showFooter && pagination && (paginationPosition === "top" || paginationPosition === "both");
  const showBottomPager = showFooter && pagination && (paginationPosition === "bottom" || paginationPosition === "both");
  // `showToolbar={false}` removes the whole toolbar row even when searchable, columnMenu, exportable or toolbar are used
  const showToolbar = allowToolbar && (searchable || !!toolbar || columnMenu || !!exportable || (chartsOn && !!chartOpts.toolbarButton));

  const renderPager = (position: "top" | "bottom") => (
    <div
      className={cx("rg-grid__footer", position === "top" && "rg-grid__footer--top", classNames.footer)}
      style={styles.footer}
      data-position={position}
    >
      <span {...slot("rowCount", "rg-grid__count")}>
        {total === 0 ? "0 rows" : `${rangeStart}–${rangeEnd} of ${total}`}
        {selectionMode && selected.length > 0 ? ` · ${selected.length} selected` : ""}
      </span>
      <div {...slot("pagination", "rg-grid__pagination")}>
        <label className="rg-grid__page-size-label">
          Rows per page
          <select value={pageSize} onChange={(e) => changePageSize(Number(e.target.value))} {...slot("pageSize", "rg-grid__page-size")}>
            {(pageSizeOptions.includes(pageSize) ? pageSizeOptions : [...pageSizeOptions, pageSize].sort((a, b) => a - b)).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-label="First page" disabled={safePage === 0} onClick={() => setPage(0)} {...slot("pageButton", "rg-grid__page-btn")}>
          «
        </button>
        <button type="button" aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} {...slot("pageButton", "rg-grid__page-btn")}>
          ‹
        </button>
        <span {...slot("pageInfo", "rg-grid__page-info")}>
          Page {safePage + 1} of {pageCount}
        </span>
        <button type="button" aria-label="Next page" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} {...slot("pageButton", "rg-grid__page-btn")}>
          ›
        </button>
        <button type="button" aria-label="Last page" disabled={safePage >= pageCount - 1} onClick={() => setPage(pageCount - 1)} {...slot("pageButton", "rg-grid__page-btn")}>
          »
        </button>
      </div>
    </div>
  );

  /**
   * The arrow in a sortable header. `"default"` is the text arrow (▲ ▼ ↕), `"arrow"` the smooth rotating SVG
   * arrow, and a component is drawn with `{ column, direction, priority }`. A column's own setting wins.
   */
  const renderSortIndicator = (c: ColumnDef<T>, direction: "asc" | "desc" | null, priority: number | undefined) => {
    // The custom indicator only appears once the column is sorted; before that the default ↕ stays visible
    const setting = direction === null ? "default" : (c.sortIndicator ?? sortIndicator);
    const custom = setting !== "default";
    // The default and custom indicators turn smoothly (unless switched off); "arrow" turns itself
    const turns = sortIndicatorRotate && setting !== "arrow";
    const body =
      setting === "arrow" ? (
        <SortArrow direction={direction} priority={priority} />
      ) : setting !== "default" ? (
        createElement(setting, { column: c, direction, priority })
      ) : // Default: ↕ before sorting, then one ▲ that turns into ▼ (or stays ▲ when not turning)
      turns ? (
        direction ? "▲" : "↕"
      ) : (
        direction === "asc" ? "▲" : direction === "desc" ? "▼" : "↕"
      );
    return (
      <span {...slot("sortIndicator", cx("rg-grid__sort", custom && "rg-grid__sort--custom"))} aria-hidden="true" data-direction={direction ?? "none"}>
        {turns ? <SortTurn direction={direction}>{body}</SortTurn> : body}
        {/* With several sorted columns, show the priority of each (outside the turning part) */}
        {setting === "default" && priority !== undefined && <sup className="rg-grid__sort-order">{priority}</sup>}
      </span>
    );
  };

  /** One placeholder row shown while loading. */
  // A column with its own `skeleton` switches the placeholder rows to one cell per column
  const hasColumnSkeleton = cols.some((c) => c.skeleton);
  const renderSkeletonRow = (i: number) => (
    <tr key={`sk${i}`} className="rg-grid__tr rg-grid__skeleton-row" aria-hidden="true" style={virtualize ? { height: rowHeight } : undefined}>
      {skeletonRow && !hasColumnSkeleton ? (
        // A custom component draws the whole row content inside one wide cell
        <td colSpan={colSpan} className="rg-grid__td rg-grid__skeleton-cell">
          {createElement(skeletonRow, { rowIndex: i, columns: cols })}
        </td>
      ) : (
        <>
          {reorderableRows && <td className="rg-grid__td rg-grid__drag-cell" />}
          {renderDetail && <td className="rg-grid__td rg-grid__expand-cell" />}
          {selectionMode && (
            <td className="rg-grid__td">
              <span {...slot("skeleton", "rg-grid__skeleton")} style={{ ...styles.skeleton, width: 18 }} />
            </td>
          )}
          {cols.map((c, j) => (
            <td key={c.field} className="rg-grid__td" style={{ textAlign: c.align }}>
              {c.skeleton ? (
                // The column's own placeholder
                createElement(c.skeleton, { rowIndex: i, column: c })
              ) : (
                /* Vary the bar widths a little so the placeholder does not look like a grid of identical stripes */
                <span {...slot("skeleton", "rg-grid__skeleton")} style={{ ...styles.skeleton, width: `${55 + ((i * 7 + j * 13) % 35)}%` }} />
              )}
            </td>
          ))}
        </>
      )}
    </tr>
  );

  /**
   * The number shown in a `type: "sequence"` column for the row at position `i` of the rows on screen.
   * It counts from `sequenceStart` (default 1) in the filtered, sorted list, so it starts again at 1 after
   * a search or filter. Later pages continue the count unless `sequenceRestartEachPage` is set.
   */
  const sequenceNumber = (c: ColumnDef<T>, i: number, rowsBefore = pagination && !c.sequenceRestartEachPage ? safePage * pageSize : 0) =>
    (c.sequenceStart ?? 1) + rowsBefore + i;

  /** The row, plus its detail panel when it is open (`renderDetail`). */
  const renderRow = (entry: Entry<T>, i: number, ghost?: Ghost<T>, motion?: "open" | "close") => {
    const tr = renderRowElement(entry, i, ghost, motion);
    if (!renderDetail) return tr;
    const open = !ghost && expandedSet.has(entry.id);
    const current = dataRef.current[entry.index] ?? entry.row;
    // Always a Fragment (even when closed), so opening a row does not make React re-create the row itself
    return (
      <Fragment key={ghost ? `ghost:${entry.id}` : entry.id}>
        {tr}
        {open && (
          <tr className="rg-grid__detail-row" data-rg-detail={String(entry.id)}>
            <td colSpan={colSpan} className="rg-grid__detail-cell">
              {/* Sticky and as wide as the grid, so the panel stays in view when the grid is scrolled sideways */}
              <div className="rg-grid__detail" style={{ width: boxW || undefined }}>
                {renderDetail({ row: current, rowId: entry.id, rowIndex: entry.index })}
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  /** The header row of a group: chevron, the value and the number of rows. Click it to open or close the group. */
  const renderGroupRow = (g: { key: string; entries: Entry<T>[] }) => {
    const open = isGroupOpen(g.key);
    const first = g.entries[0].row;
    const col = columns.find((c) => c.field === groupBy);
    const value = groupBy ? getByPath(first, groupBy) : undefined;
    const label = g.key === "" ? "(Blank)" : col ? displayValue(col, first, g.entries[0].index) : g.key;
    const toggle = () => {
      setGroupsOpen(!open, g.key);
      onGroupToggle?.({ key: g.key, value, expanded: !open });
      announce(`${label} ${open ? "collapsed" : "expanded"}`);
    };
    return (
      <tr key={`group:${g.key}`} className={cx("rg-grid__group-row", !open && "rg-grid__group-row--closed")} onClick={toggle}>
        <td colSpan={colSpan} className="rg-grid__group-cell">
          {/* Sticky: the label stays in view while the grid is scrolled sideways */}
          <div className="rg-grid__group-label">
            <button type="button" className={cx("rg-grid__expander", open && "rg-grid__expander--open")} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${label}`} onClick={(e) => { e.stopPropagation(); toggle(); }}>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {groupRenderer
              ? groupRenderer({ field: groupBy as string, value, label, count: g.entries.length, expanded: open, rows: g.entries.map((e) => e.row) })
              : (<><strong>{label}</strong> <span className="rg-grid__group-count">({g.entries.length})</span></>)}
          </div>
        </td>
      </tr>
    );
  };

  /**
   * One data row: the selection cell, then a cell per visible column. `i` is the position in `visible`.
   * With `ghost` it is a row that is on its way out: it plays its exit animation and cannot be used.
   */
  const renderRowElement = (entry: Entry<T>, i: number, ghost?: Ghost<T>, motion?: "open" | "close") => {
    const { row, id, index } = entry;
    // A row of a group that is closing is still drawn, as a picture on its way out (it is not a ghost: it is removed when the timer of `groupMotion` ends)
    const leaving = !!ghost || motion === "close";
    const extraClass = typeof rowClassName === "function" ? rowClassName(row, index) : rowClassName;
    const extraStyle = typeof rowStyle === "function" ? rowStyle(row, index) : rowStyle;
    const isSelected = selectedSet.has(id);
    const animationClass = typeof rowAnimationClassName === "function" ? rowAnimationClassName(row, index) : rowAnimationClassName;
    const exitClass = typeof rowExitAnimationClassName === "function" ? rowExitAnimationClassName(row, index) : rowExitAnimationClassName;
    // Built-in animations: a base class (timing, delay) plus one class per animation name. A custom class replaces them.
    // Nothing was on screen before (skeleton, empty grid, first paint): these rows just appear
    // (also after a reload: the skeleton was on screen, so the new rows are not an "addition" to the old ones)
    if (animOn && !leaving && (shown.current.rows.length === 0 || shown.current.loading)) calmIds.current.add(id);
    const calm = calmIds.current.has(id);
    const enterClasses = calm ? undefined : animationClass || (enterAnim === "none" ? undefined : cx("rg-grid__row--enter", `rg-row-in--${enterAnim}`));
    const exitClasses = exitClass || cx("rg-grid__row--exit", exitAnim !== "none" && `rg-row-out--${exitAnim}`);
    return (
      <tr
        key={ghost ? `ghost:${id}` : id}
        data-rg-row={leaving ? undefined : String(id)}
        ref={
          leaving
            ? undefined
            : (el) => {
                if (el) rowEls.current.set(id, el);
                else rowEls.current.delete(id);
              }
        }
        onClick={onRowClick && !leaving ? () => onRowClick(row, index) : undefined}
        // A leaving row is only a picture: hidden from assistive technology, no clicks (CSS), and its animation end removes it
        aria-hidden={leaving || undefined}
        onAnimationEnd={ghost ? (e) => e.target === e.currentTarget && removeGhost(ghost.id) : undefined}
        aria-selected={selectionMode ? isSelected : undefined}
        aria-rowindex={leaving ? undefined : (posById.get(id) ?? i) + 2}
        className={cx(
          "rg-grid__tr",
          "rg-grid__row",
          isStriped && (i % 2 === 0 ? "rg-grid__row--stripe-a" : "rg-grid__row--stripe-b"),
          // Rows are not animated while virtualizing. New rows play the enter class once, when they are created.
          animOn && !leaving && enterClasses,
          motion === "open" && (animationClass || cx("rg-grid__row--enter", `rg-row-in--${enterAnim}`)),
          leaving && exitClasses,
          isSelected && "rg-grid__row--selected",
          rowDrag?.id === id && "rg-grid__row--dragging",
          onRowClick && "rg-grid__row--clickable",
          classNames.row,
          extraClass
        )}
        style={{
          ...(animOn ? ({ "--rg-i": ghost ? Math.min(ghost.batch, 24) : enterIndexOf(id) } as CSSProperties) : motion ? ({ "--rg-i": Math.min(i, 24) } as CSSProperties) : null),
          ...(virtualize ? { height: rowHeight } : null),
          ...styles.row,
          ...extraStyle,
        }}
      >
        {reorderableRows && (
          // The handle: drag it to move the row (or focus it and press Alt+Shift+Up / Down)
          <td
            className={cx("rg-grid__td rg-grid__drag-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left")}
            style={{ width: DRAG_W, minWidth: DRAG_W, maxWidth: DRAG_W, ...(hasLeftPinned ? { left: 0 } : null) }}
            onClick={stop}
          >
            <span
              className={cx("rg-grid__drag-handle", !canDragRows && "rg-grid__drag-handle--off")}
              role="button"
              tabIndex={leaving || !canDragRows ? -1 : 0}
              aria-label="Drag to move this row. Alt+Shift+Up or Down moves it with the keyboard"
              data-rg-row-handle={leaving ? undefined : String(id)}
              onPointerDown={leaving ? undefined : (e) => startRowDrag(e, entry)}
              onKeyDown={(e) => {
                if (leaving || !e.altKey || !e.shiftKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                e.preventDefault();
                moveRowByKey(entry, e.key === "ArrowUp" ? -1 : 1);
              }}
            >
              <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true" fill="currentColor">
                <circle cx="2.5" cy="3" r="1.5" /><circle cx="7.5" cy="3" r="1.5" />
                <circle cx="2.5" cy="8" r="1.5" /><circle cx="7.5" cy="8" r="1.5" />
                <circle cx="2.5" cy="13" r="1.5" /><circle cx="7.5" cy="13" r="1.5" />
              </svg>
            </span>
          </td>
        )}
        {renderDetail && (
          // The chevron that opens the detail panel under the row
          <td
            className={cx("rg-grid__td rg-grid__expand-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left")}
            style={{ width: EXPAND_W, minWidth: EXPAND_W, maxWidth: EXPAND_W, ...(hasLeftPinned ? { left: dragW } : null) }}
            onClick={stop}
          >
            <button
              type="button"
              className={cx("rg-grid__expander", expandedSet.has(id) && "rg-grid__expander--open")}
              aria-expanded={expandedSet.has(id)}
              aria-label={expandedSet.has(id) ? "Hide details" : "Show details"}
              disabled={leaving}
              onClick={() => toggleExpanded(id)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </td>
        )}
        {selectionMode && (
          <td
            className={cx("rg-grid__td rg-grid__select-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left")}
            style={{ width: SELECT_W, minWidth: SELECT_W, maxWidth: SELECT_W, ...(hasLeftPinned ? { left: dragW + expandW } : null) }}
            onClick={stop}
          >
            {/* Remember whether Shift was down, because Checkbox.onChange does not pass the click event */}
            <span className="rg-grid__checkbox-cell" onClickCapture={(e) => (shiftHeld.current = e.shiftKey)}>
              <Checkbox
                variant={checkboxVariant}
                checked={isSelected}
                disabled={leaving || !canSelect(row)}
                aria-label={selectionMode === "single" ? "Select row" : `Select row ${index + 1}`}
                onChange={(on) => toggleRow(entry, on)}
                classNames={{ root: classNames.checkbox, control: classNames.checkboxControl, indicator: classNames.checkboxIndicator }}
                styles={{ root: styles.checkbox, control: styles.checkboxControl, indicator: styles.checkboxIndicator }}
              />
            </span>
          </td>
        )}
        {cols.map((c, idx) => {
          let params = paramsFor(c, entry);
          if (c.type === "sequence") {
            // The number is the row's position in the current list (after search, filters and sorting)
            const n = sequenceNumber(c, i);
            params = { ...params, value: n, formattedValue: c.valueFormatter ? String(c.valueFormatter({ value: n, row, rowIndex: entry.index, field: c.field, column: c }) ?? "") : String(n), editable: false };
          }
          const cellClass = typeof c.cellClassName === "function" ? c.cellClassName(params) : c.cellClassName;
          const cellStyle = typeof c.cellStyle === "function" ? c.cellStyle(params) : c.cellStyle;
          const isEditing = editing !== null && editing.id === id && editing.field === c.field;
          const canEdit = isTextEditable(c, params);
          const pin = pinProps(c, idx);
          // Is the cell inside the selected block?
          const rowPos = rangeRect ? posById.get(id) : undefined;
          const inRange = !!rangeRect && rowPos !== undefined && rowPos >= rangeRect.r0 && rowPos <= rangeRect.r1 && idx >= rangeRect.c0 && idx <= rangeRect.c1;
          // Conditional styles from `cellRules`
          const hit = c.cellRules?.length ? applyRules(c.cellRules, params) : null;
          // With keyboard navigation exactly one cell is in the tab order (the "active" one)
          const isTabStop = activeCell ? activeCell.id === id && activeCell.field === c.field : i === 0 && idx === 0;
          return (
            <td
              key={c.field}
              data-rg-field={c.field}
              // A leaving row is not registered, focusable or editable
              ref={
                leaving
                  ? undefined
                  : (el) => {
                      const k = cellKey(id, c.field);
                      if (el) cellEls.current.set(k, el);
                      else cellEls.current.delete(k);
                    }
              }
              // Every cell can be focused by a click (-1) so a single click selects it; only the tab stop(s) take part in Tab
              tabIndex={leaving ? undefined : keyboardNavigation ? (isTabStop ? 0 : -1) : canEdit ? 0 : -1}
              onFocus={!leaving ? (e) => e.target === e.currentTarget && setActiveCell({ id, field: c.field }) : undefined}
              onMouseDown={cellSelection && !leaving ? (e) => onCellMouseDown(e, entry, c) : undefined}
              aria-selected={inRange ? true : undefined}
              aria-colindex={idx + 1 + (selectionMode ? 1 : 0) + (reorderableRows ? 1 : 0) + (renderDetail ? 1 : 0)}
              aria-readonly={canEdit ? undefined : true}
              onDoubleClick={canEdit && !leaving ? () => startEdit(entry, c) : undefined}
              onKeyDown={leaving ? undefined : (e) => onCellKeyDown(e, entry, c, params)}
              className={cx(
                "rg-grid__td",
                canEdit && "rg-grid__td--editable",
                isEditing && "rg-grid__td--editing",
                activeCell && activeCell.id === id && activeCell.field === c.field && !isEditing && "rg-grid__td--active",
                inRange && "rg-grid__td--range",
                entering.has(c.field) && "rg-grid__col--enter",
                overflowOf(c) && !isEditing && `rg-grid__cell--${overflowOf(c)}`,
                isCollapsed(c) && "rg-grid__col--collapsed",
                drag?.fields.includes(c.field) && "rg-grid__col--dragging",
                pin.className,
                classNames.cell,
                c.className,
                cellClass,
                hit?.className
              )}
              style={{
                textAlign: c.align,
                ...narrowPad(c),
                ...styles.cell,
                ...c.style,
                ...cellStyle,
                ...hit?.style,
                ...pin.style,
                // A collapsed column shows nothing: no padding, content clipped at width 0
                ...(isCollapsed(c) ? { padding: 0, overflow: "hidden", borderLeftWidth: 0, borderRightWidth: 0 } : null),
                ...animStyle(c),
              }}
            >
              {isEditing && editing && !leaving ? (
                renderEditor(entry, c, editing)
              ) : justifyOf(c) ? (
                // `align` also moves checkboxes and your own components: the content sits in a flex box
                <div className="rg-grid__cell-inner" style={{ justifyContent: justifyOf(c) }}>
                  {c.cellRenderer ? (
                    createElement(c.cellRenderer, params)
                  ) : c.cellChart ? (
                    renderCellChart(c, params)
                  ) : c.type === "boolean" && !c.cellEditor ? (
                    renderCheckbox(c, params)
                  ) : (
                    <span className="rg-grid__cell-text">{params.formattedValue}</span>
                  )}
                </div>
              ) : c.cellRenderer ? (
                createElement(c.cellRenderer, params)
              ) : c.cellChart ? (
                renderCellChart(c, params)
              ) : c.type === "boolean" && !c.cellEditor ? (
                renderCheckbox(c, params)
              ) : (
                params.formattedValue
              )}
            </td>
          );
        })}
      </tr>
    );
  };

  /** The small chart of a `cellChart` column: numbers from the cell, from several fields of the row, or from your function. */
  const renderCellChart = (c: ColumnDef<T>, params: { value: unknown; row: T; rowIndex: number; formattedValue: string }) => {
    const o = c.cellChart!;
    const vals = o.value
      ? cellNumbers(o.value({ value: params.value, row: params.row, rowIndex: params.rowIndex }))
      : o.fields
        ? o.fields.map((f) => toNumber(getByPath(params.row, f))).filter((n): n is number => n !== null)
        : cellNumbers(params.value);
    return <Sparkline values={vals} type={o.type} color={o.color} negativeColor={o.negativeColor} min={o.min} max={o.max} showLast={o.showLast} showValue={o.showValue} height={o.height} decimals={o.decimals} />;
  };

  /** Every column of a group (and of the groups inside it), including hidden and collapsed ones. */
  const groupLeaves = (id: string) => ordered.filter((c) => flat.chain(groupOf(c.field)).includes(id));
  /** Does clicking this master header do anything? True when some column in it has `hideWhenCollapsed` (or the group says `collapsible`). */
  const isCollapsible = (id: string) => !!flat.defs.get(id)?.collapsible || groupLeaves(id).some((c) => c.hideWhenCollapsed);

  /** Runs the width animation of `colAnim` (0.3 s). With "reduce motion" on, the change is immediate. */
  const runColAnim = (out: Set<string>, inn: Set<string>, onDone?: () => void) => {
    cancelAnimationFrame(colAnimRaf.current);
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || (out.size === 0 && inn.size === 0)) {
      setColAnim(null);
      onDone?.();
      return;
    }
    const start = performance.now();
    const DURATION = 300;
    setColAnim({ out, inn, t: 0 });
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      if (t >= 1) {
        // done: leaving columns drop out of the table for good
        setColAnim(null);
        onDone?.();
        return;
      }
      setColAnim({ out, inn, t });
      colAnimRaf.current = requestAnimationFrame(step);
    };
    colAnimRaf.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(colAnimRaf.current), []);

  /** Collapse or expand a master header (`force` true = collapse). Columns with `hideWhenCollapsed` slide out / fade in. */
  const toggleGroup = (id: string, force?: boolean) => {
    const was = collapsedSet.has(id);
    const now = force ?? !was;
    if (now === was) return;
    // Which columns really appear or disappear (one that another collapsed group still hides does not change)
    const next = now ? [...collapsedValue, id] : collapsedValue.filter((g) => g !== id);
    const hiddenBy = (c: ColumnDef<T>, set: string[]) => !!c.hideWhenCollapsed && flat.chain(groupOf(c.field)).some((g) => set.includes(g));
    const changing = groupLeaves(id).filter((c) => !hidden.has(c.field) && hiddenBy(c, collapsedValue) !== hiddenBy(c, next));
    // The columns slide shut or open (their neighbours follow because the table's width changes) while they fade
    runColAnim(new Set(now ? changing.map((c) => c.field) : []), new Set(now ? [] : changing.map((c) => c.field)));
    setCollapsedValue(next);
    onGroupCollapse?.({ groupId: id, collapsed: now, collapsedGroups: next });
    announce(`${flat.defs.get(id)?.headerName ?? id} ${now ? "collapsed" : "expanded"}`);
  };

  /** The master header above a run of columns that belong to one group. Drag it to move the whole group; click its name to collapse it. */
  const renderGroupCell = (u: Extract<HeadCell, { kind: "group" }>) => {
    const fields = u.leaves.map((l) => l.c.field);
    const first = u.leaves[0].c;
    const last = u.leaves[u.leaves.length - 1].c;
    const key = `\u0001g:${u.id}:${first.field}`;
    // Sticky only when the whole run is pinned to one side
    const side = u.leaves.every((l) => l.c.pinned === "left") ? "left" : u.leaves.every((l) => l.c.pinned === "right") ? "right" : null;
    const canMove = reorderableColumns && u.def.reorderable !== false;
    const dragging = drag?.type === "group" && fields.every((f) => drag.fields.includes(f));
    const collapsible = isCollapsible(u.id);
    const isOpen = !collapsedSet.has(u.id);
    const params: ColumnGroupHeaderParams = { groupId: u.id, headerName: u.def.headerName, fields: groupLeaves(u.id).map((c) => c.field), collapsed: !isOpen };
    return (
      <th
        key={key}
        ref={(el) => {
          if (el) thEls.current.set(key, el);
          else thEls.current.delete(key);
        }}
        data-rg-field={key}
        data-rg-group={u.id}
        scope="colgroup"
        colSpan={u.leaves.length}
        aria-expanded={collapsible ? isOpen : undefined}
        onPointerDown={canMove ? (e) => startColumnDrag(e, { type: "group", id: u.id, leaves: u.leaves.map((l) => l.c), el: e.currentTarget }) : undefined}
        onClick={
          collapsible
            ? () => {
                // The click that ends a drag is not a collapse click
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                toggleGroup(u.id);
              }
            : undefined
        }
        className={cx(
          "rg-grid__th rg-grid__th--group",
          canMove && "rg-grid__th--reorderable",
          collapsible && "rg-grid__th--collapsible",
          dragging && "rg-grid__th--dragging",
          side && `rg-grid__pinned rg-grid__pinned--${side}`,
          classNames.headerCell,
          classNames.groupHeader,
          u.def.className
        )}
        style={{
          ...(side === "left" ? { left: pinOffsets[first.field] ?? 0 } : side === "right" ? { right: pinOffsets[last.field] ?? 0 } : null),
          textAlign: u.def.align,
          ...styles.headerCell,
          ...styles.groupHeader,
          ...u.def.style,
        }}
      >
        <span className="rg-grid__group-head" style={u.def.align ? { justifyContent: u.def.align === "left" ? "flex-start" : u.def.align === "right" ? "flex-end" : "center" } : undefined}>
          {u.def.headerRenderer ? u.def.headerRenderer(params) : <span className="rg-grid__th-label">{u.def.headerName}</span>}
          {/* The chevron, to the right of the name. It turns when the group opens or closes */}
          {collapsible && (
            <svg className={cx("rg-grid__group-chevron", isOpen && "rg-grid__group-chevron--open")} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
      </th>
    );
  };
  const renderHeaderCell = (c: ColumnDef<T>, idx: number, rowSpan?: number) => {
        const sortPos = sort.findIndex((s) => s.field === c.field);
        const sorted = sortPos >= 0 ? sort[sortPos].direction : null;
        const canSort = isSortable(c);
        const kind = filterKind(c);
        const pin = pinProps(c, idx);
        const collapsed = isCollapsed(c);
        return (
          <th
            key={c.field}
            ref={(el) => {
              if (el) thEls.current.set(c.field, el);
              else thEls.current.delete(c.field);
            }}
            scope="col"
            rowSpan={rowSpan}
            data-rg-field={c.field}
            aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : canSort ? "none" : undefined}
            tabIndex={canSort || canReorder(c) ? 0 : undefined}
            onPointerDown={reorderableColumns ? (e) => startColumnDrag(e, { type: "column", col: c }) : undefined}
            onClick={(e) => {
              // The click that ends a drag is not a sort click
              if (suppressClick.current) {
                suppressClick.current = false;
                return;
              }
              toggleSort(c, e.shiftKey);
            }}
            onKeyDown={(e) => {
              if (e.altKey && e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight") && e.target === e.currentTarget && canReorder(c)) {
                e.preventDefault();
                moveColumnByKey(c, e.key === "ArrowLeft" ? -1 : 1);
                return;
              }
              if (canSort && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                toggleSort(c, e.shiftKey);
              }
            }}
            className={cx("rg-grid__th", canSort && "rg-grid__th--sortable", overflowOf(c) && `rg-grid__cell--${overflowOf(c)}`, collapsed && "rg-grid__col--collapsed", entering.has(c.field) && "rg-grid__col--enter", canReorder(c) && "rg-grid__th--reorderable", drag?.fields.includes(c.field) && "rg-grid__th--dragging", pin.className, classNames.headerCell, c.className, c.headerClassName)}
            style={{
              width: sized ? widthOf(c) : c.width,
              minWidth: collapsed ? 0 : c.minWidth,
              maxWidth: collapsed ? 0 : sized ? undefined : c.maxWidth,
              textAlign: c.align,
              ...narrowPad(c),
              // Collapsed: no padding, and the th must not clip the double bar that sits on its edge
              ...(collapsed ? { padding: 0, overflow: "visible" } : null),
              ...styles.headerCell,
              ...c.style,
              ...c.headerStyle,
              ...pin.style,
              ...animStyle(c),
            }}
          >
            <span
              className={cx("rg-grid__th-content", justifyOf(c) && "rg-grid__th-content--aligned")}
              style={collapsed ? { display: "none" } : justifyOf(c) ? { justifyContent: justifyOf(c) } : undefined}
            >
              {c.headerRenderer
                ? createElement(c.headerRenderer, { column: c, sortDirection: sorted })
                : c.headerCheckbox && c.type === "boolean"
                  ? renderHeaderCheckbox(c)
                  : <span className="rg-grid__th-label">{headerLabel(c)}</span>}
              {c.filterable && (
                <ColumnFilter
                  column={c}
                  label={nameOf(c)}
                  kind={kind}
                  value={filters[c.field]}
                  onChange={(value) => {
                    const next = { ...filters };
                    if (value === undefined) delete next[c.field];
                    else next[c.field] = value;
                    setFilters(next);
                  }}
                  options={optionsByField.get(c.field) ?? []}
                  customValues={customValuesByField.get(c.field)}
                  debounce={c.filterDebounce ?? filterDebounce}
                  theme={theme}
                  indicatorClassName={cx(classNames.filterIndicator, c.filterIndicatorClassName)}
                  indicatorStyle={{ ...styles.filterIndicator, ...c.filterIndicatorStyle }}
                  popupClassName={cx(classNames.filterPopup, c.filterPopupClassName)}
                  popupStyle={{ ...styles.filterPopup, ...c.filterPopupStyle }}
                  inputClassName={classNames.filterInput}
                  inputStyle={styles.filterInput}
                />
              )}
              {canSort && renderSortIndicator(c, sorted, sorted && sort.length > 1 ? sortPos + 1 : undefined)}
            </span>
            {c.resizable && (
              <span
                className={cx("rg-grid__resizer", collapsed && "rg-grid__resizer--collapsed")}
                role="separator"
                aria-orientation="vertical"
                aria-label={collapsed ? `${nameOf(c)} is hidden. Drag to show it` : `Resize ${nameOf(c)}`}
                title={collapsed ? "Hidden column: drag to show it, or double-click to restore" : undefined}
                onPointerDown={(e) => startResize(e, c)}
                onClick={stop}
                onDoubleClick={(e) => {
                  stop(e);
                  // A closed column opens again; any other column fits its content
                  if (collapsed) restoreWidth(c);
                  else autoSizeColumn(c);
                }}
              />
            )}
          </th>
        );
  };

  // The column the validation popup belongs to (for its own class / style / content)
  const bubbleCol = bubble ? cols.find((x) => x.field === bubble.field) : undefined;

  // Why the table is empty: nothing was given, or the search / filters hide everything
  const emptyReason: EmptyReason = effectiveSearch.trim() !== "" || activeFilters.length > 0 ? "no-results" : "no-data";

  const skeletonCount = loadingRows ?? (pagination ? Math.min(pageSize, 20) : 5);

  // Page-scroll sticky mode: only when the grid has no scroll box of its own (maxHeight / virtualize)
  const pageSticky = (stickyToolbar || stickyHeader) && maxHeight === undefined && !virtualize;
  const offsetCss = typeof stickyOffset === "number" ? `${stickyOffset}px` : stickyOffset;
  const stickyVars = pageSticky
    ? ({
        "--rg-sticky-offset": offsetCss,
        // The header sits just under the toolbar when the toolbar is sticky too
        "--rg-sticky-toolbar-h": stickyToolbar ? `${toolbarH}px` : "0px",
      } as CSSProperties)
    : null;

  return (
    <div
      ref={rootRef}
      onKeyDown={onRootKeyDown}
      onCopy={clipboard ? (e) => onRootCopy(e, false) : undefined}
      onCut={clipboard ? (e) => onRootCopy(e, true) : undefined}
      onPaste={clipboard ? onRootPaste : undefined}
      onContextMenu={contextMenu ? onRootContextMenu : undefined}
      onMouseOver={onRootMouseOver}
      onMouseLeave={hideTip}
      onMouseDown={hideTip}
      className={cx(
        "rg-grid",
        virtualize && "rg-grid--virtual",
        !keyboardNavigation && "rg-grid--no-ring",
        selecting && "rg-grid--selecting",
        pageSticky && "rg-grid--sticky-page",
        pageSticky && stickyToolbar && "rg-grid--sticky-toolbar",
        pageSticky && stickyHeader && "rg-grid--sticky-header",
        classNames.root,
        className
      )}
      style={{ ...stripeVars, ...animationVars, ...stickyVars, ...styles.root, ...style }}
      data-rg-theme={theme || undefined}
      aria-busy={isLoading || undefined}
    >
      {showToolbar && (
        <div ref={toolbarRef} {...slot("toolbar", "rg-grid__toolbar")}>
          <div className="rg-grid__toolbar-left">
            {searchable && (
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search all columns"
                {...slot("search", "rg-grid__search")}
              />
            )}
            {selectionMode && selected.length > 0 && (
              <span className="rg-grid__selected-count" role="status">
                {selected.length} selected
              </span>
            )}
          </div>
          <div className="rg-grid__toolbar-actions">
            {toolbar}
            {columnMenu && (
              <ColumnMenu
                columns={ordered}
                hidden={hidden}
                onToggle={toggleColumn}
                theme={theme}
                className={classNames.toolButton}
                style={styles.toolButton}
              />
            )}
            {chartsOn && chartOpts.toolbarButton && (
              <button type="button" onClick={() => openChart()} {...slot("toolButton", "rg-grid__tool-btn")}>
                Chart
              </button>
            )}
            {exportable &&
              (exportFormats.length > 1 || (exportFormats[0] === "pdf" && pdfLabels.length > 1) ? (
                // Several formats: a menu with "which rows" and one button per format
                <ExportMenu
                  formats={exportFormats}
                  scopes={scopeChoices}
                  scope={activeScope}
                  onScopeChange={setMenuScope}
                  pdfLabels={pdfLabels}
                  onExportAllPdfs={exportAllFromToolbar}
                  onExport={(format, scope, preset) => exportFromToolbar(format, { scope, ...(preset === undefined ? null : { pdfPreset: preset }) })}
                  theme={theme}
                  className={cx(classNames.toolButton, classNames.exportMenu)}
                  style={{ ...styles.toolButton, ...styles.exportMenu }}
                />
              ) : (
                // One format: a plain button ("Export CSV"), using the scope from `exportable` (default: all matching rows)
                <button type="button" onClick={() => exportFromToolbar(exportFormats[0])} {...slot("toolButton", "rg-grid__tool-btn")}>
                  {exportButtonLabel(exportFormats[0])}
                </button>
              ))}
          </div>
        </div>
      )}

      {showTopPager && renderPager("top")}

      <div
        ref={scrollRef}
        {...slot("scroll", cx("rg-grid__scroll", `rg-grid__scroll--${scrollbar}`))}
        onScroll={virtualize ? (e) => setScrollInfo({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight }) : undefined}
        style={{ ...styles.scroll, ...(maxHeight !== undefined ? { maxHeight } : virtualize ? { maxHeight: 400 } : null) }}
      >
        <table
          {...slot("table", "rg-grid__table")}
          role="grid"
          // Sizes for screen readers (the header is row 1). With virtualizing only some rows are in the page, so the totals matter.
          aria-rowcount={pageRows.length + 1}
          aria-colcount={cols.length + (selectionMode ? 1 : 0) + (reorderableRows ? 1 : 0) + (renderDetail ? 1 : 0)}
          aria-multiselectable={selectionMode === "multiple" || cellSelection ? true : undefined}
          style={
            sized
              ? {
                  ...styles.table,
                  tableLayout: "fixed",
                  width: cols.reduce((sum, c) => sum + widthOf(c), leadW),
                  minWidth: "100%",
                }
              : hasCustomWidth
                ? {
                    ...styles.table,
                    tableLayout: "fixed",
                    // Every width is a number: the table is exactly as wide as their sum (no stretching)
                    ...(allNumericWidths ? { width: cols.reduce((sum, c) => sum + (c.width as number), leadW) } : null),
                  }
                : styles.table
          }
        >
          {/* With two header rows the browser needs the widths from <col>, because the first row has spanning cells */}
          {hasGroups && (
            <colgroup>
              {reorderableRows && <col style={{ width: DRAG_W }} />}
              {renderDetail && <col style={{ width: EXPAND_W }} />}
              {selectionMode && <col style={{ width: SELECT_W }} />}
              {cols.map((c) => (
                <col key={c.field} style={{ width: sized ? widthOf(c) : c.width }} />
              ))}
            </colgroup>
          )}
          <thead ref={theadRef} {...slot("thead", "rg-grid__thead")}>
            <tr {...slot("headerRow", "rg-grid__tr")}>
              {reorderableRows && (
                <th scope="col" rowSpan={hasGroups ? headRowCount : undefined} className={cx("rg-grid__th rg-grid__drag-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left", classNames.headerCell)}
                  style={{ width: DRAG_W, minWidth: DRAG_W, maxWidth: DRAG_W, ...(hasLeftPinned ? { left: 0 } : null), ...styles.headerCell }} />
              )}
              {renderDetail && (
                <th scope="col" rowSpan={hasGroups ? headRowCount : undefined} className={cx("rg-grid__th rg-grid__expand-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left", classNames.headerCell)}
                  style={{ width: EXPAND_W, minWidth: EXPAND_W, maxWidth: EXPAND_W, ...(hasLeftPinned ? { left: dragW } : null), ...styles.headerCell }} />
              )}
              {selectionMode && (
                <th
                  scope="col"
                  rowSpan={hasGroups ? headRowCount : undefined}
                  className={cx("rg-grid__th rg-grid__select-cell", hasLeftPinned && "rg-grid__pinned rg-grid__pinned--left", classNames.headerCell)}
                  style={{ width: SELECT_W, minWidth: SELECT_W, maxWidth: SELECT_W, ...(hasLeftPinned ? { left: dragW + expandW } : null), ...styles.headerCell }}
                >
                  {selectionMode === "multiple" && (
                    <span className="rg-grid__checkbox-cell">
                      <Checkbox
                        variant={checkboxVariant}
                        checked={allSelected}
                        indeterminate={selectedInView > 0 && !allSelected}
                        disabled={selectable.length === 0}
                        aria-label="Select all rows"
                        onChange={toggleAllRows}
                        classNames={{ root: classNames.checkbox, control: classNames.checkboxControl, indicator: classNames.checkboxIndicator }}
                        styles={{ root: styles.checkbox, control: styles.checkboxControl, indicator: styles.checkboxIndicator }}
                      />
                    </span>
                  )}
                </th>
              )}
              {/* Row 0 (with the lead cells), then one row per further level. Without groups this is the only row and holds the column headers. */}
              {head.rows[0].map((u) => (u.kind === "col" ? renderHeaderCell(u.c, u.idx, hasGroups ? u.rowSpan : undefined) : renderGroupCell(u)))}
            </tr>
            {head.rows.slice(1).map((row, r) => (
              <tr key={r} {...slot("headerRow", "rg-grid__tr")}>
                {row.map((u) => (u.kind === "col" ? renderHeaderCell(u.c, u.idx, u.rowSpan > 1 ? u.rowSpan : undefined) : renderGroupCell(u)))}
              </tr>
            ))}
          </thead>

          <tbody ref={tbodyRef} {...slot("tbody", "rg-grid__tbody")}>
            {isLoading ? (
              Array.from({ length: skeletonCount }, (_, i) => renderSkeletonRow(i))
            ) : hasFailed ? (
              <tr>
                <td colSpan={colSpan} {...slot("empty", "rg-grid__empty rg-grid__error")} role="alert">
                  {errorMessage}{" "}
                  <button type="button" className="rg-grid__tool-btn" onClick={() => (loadRows ? void reloadRows() : runQuery(queryRef.current))}>
                    Retry
                  </button>
                </td>
              </tr>
            ) : (groupSeq ? pageRows.length === 0 : visible.length === 0) && ghosts.length === 0 ? (  // closed groups still show their headers
              <tr>
                <td colSpan={colSpan} {...slot("empty", cx("rg-grid__empty", emptyComponent && "rg-grid__empty--custom"))}>
                  {emptyComponent
                    ? createElement(emptyComponent, {
                        reason: emptyReason,
                        search: effectiveSearch.trim(),
                        filters: Object.fromEntries(activeFilters) as Record<string, FilterValue>,
                        columns: cols,
                        clearAll: () => {
                          setSearch("");
                          setFilters({});
                        },
                      })
                    : emptyMessage}
                </td>
              </tr>
            ) : (
              <>
                {/* Virtualization: an empty spacer row stands in for every row above and below the window */}
                {virtualOn && first > 0 && (
                  <tr aria-hidden="true" className="rg-grid__spacer">
                    <td colSpan={colSpan} style={{ height: first * rowHeight }} />
                  </tr>
                )}
                {groupSeq
                  ? // Grouped: a header row per group, then its rows (none while the group is closed)
                    groupSeq.map((g) => (
                      <Fragment key={`g:${g.key}`}>
                        {renderGroupRow(g)}
                        {groupMotion?.mode === "close" && groupMotion.keys.has(g.key)
                          ? // Closing: the rows are not in `visible` any more, but stay for their exit animation
                            g.entries.map((entry, k) => renderRow(entry, k, undefined, "close"))
                          : isGroupOpen(g.key) &&
                            bodyItems.map((item) =>
                              item.kind === "row" && groupKeyOf(item.entry.row) === g.key
                                ? renderRow(item.entry, first + item.i, undefined, groupMotion?.mode === "open" && groupMotion.keys.has(g.key) ? "open" : undefined)
                                : null
                            )}
                      </Fragment>
                    ))
                  : bodyItems.map((item) => (item.kind === "row" ? renderRow(item.entry, first + item.i) : renderRow(item.ghost.entry, 0, item.ghost)))}
                {virtualOn && last < visible.length && (
                  <tr aria-hidden="true" className="rg-grid__spacer">
                    <td colSpan={colSpan} style={{ height: (visible.length - last) * rowHeight }} />
                  </tr>
                )}
              </>
            )}
          </tbody>
          {/* The summary row (footerRow). The first column without a summary carries the label. */}
          {footerCells && (
            <tfoot {...slot("summaryRow", "rg-grid__tfoot")}>
              <tr className="rg-grid__tr">
                {leadCount > 0 && <td colSpan={leadCount} className="rg-grid__td rg-grid__tf rg-grid__tf--lead" style={hasLeftPinned ? { position: "sticky", left: 0, width: leadW } : undefined} />}
                {cols.map((c, idx) => {
                  const pin = pinProps(c, idx);
                  const isLabel = footerOpts.label !== undefined && !c.footer && cols.findIndex((x) => !x.footer) === idx;
                  return (
                    <td
                      key={c.field}
                      className={cx("rg-grid__td", "rg-grid__tf", pin.className, classNames.summaryCell)}
                      style={{ textAlign: c.align, ...(isCollapsed(c) ? { padding: 0, overflow: "hidden", borderLeftWidth: 0, borderRightWidth: 0 } : null), ...styles.summaryCell, ...pin.style, ...animStyle(c) }}
                    >
                      {isLabel ? footerOpts.label : footerCells.get(c.field)}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
        {/* The fill handle: a small square ON the bottom right corner of the selection */}
        {fill && fillAnchor && handlePos && (
          <span
            className="rg-grid__fill-handle"
            data-rg-fill-handle
            style={{ left: handlePos.left - FILL_HANDLE / 2, top: handlePos.top - FILL_HANDLE / 2 }}
            onMouseDown={startFill}
            aria-hidden="true"
          />
        )}
      </div>

      {showBottomPager && renderPager("bottom")}

      {/* The validation message, drawn above the cell it belongs to */}
      {bubble && (
        <ValidationBubble
          anchor={cellEls.current.get(cellKey(bubble.id, bubble.field)) ?? null}
          message={bubble.message}
          theme={theme}
          className={cx(classNames.validationPopup, bubbleCol?.validationClassName)}
          style={{ ...styles.validationPopup, ...bubbleCol?.validationStyle }}
          content={
            renderValidation && bubbleCol
              ? renderValidation({ message: bubble.message, field: bubble.field, rowId: bubble.id, column: bubbleCol })
              : undefined
          }
        />
      )}

      {/* Tooltips of cells and headers */}
      {tip && <Tooltip rect={tip.rect} content={tip.content} animation={tooltipAnimation} placement={tooltipPlacement} open={tipOpen} theme={theme} />}

      {/* The right-click menu */}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} theme={theme} onClose={closeMenu} />}

      {/* The chart windows: a floating one is drawn in the page body, a docked one sits here under the grid */}
      {chartsOn &&
        charts.charts.map((spec, i) => (
          <ChartWindow
            key={spec.id}
            spec={spec}
            data={chartDatas[i] ?? { ids: [], labels: [], series: [], empty: true }}
            types={chartOpts.types?.length ? chartOpts.types : ALL_CHART_TYPES}
            download={chartOpts.download ?? ["copy", "png", "svg", "print", ...(chartPdf?.libraries ? (["pdf"] as const) : [])]}
            pdf={chartPdf}
            columns={chartColumns}
            theme={theme}
            filename={chartOpts.filename ?? "chart"}
            zIndex={1000 + charts.order.indexOf(spec.id)}
            dropActive={drag !== null}
            dropHint={chartDrop?.id === spec.id ? chartDrop.zone : null}
            update={(patch, undoable) => charts.update(spec.id, patch, undoable)}
            undo={() => charts.undo(spec.id)}
            redo={() => charts.redo(spec.id)}
            canUndo={charts.canUndo(spec.id)}
            canRedo={charts.canRedo(spec.id)}
            onClose={() => charts.close(spec.id)}
            onRaise={() => charts.raise(spec.id)}
            onMessage={announce}
          />
        ))}

      {/* Screen readers: says what just happened (a row moved, cells pasted...). Invisible on screen. */}
      <div className="rg-grid__live" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
