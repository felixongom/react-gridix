import type { CellChartType, ChartSpec, ChartType, LegendPosition } from "./charts/model";
import type { ContextMenuItem } from "./ContextMenu";
import type { ComponentClass, ComponentType, CSSProperties, MutableRefObject, ReactNode } from "react";
import type { CheckboxSlot, CheckboxVariant } from "../Checkbox/Checkbox";
import type { FieldPath } from "./paths";

/* -------------------------------------------------------------------------- */
/* Small shared types                                                         */
/* -------------------------------------------------------------------------- */

export type SortDirection = "asc" | "desc";

/** One sorted column. The grid keeps a list of these (more than one only with `multiSort`). */
export interface SortModel {
  field: string;
  direction: SortDirection;
}

export type MoveDirection = "down" | "up" | "left" | "right" | "none";

export type PaginationPosition = "bottom" | "top" | "both";

/**
 * Built-in themes. A theme only applies when you pass its name to `<DataGrid theme="..." />`.
 * Any other string works too if you define `[data-rg-theme="name"]` CSS variables yourself.
 */
export type GridTheme =
  | "ocean"
  | "midnight"
  | "sunset"
  | "forest"
  | "lavender"
  | "coffee"
  | "graphite"
  | "aurora";

/* -------------------------------------------------------------------------- */
/* Filters                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Which kind of filter a column gets in its popup.
 * - `"text"`   : "contains" match on the displayed text (default for text columns)
 * - `"exact"`  : the displayed text must equal what was typed (ignoring case)
 * - `"number"` : a min / max range (default for `type: "number"` columns)
 * - `"date"`   : a from / to range (default for `type: "date"` columns)
 * - `"select"` : pick one or more values from a list (default for `type: "boolean"` columns)
 */
export type FilterType = "text" | "exact" | "number" | "date" | "select";

/** Value of a `"number"` filter. Either bound may be missing. */
export interface NumberRangeFilter {
  min?: number;
  max?: number;
}

/** Value of a `"date"` filter: ISO days (`"2026-11-05"`), both ends included. */
export interface DateRangeFilter {
  from?: string;
  to?: string;
}

/**
 * How a text filter compares the typed text with the cell's displayed text (ignoring case):
 * - `"contains"` / `"notContains"`         : the text appears anywhere in the cell (or does not)
 * - `"equals"` / `"notEquals"`             : the whole cell is the text (or is not)
 * - `"startsWith"` / `"notStartsWith"`     : the cell begins with the text (or does not)
 * - `"endsWith"` / `"notEndsWith"`         : the cell ends with the text (or does not)
 */
export type TextFilterOperator =
  | "contains"
  | "notContains"
  | "equals"
  | "notEquals"
  | "startsWith"
  | "notStartsWith"
  | "endsWith"
  | "notEndsWith";

/**
 * Value of a text filter whose column has `filterOperators` switched on: the chosen comparison plus the
 * typed text. (Without `filterOperators` a text filter is just the string.)
 */
export interface TextFilter {
  operator: TextFilterOperator;
  value: string;
}

/** What a column's filter currently holds. The shape depends on the column's `FilterType`. */
export type FilterValue = string | TextFilter | NumberRangeFilter | DateRangeFilter | string[];

/** An entry in a `"select"` filter's list. A plain string is shorthand for `{ value }`. */
export interface FilterOption {
  value: string;
  /** Text shown in the list. Defaults to `value`. */
  label?: string;
}

/* -------------------------------------------------------------------------- */
/* Params and props for custom column components                              */
/* -------------------------------------------------------------------------- */

export interface CellEditableParams<T = Record<string, any>> {
  /** The raw value stored in the row (read from nested objects for `"a.b"` fields). */
  value: unknown;
  /** The value as text, after `valueFormatter`. */
  formattedValue: string;
  row: T;
  rowIndex: number;
  field: string;
  column: ColumnDef<T>;
}

/** What a column's `valueFormatter` receives: the same as `cellRenderer`, without `formattedValue` (it makes that) and `updateValue`. */
export type ValueFormatterParams<T = Record<string, any>> = Omit<CellEditableParams<T>, "formattedValue" | "value"> & {
  /** The raw value of the cell (typed `any` so `money.format(value)` works without a cast). */
  value: any;
};

/** What a column's `validate` may return: see {@link ColumnDef.validate}. */
export type ValidationResult = boolean | string | null | undefined | void;

/** Passed to `onValidationError` when an edit is rejected. */
export interface ValidationErrorEvent<T = Record<string, any>> {
  rowId: string | number;
  rowIndex: number;
  field: string;
  /** The value that was rejected. */
  value: unknown;
  /** The text shown in the popup. */
  message: string;
  row: T;
}

export interface CellParams<T = Record<string, any>> extends CellEditableParams<T> {
  /** Whether this cell may be changed (the column's `editable` setting, or the grid's). */
  editable: boolean;
  /**
   * Saves a new value for this cell straight away, without opening the editor. It runs `validate`
   * and fires `onCellEdit` / `onRowsChange` like any edit. Returns false if the value was rejected
   * or the cell is not editable.
   */
  updateValue: (value: unknown) => boolean;
}

/** Props received by a column's `cellEditor` component. */
export interface CellEditorProps<T = Record<string, any>> {
  /** The current draft value (starts as the cell's raw value). */
  value: unknown;
  row: T;
  rowIndex: number;
  field: string;
  column: ColumnDef<T>;
  /** Update the draft value without saving it. */
  onChange: (value: unknown) => void;
  /**
   * Save and close the editor. Pass the value to save, or call with no value to save the
   * current draft. `move` also starts editing the neighbouring cell ("down" and so on).
   */
  onCommit: (value?: unknown, move?: MoveDirection) => void;
  /** Close the editor without saving. */
  onCancel: () => void;
}

/** Props received by a column's `headerRenderer` component. */
export interface HeaderRendererProps<T = Record<string, any>> {
  column: ColumnDef<T>;
  /** Direction this column is sorted in, or null when it is not sorted. */
  sortDirection: SortDirection | null;
}

/**
 * Props received by a column's `filterRenderer` component (shown inside the filter popup).
 * A column with a `filterRenderer` always filters with a text "contains" match.
 */
export interface FilterRendererProps<T = Record<string, any>> {
  column: ColumnDef<T>;
  value: string;
  onChange: (value: string) => void;
}

/** Props of the component of a {@link CustomFilter}. */
export interface CustomFilterProps<T = Record<string, any>, V = any> {
  /** The column this filter is on (the same component can be used on several columns: read `column.field` / `column.headerName`). */
  column: ColumnDef<T>;
  /** What the filter holds now (`undefined` when it is not set). It can be anything: a string, a number, a list, an object. */
  value: V | undefined;
  /** Set the filter. Pass `undefined` (or something `isActive` rejects) to clear it. The grid filters at once. */
  onChange: (value: V | undefined) => void;
  /** Closes the popup (for an "Apply" button). */
  close: () => void;
  /** The raw value of this column in every row of the grid (before filtering), so you can build lists, minimums and maximums. */
  values: unknown[];
}

/** What a custom filter passes to `matches` for one row. */
export interface CustomFilterMatchParams<T = Record<string, any>, V = any> {
  /** What the filter holds (never an inactive value). */
  filterValue: V;
  /** The raw value of the cell. */
  value: unknown;
  /** The cell's displayed text (after `valueFormatter`). */
  formattedValue: string;
  row: T;
  column: ColumnDef<T>;
}

/**
 * A reusable filter. Make it once, share it between columns:
 * ```tsx
 * const bandFilter: CustomFilter<Row, string[]> = {
 *   component: ({ value = [], onChange }) => <BandPicker value={value} onChange={onChange} />,
 *   matches: ({ filterValue, value }) => filterValue.includes(band(value as number)),
 *   isActive: (v) => v.length > 0,
 * };
 * columns={[{ field: "maths", customFilter: bandFilter, filterable: true }, { field: "english", customFilter: bandFilter, filterable: true }]}
 * ```
 */
export interface CustomFilter<T = Record<string, any>, V = any> {
  /** Drawn inside the filter popup. */
  component: ComponentType<CustomFilterProps<T, V>>;
  /** True when the row passes the filter. Only called while the filter is active. */
  matches: (params: CustomFilterMatchParams<T, V>) => boolean;
  /** True when the value actually filters something. Default: not `undefined`, `null`, `""` or an empty array. */
  isActive?: (value: V) => boolean;
}

/** Props received by a column's `filterIndicator` component. */
export interface FilterIndicatorProps<T = Record<string, any>> {
  column: ColumnDef<T>;
  /** True while a filter is set for this column. */
  active: boolean;
  /** True while the filter popup is open. */
  open: boolean;
}

/** Props received by a `sortIndicator` component: the little arrow next to a sortable header's name. */
export interface SortIndicatorProps<T = Record<string, any>> {
  column: ColumnDef<T>;
  /** Direction this column is sorted in, or null when it is not sorted. */
  direction: SortDirection | null;
  /** Position of this column in a multi-column sort (1, 2, ...), or undefined when only one column is sorted. */
  priority?: number;
}

/** Why the grid has no rows to show. */
export type EmptyReason = "no-data" | "no-results";

/** Props received by the `emptyComponent`, drawn in place of the "No rows to show" message. */
export interface EmptyStateProps<T = Record<string, any>> {
  /**
   * `"no-data"`: the grid was given no rows at all.
   * `"no-results"`: there are rows, but the search or the filters hide all of them.
   */
  reason: EmptyReason;
  /** The global search text (empty when none). */
  search: string;
  /** The filters that are active right now, by field. */
  filters: Record<string, FilterValue>;
  /** The columns that are visible. */
  columns: ColumnDef<T>[];
  /** Clears the search box and every filter, which brings the rows back. */
  clearAll: () => void;
}

/** Props received by the `skeletonRow` component, which draws one placeholder row while loading. */
export interface SkeletonRowProps<T = Record<string, any>> {
  /** Position of this placeholder row (0, 1, 2 ...). */
  rowIndex: number;
  /** The columns that are currently visible. */
  columns: ColumnDef<T>[];
}

/** Props received by a column's `skeleton` component, which draws the placeholder of ONE cell while loading. */
export interface SkeletonCellProps<T = Record<string, any>> {
  /** Position of this placeholder row (0, 1, 2 ...). */
  rowIndex: number;
  /** The column this placeholder belongs to. */
  column: ColumnDef<T>;
}

/** Options for the checkbox drawn in a `type: "boolean"` column. */
export interface ColumnCheckboxOptions {
  /** Overrides the grid's `checkboxVariant` for this column. */
  variant?: CheckboxVariant;
  /** A custom character (or any node) drawn inside the box when checked, for example `"✕"` or `"★"`. */
  indicator?: ReactNode;
  className?: string;
  style?: CSSProperties;
  classNames?: Partial<Record<CheckboxSlot, string>>;
  styles?: Partial<Record<CheckboxSlot, CSSProperties>>;
}

/* -------------------------------------------------------------------------- */
/* Column definition                                                          */
/* -------------------------------------------------------------------------- */

/** What can be given as a `sortIndicator`: a built-in name or your own component. */
export type SortIndicatorSetting<T = Record<string, any>> = "default" | "arrow" | ComponentType<SortIndicatorProps<T>>;

/** The field of a `type: "sequence"` column. It holds no data, so it can be any name that starts with `#`. */
export type SequenceField = `#${string}`;

/**
 * A group of columns with one master header above them. Put it in the `columns` array next to normal columns.
 * The children are ordinary column definitions (same options, same nested field names).
 *
 * ```ts
 * columns={[
 *   { field: "name", headerName: "Name" },
 *   { headerName: "Marks", children: [ { field: "marks.paper_1", headerName: "Paper 1" }, { field: "marks.paper_2", headerName: "Paper 2" } ] },
 * ]}
 * ```
 */
export interface ColumnGroupDef<T = Record<string, any>> {
  /** The text of the master header. */
  headerName: string;
  /** A name for the group in `onColumnGroupsChange` and `columnGroups`. Default: `headerName`. Must be unique in the whole `columns` tree. */
  groupId?: string;
  /**
   * The columns of the group, written exactly like columns outside a group. A child can be another group (`{ headerName, children }`),
   * so master headers can have master headers: any depth.
   */
  children: Array<ColumnDef<T> | ColumnGroupDef<T>>;
  /** Set `false` to stop users from dragging the group (its children can still be moved if they allow it). Default true. */
  reorderable?: boolean;
  /** Extra class / style for the master header cell. */
  className?: string;
  style?: CSSProperties;
  /** Alignment of the master header text. Default `"center"`. */
  align?: "left" | "center" | "right";
  /** Your own content for the master header (replaces `headerName`). */
  headerRenderer?: (group: ColumnGroupHeaderParams) => ReactNode;
  /** A tooltip for the master header: a function that returns JSX. */
  tooltip?: (group: ColumnGroupHeaderParams) => ReactNode;
  /**
   * Show the collapse chevron and let a click on the name collapse / expand the group, even when no child has `hideWhenCollapsed`.
   * (Collapsing hides the children that have `hideWhenCollapsed`; with none, nothing happens, so you normally just set that on the children.)
   */
  collapsible?: boolean;
  /** Start collapsed (uncontrolled). The grid's `collapsedGroups` prop controls it from outside. */
  defaultCollapsed?: boolean;
  /**
   * Settings for every column in the group (and in groups inside it): anything a column definition accepts, for example
   * `defaults: { align: "center", resizable: false, filterable: true, width: 90 }`. A column's own setting wins over these.
   */
  defaults?: Partial<ColumnDef<T>>;
  /** Shortcuts for the most used `defaults`. */
  pinned?: "left" | "right";
  resizable?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  editable?: ColumnDef<T>["editable"];
  hidden?: boolean;
}

/** What a group's `headerRenderer` / `tooltip` receive. */
export interface ColumnGroupHeaderParams {
  groupId: string;
  headerName: string;
  /** Every column field in the group (also the ones that are hidden or collapsed now). */
  fields: string[];
  /** True while the group is collapsed. */
  collapsed: boolean;
}

/** What a column's `headerTooltip` receives. */
export interface HeaderTooltipParams<T = Record<string, any>> {
  column: ColumnDef<T>;
  field: string;
  /** The header text (the `headerName`, or the one made from the field). */
  headerName: string;
}

/** The animations a tooltip can enter with: the row animations, and two made for tooltips. */
export type TooltipAnimation = RowAnimationName | "pop" | "grow";

/** What `onColumnDragStart` / `onColumnDragEnd` tell you about the thing that is being dragged. */
export interface ColumnDragEvent {
  /** `"column"` when a single column is dragged, `"group"` when a master header (the whole group) is dragged. */
  type: "column" | "group";
  /** The column's field, or the group's id. */
  id: string;
  /** The fields that move: one for a column, every child for a group. */
  fields: string[];
  /** The group the column was in when the drag started (null: not in a group; always null for a group). */
  fromGroup: string | null;
}

export interface ColumnDragEndEvent extends ColumnDragEvent {
  /** True when the drag was cancelled (Esc) or nothing changed: the layout is as it was. */
  cancelled: boolean;
  /** The group the column was dropped in (null: outside any group). */
  toGroup: string | null;
  /** Every field in the final order. */
  order: string[];
  /** The group of every column in the final layout: `{ "marks.paper_1": "Marks", "name": null, ... }`. */
  groups: Record<string, string | null>;
}

/** What the row drag events tell you. */
export interface RowDragEvent<T = Record<string, any>> {
  row: T;
  rowId: string | number;
  /** Position of the row in the grid's data (all rows, not just this page) when the drag started. */
  index: number;
}

export interface RowMoveEvent<T = Record<string, any>> extends RowDragEvent<T> {
  /** Position in the data before and after the move. */
  fromIndex: number;
  toIndex: number;
  /** The row the dragged one now sits next to, and on which side (null when the grid has only the dragged row). */
  targetId: string | number | null;
  side: "before" | "after";
  /** All rows in the new order. Put this in your state to keep the order. */
  rows: T[];
}

export interface RowDragEndEvent<T = Record<string, any>> extends RowDragEvent<T> {
  /** True when the drag was cancelled (Esc) or the row ended where it started. */
  cancelled: boolean;
}

/**
 * When a rule applies. A function gets the cell and returns true / false. An object lists tests on the cell's value
 * and every test in it must hold: `{ lt: 50 }`, `{ between: [50, 80] }`, `{ empty: true }`, `{ in: ["A", "B"] }`, `{ contains: "fail" }`.
 * Number tests never hold for an empty cell.
 */
export type CellRuleCondition<T = Record<string, any>> =
  | ((params: CellParams<T>) => boolean)
  | {
      gt?: number | string;
      gte?: number | string;
      lt?: number | string;
      lte?: number | string;
      eq?: unknown;
      ne?: unknown;
      /** Inclusive range `[low, high]`. */
      between?: [number | string, number | string];
      /** True: only empty cells. False: only cells that have a value. */
      empty?: boolean;
      in?: unknown[];
      /** Text tests (not case sensitive) on the text of the value. */
      contains?: string;
      startsWith?: string;
      endsWith?: string;
    };

/** A conditional style: the class and / or style are added to every cell of the column where `when` holds. */
export interface CellRule<T = Record<string, any>> {
  when: CellRuleCondition<T>;
  className?: string;
  style?: CSSProperties;
}

export interface ColumnDef<T = Record<string, any>> {
  /**
   * Key of the row object this column reads and writes. Use dot notation for nested objects:
   * `"contact.phone"`. Edits to a nested field copy the objects on the way and never change your data in place.
   */
  field: (FieldPath<T> & string) | SequenceField;
  /**
   * Text shown in the header. Defaults to the field name, except for `type: "boolean"` columns,
   * which default to an empty string.
   */
  headerName?: string;
  /**
   * - `"number"`  : sorts numerically, edits parse as numbers, filters with a min / max range.
   * - `"boolean"` : shows a checkbox that toggles with one click (see `checkbox`).
   * - `"date"`    : shows a formatted date, edits with a date picker, sorts by day, filters with a from / to range.
   *   Values can be ISO strings (`"2026-11-05"`), `Date` objects or timestamps. A date is saved in the same
   *   kind the cell already had (a `Date` stays a `Date`, a string stays an ISO string).
   */
  type?: "text" | "number" | "boolean" | "date" | "sequence";
  /**
   * Only for `type: "sequence"`: the number of the first row. Default 1.
   * A sequence column shows row numbers that are counted again after every search, filter or sort, and it
   * needs no data. Give it any `field` that starts with `#`, for example `{ field: "#", type: "sequence" }`.
   */
  sequenceStart?: number;
  /** Only for `type: "sequence"`: start again at `sequenceStart` on every page. Default false (the count continues: 11, 12, ...). */
  sequenceRestartEachPage?: boolean;
  /** Column width: a number (pixels) or any CSS length such as "20%" or "12rem". Columns without one share the remaining space. */
  width?: number | string;
  /**
   * Share of the free space this column takes, like CSS `flex-grow`. `flex: 2` gets twice as much as `flex: 1`.
   * The free space is the grid's width minus the columns that have a numeric `width`. A column with `flex` ignores `width`
   * (use `minWidth` to stop it from getting too narrow, default 50). Once the user resizes any column the widths freeze
   * at what they were. Columns with neither `width` nor `flex` are 150px wide as soon as one column in the grid has `flex`.
   */
  flex?: number;
  /**
   * The placeholder drawn in this column's cells while the grid is loading. It replaces the default bar
   * and the grid's `skeletonRow` for this column. Columns without one keep the default bar.
   * (If any column has a `skeleton`, the grid's whole-row `skeletonRow` is not used.)
   */
  skeleton?: ComponentType<SkeletonCellProps<T>>;
  /**
   * What happens to text that does not fit the column (header and cells):
   * "wrap" breaks it onto new lines (even in the middle of a word), "ellipsis" cuts it and shows "...",
   * "clip" just cuts it. Default: "wrap" for a column that has a `width` ("clip" when the width is under 40), otherwise the grid's normal behaviour.
   */
  overflow?: "wrap" | "ellipsis" | "clip";
  minWidth?: number | string;
  /** Largest width in pixels (also limits dragging the column wider). */
  maxWidth?: number;
  align?: "left" | "center" | "right";

  /** Click the header to sort by this column. Default false: sorting is opt-in, column by column. */
  sortable?: boolean;

  /** Let the user drag the right edge of the header to change the column's width. Default false. */
  resizable?: boolean;
  /**
   * With `resizable`: the column can be dragged all the way to width 0. It then disappears and a thin double bar
   * (||) stays in its place to show that something is hidden. Drag the bar to the right to bring it back, or double-click it.
   * Default true. Set false to keep the column at least 60px wide (or `minWidth`). A `minWidth` above 0 also stops it closing.
   */
  collapsible?: boolean;
  /** Keep this column stuck to the left or right edge while the grid scrolls sideways. Pinned columns move to that edge. */
  pinned?: "left" | "right";
  /**
   * With `reorderableColumns` on the grid: set `false` to lock this column. It cannot be dragged, and other columns
   * cannot be dropped next to it. Default true.
   */
  reorderable?: boolean;
  /**
   * Conditional styles for the cells of this column. Every rule whose `when` holds adds its `className` / `style`
   * (later rules win on the same style). `{ when: { lt: 50 }, style: { color: "#b91c1c" } }` makes low marks red.
   */
  cellRules?: CellRule<T>[];
  /**
   * A summary of this column's values in the footer row (needs the `footerRow` prop on the grid).
   * `"sum"`, `"avg"`, `"min"`, `"max"` work on the numbers in the column; `"count"` counts the cells that have a value.
   * Or a function that returns what to show: `footer: ({ values }) => values.filter((v) => (v as number) < 50).length + " failed"`.
   */
  footer?: FooterAggregate | ((ctx: FooterContext<T>) => ReactNode);
  /** Formats the number of a `footer` aggregate. Default: up to 2 decimals with thousands separators. */
  footerFormatter?: (value: number) => string;
  /** Start with this column hidden. Needs `columnMenu` on the grid if users should be able to show it again. */
  hidden?: boolean;
  /**
   * The column disappears while its master header (group) is collapsed, and comes back when it is expanded. A group that has at least one
   * such column shows an animated chevron by its name, and clicking the name collapses / expands it. Default false.
   */
  hideWhenCollapsed?: boolean;
  /**
   * Draw a small chart in the cell instead of the text: a line, area, bars, win/loss squares, a progress bar or a pie.
   * The values come from the cell (an array like `[55, 62, 70]`, text like `"55, 62, 70"`, or one number), from several
   * fields of the row (`fields: ["term1", "term2", "term3"]`), or from your own function. Copy and export still use the text.
   *
   *     { field: "terms", cellChart: { type: "line", showLast: true } }
   *     { headerName: "Trend", field: "term1", cellChart: { type: "bar", fields: ["term1", "term2", "term3"] } }
   */
  cellChart?: CellChartOptions<T>;
  /**
   * A tooltip for the cells of this column: a function that returns what to show (any JSX). Return `null` for no tooltip on that cell.
   * `tooltip: ({ row }) => <b>{row.name}</b>`. Animation and delay: the grid's `tooltipAnimation` and `tooltipDelay`.
   */
  tooltip?: (params: CellEditableParams<T>) => ReactNode;
  /** A tooltip for this column's header. `headerTooltip: ({ column }) => "Marks out of 100"`. */
  headerTooltip?: (params: HeaderTooltipParams<T>) => ReactNode;
  /** Set to false to keep this column out of the column menu (it can then never be hidden by the user). */
  hideable?: boolean;

  /** Show a filter indicator in this column's header. Default false. Clicking it opens the filter popup. */
  filterable?: boolean;
  /** Which filter this column gets. Defaults from `type`, see {@link FilterType}. */
  filterType?: FilterType;
  /** Choices for a `"select"` filter. When missing they are taken from the values in the loaded rows. */
  filterOptions?: (string | FilterOption)[];
  /** Placeholder of the default filter text box. */
  filterPlaceholder?: string;
  /**
   * Milliseconds to wait after the user stops typing in this column's filter before the filter is
   * applied (and, in server-side mode, before `onQueryChange` is called). Applies to the text, exact
   * and number boxes. Checkboxes (select) and date pickers apply at once.
   * Overrides the grid's `filterDebounce`. Use 0 to apply on every keystroke.
   */
  filterDebounce?: number;
  /**
   * Adds a drop-down at the top of this column's filter popup for choosing how the text is compared:
   * contains, does not contain, equals, not equal, starts with, does not start with, ends with, does not
   * end with. Default false: the column then simply filters with "contains" and shows no drop-down.
   * Pass `true` for all eight, or a list to offer only some, for example `["contains", "equals", "startsWith"]`.
   * Applies to text columns (`filterType` `"text"` or `"exact"`); it has no effect on number, date or select filters.
   */
  filterOperators?: boolean | TextFilterOperator[];
  /** The comparison that is selected first when `filterOperators` is on. Default `"contains"` (`"equals"` for `filterType: "exact"`). */
  filterOperator?: TextFilterOperator;
  /** A React component drawn instead of the default dot. Receives `{ column, active, open }`. */
  filterIndicator?: ComponentType<FilterIndicatorProps<T>>;
  /** Classes for this column's filter indicator button (Tailwind works). */
  filterIndicatorClassName?: string;
  /** Inline styles for this column's filter indicator button. */
  filterIndicatorStyle?: CSSProperties;
  /** Classes for this column's filter popup. */
  filterPopupClassName?: string;
  /** Inline styles for this column's filter popup. */
  filterPopupStyle?: CSSProperties;
  /** A React component that replaces the filter controls inside the popup (text matching only). */
  filterRenderer?: ComponentType<FilterRendererProps<T>>;
  /**
   * A filter of your own: a component for the popup AND the rule that decides which rows pass. Define it once and give the same
   * object to as many columns as you like: `customFilter: scoreBandFilter`. See {@link CustomFilter}.
   */
  customFilter?: CustomFilter<T, any>;

  /**
   * `true` / `false`, or a function that decides per cell. Overrides the grid-level `editable`.
   * Example: `editable: ({ row }) => row.status !== "locked"`.
   */
  editable?: boolean | ((params: CellEditableParams<T>) => boolean);
  /**
   * Text used for display, global search, filtering and exports. It receives the same object as `cellRenderer`
   * (`{ value, row, rowIndex, field, column }`), except `formattedValue` and `updateValue`, which this function produces / does not need.
   * `valueFormatter: ({ value, row }) => `${row.currency} ${Number(value).toFixed(2)}``
   */
  valueFormatter?: (params: ValueFormatterParams<T>) => string;
  /** Turns the typed text into the stored value. */
  valueParser?: (text: string, row: T) => unknown;
  /**
   * Checks a new value before it is saved. Return:
   * - `true` (or nothing, `null`, `undefined`, `""`): the value is fine and gets saved;
   * - `false`: reject it. A popup with `validationMessage` ("Invalid value" if not set) appears above the cell;
   * - a non-empty string: reject it and show that text in the popup, for example `"Age must be 18 or more"`.
   * The editor stays open and is marked invalid until the user changes the text or presses Esc.
   */
  validate?: (value: unknown, row: T) => ValidationResult;
  /** Popup text used when `validate` returns plain `false`. Default "Invalid value". */
  validationMessage?: string;
  /** Extra class for this column's validation popup (it lives in `document.body`, so style it without a grid parent). */
  validationClassName?: string;
  /** Inline style for this column's validation popup, e.g. `{ background: "#92400e" }` for an amber warning look. */
  validationStyle?: CSSProperties;
  /** Custom sort. Return a negative, zero or positive number. */
  comparator?: (a: any, b: any, rowA: T, rowB: T) => number;

  /** `type: "date"`: how the date is shown, as `Intl.DateTimeFormat` options. Default `{ year: "numeric", month: "short", day: "numeric" }`. */
  dateFormat?: Intl.DateTimeFormatOptions;
  /** `type: "date"`: locale for the displayed date, for example `"en-GB"`. Default is the browser's. */
  dateLocale?: string;
  /** `type: "date"`: earliest day the date picker accepts, as `"YYYY-MM-DD"`. */
  dateMin?: string;
  /** `type: "date"`: latest day the date picker accepts, as `"YYYY-MM-DD"`. */
  dateMax?: string;

  /** What goes into the CSV export for this column. Defaults to the displayed text (dates as `YYYY-MM-DD`). */
  exportValue?: (value: any, row: T) => string | number | boolean | null | undefined;

  /** A React component that renders the cell content. Define it outside render so it keeps its identity. */
  cellRenderer?: ComponentType<CellParams<T>>;
  /** A React component used instead of the default editor when editing this column. */
  cellEditor?: ComponentType<CellEditorProps<T>>;
  /** A React component that renders the header label (the filter indicator and sort arrow are still added). */
  headerRenderer?: ComponentType<HeaderRendererProps<T>>;
  /** The sort indicator of this column. Overrides the grid's `sortIndicator`. See {@link DataGridProps.sortIndicator}. */
  sortIndicator?: SortIndicatorSetting<T>;

  /** Classes for the whole column: its header cell and every body cell. Tailwind works. */
  className?: string;
  /** Inline styles for the whole column: its header cell and every body cell. */
  style?: CSSProperties;
  headerClassName?: string;
  headerStyle?: CSSProperties;
  cellClassName?: string | ((params: CellParams<T>) => string);
  cellStyle?: CSSProperties | ((params: CellParams<T>) => CSSProperties);

  /** Look of the checkbox in a `type: "boolean"` column. */
  checkbox?: ColumnCheckboxOptions;
  /**
   * For `type: "boolean"` columns: draws a checkbox in the header, with the header name as its
   * label (no label when the name is empty). Clicking it checks every row that matches the current
   * search and filters (all pages), or unchecks them all when they are already checked. It shows a
   * mixed state when only some are checked. Ignored when the column has a `headerRenderer`.
   */
  headerCheckbox?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Events, selection, queries and the imperative API                          */
/* -------------------------------------------------------------------------- */

/** What caused a cell value to change. */
export type CellEditSource = "edit" | "paste" | "clear" | "fill" | "undo" | "redo";

export interface CellEditEvent<T> {
  /** What caused the change: a normal edit, a paste, clearing cells with Delete / cut, or undo / redo. Default `"edit"`. */
  source?: CellEditSource;
  rowId: string | number;
  rowIndex: number;
  /** The column's field, for example `"contact.phone"`. */
  field: string;
  oldValue: unknown;
  newValue: unknown;
  /** The updated row. */
  row: T;
}

/** The selected rows. `rows` only holds rows that are loaded in the grid right now (matters with `serverSide`). */
/** The block of cells selected with `cellSelection`. */
export interface CellRangeEvent<T> {
  /** The rows and columns in the block, in the order they are shown. */
  rowIds: (string | number)[];
  fields: string[];
  rows: T[];
}

export interface CopyCellsEvent<T> extends CellRangeEvent<T> {
  /** The text that went to the clipboard (tab-separated, like a spreadsheet). */
  text: string;
  /** True for cut (the cells were cleared after copying). */
  cut: boolean;
}

export interface PasteCellsEvent<T> {
  /** How many cells were changed. */
  pasted: number;
  /** Cells that were refused: not editable cells are skipped silently, `validate` failures are listed here with their message. */
  rejected: { rowId: string | number; field: string; value: string; message: string }[];
  /** The rows and columns the pasted block covered. */
  rowIds: (string | number)[];
  fields: string[];
  rows: T[];
}

/** What `renderDetail` is given for the row that was opened. */
export interface RowDetailParams<T> {
  row: T;
  rowId: string | number;
  rowIndex: number;
}

/** What `groupRenderer` is given for a group header. */
export interface GroupHeaderParams<T> {
  /** The column the rows are grouped by. */
  field: string;
  /** The value shared by the rows of the group (`""` for rows without a value). */
  value: unknown;
  /** The value as text, like the cells show it (`"(Blank)"` for no value). */
  label: string;
  /** How many rows the group has on this page. */
  count: number;
  expanded: boolean;
  rows: T[];
}

/**
 * Everything about how the grid looks that the user can change. Plain data (it survives `JSON.stringify`),
 * so it can go to localStorage, a cookie or your server and come back later through `setState`.
 */
export interface GridState {
  /** Fields in the order shown (null: the order of the `columns` definition). */
  columnOrder: string[] | null;
  /** The group of every column (null: the groups of the `columns` definition). */
  columnGroups: Record<string, string | null> | null;
  /** Widths in pixels of the columns the user resized. */
  columnWidths: Record<string, number>;
  /** Fields of the columns taken out with the Columns menu. */
  hiddenColumns: string[];
  /** Fields of the columns removed with "Delete column" in the header menu. */
  deletedColumns: string[];
  /** Ids of the master headers that are collapsed. */
  collapsedGroups: string[];
  sort: SortModel[];
  filters: Record<string, FilterValue>;
  search: string;
  pageSize: number;
  page: number;
  /** With `groupBy`: which groups were opened (true) or closed (false) by the user. */
  groupsOpen: Record<string, boolean>;
  /** The open charts (only saved when "charts" is in `stateParts`). */
  charts?: ChartSpec[];
}

/** Where the right click happened, given to `contextMenuItems`. */
export interface ContextMenuContext<T> {
  /** `"cell"` for a data cell, `"header"` for a column header, `"group"` for a master header. */
  area: "cell" | "header" | "group";
  /** The column (its definition) that was clicked. For a master header: its first column. */
  column: ColumnDef<T>;
  field: string;
  /** For a master header: its id, and the fields of the columns it covers now. */
  groupId?: string;
  fields?: string[];
  /** For a cell: the row and its id. */
  row?: T;
  rowId?: string | number;
  /** For a cell: the rows the menu acts on: the clicked row, or all selected rows when the clicked row is one of them. */
  targetRowIds?: (string | number)[];
}

/** The summaries a column can show in the footer row. */
export type FooterAggregate = "sum" | "avg" | "min" | "max" | "count";

/** What a `footer` function is given. */
export interface FooterContext<T> {
  /** The column's value in every row of the scope (see `footerRow.scope`), unformatted. */
  values: unknown[];
  /** Those rows. */
  rows: T[];
  column: ColumnDef<T>;
}

/** Settings for the footer row (`footerRow={{ ... }}`). */
export interface FooterRowOptions {
  /** Text in the first column that has no `footer` of its own, for example "Total" or "Class average". */
  label?: ReactNode;
  /**
   * Which rows are summarised. `"filtered"` (default): every row that matches the search and filters, on all pages.
   * `"page"`: the rows on the page shown. `"selected"`: the selected rows (all rows when none is selected).
   */
  scope?: "filtered" | "page" | "selected";
}

/** Cells were filled from other cells (the fill handle, or Ctrl+D). */
export interface FillEvent<T> {
  /** `"drag"`: the fill handle was dragged. `"shortcut"`: Ctrl+D. */
  source: "drag" | "shortcut";
  /** The rows and columns that were filled (the targets, not the cells copied from). */
  rowIds: (string | number)[];
  fields: string[];
  rows: T[];
  /** How many cells changed (cells that are not editable, or refused by `validate`, are not counted). */
  filled: number;
}

export interface RowAddEvent<T> {
  row: T;
  rowId: string | number;
  /** Position of the new row in the grid's data. */
  index: number;
  /** `"add"` from `addRow` or the context menu, `"undo"` / `"redo"` when undo or redo put a row back. */
  source: "add" | "undo" | "redo";
}

export interface RowsDeleteEvent<T> {
  rows: T[];
  rowIds: (string | number)[];
  source: "delete" | "undo" | "redo";
}

export interface RowSelection<T> {
  ids: (string | number)[];
  rows: T[];
}

/**
 * Everything the grid wants from your server in `serverSide` mode. It is sent to `onQueryChange`
 * on mount and whenever the sort, search, a filter, the page or the page size changes.
 */
export interface GridQuery {
  /** Sorted columns, in priority order. Only sortable columns are included. */
  sort: SortModel[];
  /** Active filters by field. A filter that is empty is left out. Values depend on each column's `filterType`. */
  filters: Record<string, FilterValue>;
  /** The global search text (trimmed). */
  search: string;
  /** Zero-based page index. */
  page: number;
  pageSize: number;
}

/** What `onViewChange` receives: the rows the grid is showing and the settings that produced them. */
export interface GridView<T = Record<string, any>> {
  /** The rows on screen now (the current page when paginating), after search, filters and sort. */
  rows: T[];
  /** Every row that matches the search and filters, in the current sort order, across all pages. */
  filteredRows: T[];
  /** Number of rows in `filteredRows`. */
  totalRows: number;
  sort: SortModel[];
  /** Active filters by field (empty filters are left out). */
  filters: Record<string, FilterValue>;
  /** The search text. */
  search: string;
  /** Zero-based page index. */
  page: number;
  pageSize: number;
}

/** The file formats the grid can export. */
export type ExportFormat = "csv" | "xlsx" | "json" | "pdf";

/**
 * The PDF libraries, handed to the grid by your app (see `PdfExportOptions.libraries`). The grid does not
 * import them itself, so apps that never export a PDF need not install them.
 */
export interface PdfLibraries {
  /** The `jsPDF` class from `jspdf`. */
  jsPDF: any;
  /** The `autoTable` function from `jspdf-autotable` (its default export). */
  autoTable: any;
  /** The `html2canvas` function. Only needed when the header or footer is a React element. */
  html2canvas?: any;
}

/** A CSS colour: `"#4f46e5"`, `"#fff"`, `"rgb(79, 70, 229)"`, `"rgba(0,0,0,.5)"` or a name like `"tomato"`. */
export type PdfColor = string;

/** Padding inside table cells, in points: one number, or one per side. */
export type PdfPadding = number | { top?: number; right?: number; bottom?: number; left?: number };

/** Looks of one column in the PDF, by the column's `field` (see `PdfStyle.columns`). */
export interface PdfColumnStyle {
  /** Column width in points, or `"auto"` (default), or `"wrap"` (as narrow as the longest word allows). */
  width?: number | "auto" | "wrap";
  align?: "left" | "center" | "right";
  textColor?: PdfColor;
  backgroundColor?: PdfColor;
  fontStyle?: "normal" | "bold" | "italic" | "bolditalic";
  fontSize?: number;
}

/** Colours and font for one PDF row or cell (returned by `pdf.rowStyle` / `pdf.cellStyle`). Every field is optional. */
export interface PdfRowStyle {
  /** Background colour, for example `"#fee2e2"`. */
  backgroundColor?: PdfColor;
  /** Text colour, for example `"#991b1b"`. */
  textColor?: PdfColor;
  fontStyle?: "normal" | "bold" | "italic" | "bolditalic";
  fontSize?: number;
}

/** What `pdf.cellStyle` is told about one body cell. */
export interface PdfCellInfo {
  /** The whole data row (the object you gave the grid). */
  row: any;
  /** The raw value of this cell (not formatted). */
  value: unknown;
  /** The `field` of the cell's column. */
  field: string;
  /** Position of the row in the exported list (0, 1, 2 ...). */
  rowIndex: number;
}

/** How the PDF's table and page look. Every field is optional. */
export interface PdfStyle {
  /** Header row background. Default `"#4f46e5"`. */
  headColor?: PdfColor;
  /** Header row text colour. Default white. */
  headTextColor?: PdfColor;
  /** Header row text size in points. Default: the table's `fontSize`. */
  headFontSize?: number;
  /** Header row font style. Default `"bold"`. */
  headFontStyle?: "normal" | "bold" | "italic" | "bolditalic";
  /** Background of body rows (when no `stripeColors`). Default: none (white page). */
  bodyColor?: PdfColor;
  /** Text colour of body rows. */
  bodyTextColor?: PdfColor;
  /** The two colours rows alternate between, starting with the first: `["#ffffff", "#f1f5f9"]`. */
  stripeColors?: [PdfColor, PdfColor];
  /** Colour of the lines between cells. */
  borderColor?: PdfColor;
  /** Thickness of those lines in points (0.5 is thin). Default: the table theme's. */
  borderWidth?: number;
  /** Space inside each cell, in points. Default 4. */
  cellPadding?: PdfPadding;
  /** Smallest height of a row in points. */
  minRowHeight?: number;
  /** Table text size in points. Default 9 (the `fontSize` option does the same). */
  fontSize?: number;
  /** Font registered with jsPDF (the `fontName` option does the same). */
  fontName?: string;
  /** Colour behind everything on every page, for example `"#0f172a"`. Default: white paper. Text colours adapt when it is dark. */
  pageBackground?: PdfColor;
  /** Colour of the header, footer and page-number text. Default grey, or light on a dark `pageBackground`. */
  textColor?: PdfColor;
  /** Colour of the `title`. Default near black, or light on a dark `pageBackground`. */
  titleColor?: PdfColor;
  /** Size of the `title` in points. Default 14. */
  titleSize?: number;
  /** Margins of the page (the `margin` option does the same). */
  margin?: PdfExportOptions["margin"];
  /** Per column, by the column's `field`: width, alignment, colours, font. */
  columns?: Record<string, PdfColumnStyle>;
}

/** What `header` / `footer` functions are told (called again for every page). */
export interface PdfPageContext {
  /** This page (1, 2, 3 ...). */
  page: number;
  /** How many pages the PDF has. While the header height is measured this is a placeholder (99). */
  pages: number;
  /** Today's date as text. */
  date: string;
  /** The rows being exported (the data objects). In a chart's PDF this is an empty list. */
  rows: any[];
  /** Only in a chart's PDF: the chart's title as typed on the chart. */
  chartTitle?: string;
}

/** What a `title` function is told. */
export interface PdfTitleContext {
  date: string;
  rows: any[];
  /** Only in a chart's PDF: the chart's title as typed on the chart. */
  chartTitle?: string;
}

/** Props of a `body.component`: one is drawn for each exported row. */
export interface PdfBodyItemProps<T = any> {
  row: T;
  /** Position of the row in the exported list (0, 1, 2 ...). */
  index: number;
  /** How many rows are exported. */
  count: number;
}

/** A custom PDF body: one block per exported row, laid out page by page. */
export interface PdfBodyOptions {
  /** How to draw one row: a template string (`"{name} ({email})"`) or a function returning text or a React element. */
  render?: string | ((row: any, index: number) => ReactNode);
  /** Or a React component that receives `{ row, index, count }`. It is drawn to a picture, so it needs `html2canvas`. */
  component?: ComponentType<PdfBodyItemProps>;
  /** The most blocks on one page (a second limit next to `columns` x `rows`; the smaller wins). When it is reached the next block goes on a new page. */
  perPage?: number;
  /** Blocks side by side (like cards in a grid). Default 1. */
  columns?: number;
  /**
   * Lines of blocks on one page. Default 1, so with the default `columns: 1` each page holds one block.
   * `columns: 2, rows: 2` puts 4 blocks on each page (2 across, 2 down). `"auto"` puts as many lines on a
   * page as fit. When both `rows` and `perPage` are given, the smaller number of blocks wins.
   */
  rows?: number | "auto";
  /** Space between blocks, in points. Default 8. */
  gap?: number;
}

/** Options of a PDF export (the `pdf` field of {@link ExportOptions}). */
export interface PdfExportOptions {
  /** With a `pdf` array: the name of this layout in the Export menu (default "PDF", or "PDF 2", "PDF 3"...). */
  label?: string;
  /** With a `pdf` array: a name to pick this layout from code, `exportPdf({ pdfPreset: "cards" })`. */
  id?: string;
  /** With a `pdf` array: the file name of this layout without `.pdf` (default: the export's `filename`, with `-2`, `-3`... for the later ones). */
  filename?: string;
  /**
   * Where the PDF libraries come from. Required for PDF export. Give the libraries, or a function that loads
   * them (best: it runs only when someone exports a PDF):
   *
   *     libraries: async () => ({
   *       jsPDF: (await import("jspdf")).jsPDF,
   *       autoTable: (await import("jspdf-autotable")).default,
   *       html2canvas: (await import("html2canvas")).default, // only for a header / footer element
   *     })
   */
  libraries?: PdfLibraries | (() => PdfLibraries | Promise<PdfLibraries>);
  /**
   * A heading printed above the table on the first page: a string, a React element, a function that returns either,
   * or a React component (it receives `{ date, rows }` as props). Elements and components are drawn to a picture
   * like `header` and `footer`, so they need `html2canvas` in `libraries`.
   */
  title?: ReactNode | ((ctx: PdfTitleContext) => ReactNode) | ComponentClass<PdfTitleContext>;
  /**
   * Printed at the top of every page. A string (tokens `{page}`, `{pages}` and `{date}` are replaced), or a
   * React element such as `<div style={{display:"flex"}}><img src={logo} height={32}/> Sales report</div>`.
   * An element is drawn to an image first (with html2canvas), so styled boxes, colours and images work.
   * It can also be a function `({ page, pages, date, rows }) => string | element`, or a React component that receives the
   * same four values as props (a component may use hooks, and may be a class, `memo` or `forwardRef`).
   */
  header?: ReactNode | ((ctx: PdfPageContext) => ReactNode) | ComponentClass<PdfPageContext>;
  /** Printed at the bottom of every page. Same rules as `header`. */
  footer?: ReactNode | ((ctx: PdfPageContext) => ReactNode) | ComponentClass<PdfPageContext>;
  /**
   * What goes between the header and the footer. Leave it out for the usual table. Otherwise give:
   *  - a string: a template per row, `{field}` is replaced by that column's text (`"{name} - {email}"`), `{index}` by the row number
   *  - a function `(row, index) => string | element`: one block per row
   *  - an object `{ render | component, perPage, columns, gap }` for page layout (see {@link PdfBodyOptions})
   * Only the rows being exported are used (visible or selected rows). When a page is full, the next block moves to a new page.
   */
  body?: string | ((row: any, index: number) => ReactNode) | PdfBodyOptions;
  /** Where the header goes horizontally. Default `"left"`. */
  headerAlign?: "left" | "center" | "right";
  /** Where the footer goes horizontally. Default `"center"`. */
  footerAlign?: "left" | "center" | "right";
  /** `"auto"` (default) picks landscape when the table has more than 6 columns. */
  orientation?: "portrait" | "landscape" | "auto";
  /** Paper size. Default `"a4"`. */
  pageSize?: "a3" | "a4" | "a5" | "letter" | "legal";
  /**
   * Space around the page in points (1 pt = 1/72 inch). A number for all four sides, or
   * `{ top, right, bottom, left }` (a missing side uses 36). Default 36.
   */
  margin?: number | { top?: number; right?: number; bottom?: number; left?: number };
  /** Font size of the table text in points. Default 9. */
  fontSize?: number;
  /** Look of the table: `"striped"` (default), `"grid"` or `"plain"`. */
  tableTheme?: "striped" | "grid" | "plain";
  /** Background colour of the table's header row, as a hex string. Default `"#4f46e5"`. Same as `style.headColor`. */
  headColor?: string;
  /** Text colour of the table's header row. Default `"#ffffff"`. Same as `style.headTextColor`. */
  headTextColor?: string;
  /**
   * Copy the look of the grid on screen into the PDF: header colours, the two row stripe colours, text
   * colour, row borders, text size and the grid's background. It reads the real elements, so it follows your
   * theme, Tailwind classes and CSS. Default false (the PDF then uses its own look). Anything you set
   * yourself in `style` or the options above wins over the copied value.
   */
  matchGridStyle?: boolean;
  /** Colours, borders, padding and more for the table and the page. See {@link PdfStyle}. */
  style?: PdfStyle;
  /**
   * Extra options for jspdf-autotable, merged in last so they override everything above. For anything this
   * list does not cover: `{ rowPageBreak: "avoid", didParseCell: (data) => { ... } }`.
   */
  autoTableOptions?: Record<string, any>;
  /** Print "Page 1 of 3" in the bottom right corner. Default true. */
  pageNumbers?: boolean;
  /** Tallest a header or footer image may be, in points. Default 90. */
  maxImageHeight?: number;
  /**
   * Name of a font you registered with jsPDF (`doc.addFileToVFS` / `doc.addFont`) in `beforeRender`.
   * jsPDF's built-in fonts only cover Western European letters, so register one for other alphabets.
   */
  fontName?: string;
  /**
   * Colours for whole rows, chosen from the row's data (any column). Return nothing for rows that keep the
   * normal look. Give a function (decides per row) or a plain object (the same look for every body row). It beats `stripeColors` and `bodyColor` on the rows it colours.
   *
   *     rowStyle: (row) => (row.status === "overdue" ? { backgroundColor: "#fee2e2", textColor: "#991b1b" } : undefined)
   */
  rowStyle?: PdfRowStyle | ((row: any, rowIndex: number) => PdfRowStyle | null | undefined | void);
  /** Like `rowStyle` but for one cell, so it can also use that cell's own value. It beats `rowStyle` for that cell. */
  cellStyle?: PdfRowStyle | ((info: PdfCellInfo) => PdfRowStyle | null | undefined | void);
  /** Called with the jsPDF document before anything is drawn, so you can register fonts or set document properties. */
  beforeRender?: (doc: any) => void | Promise<void>;
}

export interface ExportOptions {
  /** File name without the extension. Default `"export"`. */
  filename?: string;
  /**
   * Which rows to export.
   * - `"filtered"` (default): every row matching the search and filters, across all pages
   * - `"visible"` : the rows you can see now, which is the current page (every matching row when there is no pagination)
   * - `"page"`    : same as `"visible"`
   * - `"selected"`: only the selected rows (needs `rowSelection`)
   * With `serverSide`, "filtered" means the rows currently loaded.
   */
  scope?: "filtered" | "visible" | "page" | "selected";
  /** Also export columns the user has hidden. Default false. */
  includeHidden?: boolean;
  /** CSV only: add an apostrophe in front of text that starts with `= + - @`, so spreadsheets do not run it as a formula. Default true. */
  sanitize?: boolean;
  /**
   * Which formats the toolbar export button offers. One format (the default, `["csv"]`) gives a plain
   * "Export CSV" button; several give an "Export" menu with a format list and, when more than one choice
   * makes sense, a "Visible rows / Selected rows / All matching rows" chooser.
   */
  formats?: ExportFormat[];
  /** Excel only: name of the worksheet. Default `"Sheet1"`. */
  sheetName?: string;
  /**
   * When the columns are in groups, CSV, Excel and PDF files get the group names as an extra header line above the column names
   * (Excel merges the cells, PDF spans the columns). Default true. Set false for a plain one-line header, which is easier to import.
   */
  groupHeaders?: boolean;
  /** JSON only: use the column `"field"` (default) or its `"header"` text as the key of each value. */
  jsonKeys?: "field" | "header";
  /** JSON only: spaces of indentation. Default 2; use 0 for one compact line. */
  jsonIndent?: number;
  /**
   * PDF only: header, footer, paper and table settings. An object, or an ARRAY of objects for several PDF layouts
   * (a summary, a detailed list, name cards...). Each one gets its own entry in the Export menu, named by its `label`.
   *
   *     pdf: { libraries, title: "Marks" }
   *     pdf: [{ label: "Summary", libraries, title: "Summary" }, { label: "Cards", libraries, body: { component: Card, columns: 2 } }]
   */
  pdf?: PdfExportOptions | PdfExportOptions[];
  /**
   * Which entry of the `pdf` array to use when you call `exportPdf()`, `getPdf()` or `exportAs("pdf")` from code:
   * its position (0 is the first, the default) or its `id`. The toolbar menu sets this for you.
   */
  pdfPreset?: number | string;
}

/** The options of a chart drawn inside a cell (`column.cellChart`). */
export interface CellChartOptions<T = any> {
  /** `"line"` (default), `"area"`, `"bar"`, `"winloss"` (a square up or down for each value), `"progress"` (a bar for one number, out of `max`, default 100) or `"pie"`. */
  type?: CellChartType;
  /** Take one number from each of these fields of the row (instead of the cell's own value). */
  fields?: string[];
  /** Work out the numbers yourself. Return a list, or one number. */
  value?: (params: { value: unknown; row: T; rowIndex: number }) => number[] | number | null | undefined;
  /** Line, area and bar colour. Default: `--rg-spark-color`, else the grid's primary colour. */
  color?: string;
  /** Colour of values below zero (bar, win/loss). */
  negativeColor?: string;
  /** Scale limits. Default: the smallest and largest value (progress: `min` 0, `max` 100). */
  min?: number;
  max?: number;
  /** A dot on the last point of a line or area. */
  showLast?: boolean;
  /** The last value as text next to the chart (progress: the number). */
  showValue?: boolean;
  /** Height in pixels. Default 22. */
  height?: number;
  /** Decimal places in the hover text. */
  decimals?: number;
}

/** Options of the chart popups (`chart` prop). Pass `true` for the defaults. */
export interface ChartOptions {
  /** The type buttons to offer. Default: all nine. */
  types?: ChartType[];
  /** The type a new chart starts as. Default `"column"`. */
  defaultType?: ChartType;
  /**
   * The buttons in the chart window: `"copy"` (picture to the clipboard), `"png"`, `"svg"`, `"print"` (the browser's print dialog,
   * the chart alone on the page) and `"pdf"` (a one-page PDF). Default `["copy", "png", "svg", "print"]`, plus `"pdf"` when the
   * grid has PDF libraries (`exportable.pdf.libraries` or `chart.pdf.libraries`).
   * @example download: ["copy", "png", "pdf", "print"]
   */
  download?: ("png" | "svg" | "copy" | "print" | "pdf")[];
  /**
   * The PDF layout of the chart's PDF button: `libraries` (needs only `jsPDF`), and optionally `pageSize`, `orientation` and
   * `filename`. Default: the first layout of `exportable.pdf`, so a grid that already exports PDF needs nothing here.
   * @example pdf: { libraries: async () => ({ jsPDF: (await import("jspdf")).jsPDF }), pageSize: "a4", orientation: "landscape" }
   */
  pdf?: PdfExportOptions;
  /** Colour set: `"default"`, `"pastel"`, `"vivid"` or `"mono"`. */
  palette?: string;
  /** Where the legend starts. Default `"bottom"`. */
  legend?: LegendPosition;
  /** Open new charts docked under the grid instead of floating. Default false. */
  docked?: boolean;
  /** Size of a new floating chart in pixels. Default 560 x 400. */
  width?: number;
  height?: number;
  /** Add a "Chart" button to the toolbar (it charts the selected cells, else the rows on screen). Default false. */
  toolbarButton?: boolean;
  /** File name (without extension) of downloaded images. Default `"chart"`. */
  filename?: string;
  /** Add "Chart…" to the right-click menus (needs `contextMenu`). Default true. */
  menu?: boolean;
}

/** What `api.openChart(...)` takes. Anything left out is chosen for you. */
export interface ChartRequest extends Partial<Omit<ChartSpec, "id" | "rowIds" | "fields">> {
  /** The columns to chart. Default: the number columns of the selected cells, else of all columns. */
  fields?: string[];
  /** Which rows: `"selected"` (the selected rows), `"page"` (on screen), `"filtered"` (all matching, every page), `"all"`, or a list of row ids. Default: the selected cells' rows, else `"page"`. */
  rows?: "selected" | "page" | "filtered" | "all" | (string | number)[];
}

/** Methods you can call from outside by passing a ref as `apiRef`. */
export interface DataGridApi<T = Record<string, any>> {
  /** Loads the data again: runs `loadRows` (client-side loading) or sends the query again (`serverSide`). */
  reload: () => Promise<void>;
  /** Builds the CSV text without downloading it. */
  getCsv: (options?: ExportOptions) => string;
  /** Downloads a CSV file (opens the browser's save dialog). */
  exportCsv: (options?: ExportOptions) => void;
  /** Builds the JSON text (an array of objects) without downloading it. */
  getJson: (options?: ExportOptions) => string;
  /** Downloads a `.json` file. */
  exportJson: (options?: ExportOptions) => void;
  /** Builds an Excel (`.xlsx`) file in memory. */
  getXlsx: (options?: ExportOptions) => Promise<Blob>;
  /** Downloads an `.xlsx` file. */
  exportXlsx: (options?: ExportOptions) => Promise<void>;
  /** Builds a PDF in memory. Needs `jspdf` and `jspdf-autotable` (and `html2canvas` for header/footer elements). */
  getPdf: (options?: ExportOptions) => Promise<Blob>;
  /** Downloads a `.pdf` file. */
  exportPdf: (options?: ExportOptions) => Promise<void>;
  /**
   * Downloads every PDF layout of `exportable.pdf` (the array): `"files"` (default) one download per PDF, or `"zip"` all in one ZIP file.
   *     await api.current?.exportAllPdfs({ scope: "selected" }, "zip");
   */
  exportAllPdfs: (options?: ExportOptions, as?: "files" | "zip") => Promise<void>;
  /** Exports in the given format: the same as calling the method above for it. */
  exportAs: (format: ExportFormat, options?: ExportOptions) => Promise<void>;
  /**
   * The rows as the grid shows them now, as your own row objects: `"filtered"` (default) = every row matching the
   * search and filters in the current sort order, `"visible"` = the current page, `"selected"` = the selected rows.
   */
  getRows: (scope?: "filtered" | "visible" | "selected") => T[];
  /** The fields in the order the grid has them now (hidden columns included). */
  getColumnOrder: () => string[];
  /** Sets the column order. `null` goes back to the order of the `columns` array. Calls `onColumnOrderChange`. */
  setColumnOrder: (fields: string[] | null) => void;
  /** Undoes the last edit, paste, row add or row delete. Needs `undoRedo`. Returns false when there is nothing to undo. */
  undo: () => boolean;
  /** Does again what `undo` undid. */
  redo: () => boolean;
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Forgets the undo and redo history. */
  clearHistory: () => void;
  /**
   * Adds a row. `row` is merged over what `createRow` returns. It goes to the end unless `options.index` (a position in the data) or
   * `options.position: "start"` says otherwise. Returns the new row's id. Fires `onRowAdd` and `onRowsChange`.
   */
  addRow: (row?: Partial<T>, options?: { index?: number; position?: "start" | "end" }) => string | number | null;
  /**
   * Opens a chart window and returns its id. With no argument it charts the selected cells (their number columns are the
   * series, the first other column names the rows), else the number columns of the rows on screen.
   *     api.openChart({ type: "line", fields: ["maths", "english"], labelField: "name", rows: "filtered", title: "Marks" })
   */
  openChart: (request?: ChartRequest) => string;
  /** Closes a chart by id, or every chart when no id is given. */
  closeChart: (id?: string) => void;
  /** The charts that are open, as plain data you can save and give back with `setCharts`. */
  getCharts: () => ChartSpec[];
  /** Replaces the open charts (for example with ones you saved earlier). */
  setCharts: (charts: ChartSpec[]) => void;
  /** Deletes rows by id (default: the selected rows). Returns how many were deleted. Fires `onRowsDelete` and `onRowsChange`. */
  deleteRows: (ids?: (string | number)[]) => number;
  /** The state of the grid as plain data. Save it, and give it back to `setState` later. */
  getState: () => GridState;
  /** Applies a saved state. Only the parts you include change. */
  setState: (state: Partial<GridState>) => void;
  /** Goes back to the state described by the props: original order and groups, no resized or hidden columns, default sort, no filters, no search. */
  resetState: () => void;
  /** Opens a row's detail panel (needs `renderDetail`). */
  expandRow: (id: string | number) => void;
  collapseRow: (id: string | number) => void;
  /** Opens or closes every group (needs `groupBy`). */
  expandAllGroups: () => void;
  collapseAllGroups: () => void;
  /** Makes one column as wide as its widest content (what a double-click on its resize edge does). */
  autoSizeColumn: (field: string) => void;
  /** Makes every visible column as wide as its content. */
  autoSizeColumns: () => void;
  /** The group of every column now (`null` = not in a group). */
  getColumnGroups: () => Record<string, string | null>;
  /** Collapse / expand a master header by its `groupId` (hides / shows its columns with `hideWhenCollapsed`). */
  collapseColumnGroup: (groupId: string) => void;
  expandColumnGroup: (groupId: string) => void;
  /** The `groupId`s of the master headers that are collapsed now. */
  getCollapsedColumnGroups: () => string[];
  /** Take columns out of the grid, like "Delete column" in the header menu (the row data is not touched). `resetState()` brings them back. */
  deleteColumns: (fields: string[]) => void;
  /** Show columns that were hidden (the opposite of the column menu's hide). */
  showColumns: (fields: string[]) => void;
  /** Hide columns. */
  hideColumns: (fields: string[]) => void;
  /** Sets which group columns belong to. `null` goes back to the groups of the `columns` definition and the original order. */
  setColumnGroups: (groups: Record<string, string | null> | null) => void;
  getSelectedRows: () => T[];
  getSelectedRowIds: () => (string | number)[];
  /** Selects every selectable row that matches the search and filters. */
  selectAll: () => void;
  clearSelection: () => void;
  /** Runs the last query again (`serverSide` only). Use it after your data changed on the server. */
  refresh: () => void;
}

/**
 * Entrance / exit animations a row can use. Every name has an "in" version (a row appears) and an
 * "out" version (a row leaves).
 * `"fade"`, `"slide-up"`, `"slide-down"`, `"slide-left"`, `"slide-right"`, `"zoom"`, `"flip-x"`, `"flip-y"`,
 * `"rotate"`, `"skew"`, `"blur"`, `"bounce"` and `"none"`.
 */
export type RowAnimationName =
  | "fade"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "zoom"
  | "flip-x"
  | "flip-y"
  | "rotate"
  | "skew"
  | "blur"
  | "bounce"
  | "none";

/* -------------------------------------------------------------------------- */
/* Grid props                                                                 */
/* -------------------------------------------------------------------------- */

export type GridSlot =
  | "root"
  | "toolbar"
  | "search"
  | "scroll"
  | "table"
  | "thead"
  | "headerRow"
  | "headerCell"
  | "groupHeader"
  | "filterIndicator"
  | "filterPopup"
  | "filterInput"
  | "tbody"
  | "row"
  | "cell"
  | "editor"
  | "validationPopup"
  | "empty"
  | "summaryRow"
  | "summaryCell"
  | "footer"
  | "rowCount"
  | "pageInfo"
  | "pageSize"
  | "pagination"
  | "pageButton"
  | "checkbox"
  | "checkboxControl"
  | "checkboxIndicator"
  | "toolButton"
  | "exportMenu"
  | "sortIndicator"
  | "skeleton";

export interface DataGridProps<T = Record<string, any>> {
  /** The columns. An item can also be a column group (`{ headerName, children: [...] }`), which adds a master header above its children. */
  columns: Array<ColumnDef<T> | ColumnGroupDef<T>>;
  /**
   * The rows. Leave it `undefined` (or pass `null`) while your data is still on its way: the grid then shows the
   * loading skeleton. An empty array `[]` means "loaded, and there is nothing", which shows the empty message.
   */
  rows?: T[] | null;
  /**
   * Let the grid load the rows itself (client-side loading). It runs on mount, shows the skeleton while the
   * promise is pending, the rows when it resolves, the empty message when it resolves with `[]` and an error
   * with a Retry button when it rejects. Use `apiRef.current.reload()` to run it again, or change `loadRowsKey`.
   */
  loadRows?: () => Promise<T[]>;
  /**
   * When this changes, `loadRows` runs again. It can be one value, an array or a plain object holding several
   * (`[category, status]` or `{ category, status }`); they are compared by content, so an inline one is fine.
   */
  loadRowsKey?: unknown;

  /** Stable id for each row. Defaults to the row's index in `rows`. Row selection needs ids that do not change. */
  getRowId?: (row: T, index: number) => string | number;

  /* ---- editing ---- */

  /** Allow editing cells (double-click, Enter/F2, or just start typing). Default false. */
  editable?: boolean;
  /**
   * After Enter saves a cell, start editing the cell below (Shift+Enter: the cell above).
   * Tab and Shift+Tab move across the row. Default true.
   */
  enterMovesDown?: boolean;
  /** Fires after a cell edit is committed. */
  onCellEdit?: (event: CellEditEvent<T>) => void;
  /**
   * Fires when an edit is rejected (by `validate`, or because the text is not a valid number / date).
   * The grid already shows the message in a popup above the cell; use this to also show a toast or log it.
   */
  onValidationError?: (event: ValidationErrorEvent<T>) => void;
  /**
   * Draws the inside of the validation popup yourself (an icon, bold text, a link...). The popup keeps its position,
   * arrow and colours (style those with `--rg-validation-*`, the `validationPopup` slot or the column's `validationStyle`).
   * Example: `renderValidation={({ message }) => <b>⚠ {message}</b>}`.
   */
  renderValidation?: (info: { message: string; field: string; rowId: string | number; column: ColumnDef<T> }) => ReactNode;
  /** Fires with the full updated array after a cell edit. Handy for `setRows`. */
  onRowsChange?: (rows: T[]) => void;
  /**
   * Undo and redo for edits, pastes, row adds and row deletes: Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z (Cmd on a Mac) while a cell is focused.
   * `true` keeps the last 100 steps, a number sets how many. Default false. Give the grid `getRowId`: steps remember rows by id.
   * Undo and redo fire `onCellEdit` (with `source: "undo"` / `"redo"`), so what you save stays in step.
   */
  undoRedo?: boolean | number;
  /**
   * Select a block of cells: drag with the mouse, Shift+click, or Shift+Arrow keys (with `keyboardNavigation`). Ctrl+A selects all cells,
   * Esc clears the block. The block is tinted (`--rg-range-bg`) and the first cell you clicked keeps its ring. Default false.
   */
  cellSelection?: boolean;
  /** Fires when the block of selected cells changes (null when there is none). */
  onCellSelectionChange?: (e: CellRangeEvent<T> | null) => void;
  /**
   * Copy, cut and paste cells with Ctrl+C / Ctrl+X / Ctrl+V (Cmd on a Mac), as tab-separated text that Excel and Google Sheets understand.
   * It works on the selected block (needs `cellSelection`) or on the focused cell. Paste starts at the top-left selected cell, goes through
   * `validate`, skips cells that are not editable, and is ONE undo step. Pasting one value into a block fills the whole block.
   * Delete clears the selected cells. Default false.
   */
  clipboard?: boolean;
  /** Cells were copied or cut. */
  onCopyCells?: (e: CopyCellsEvent<T>) => void;
  /** Text was pasted into cells. `rejected` lists the cells `validate` refused, with the reason. */
  onPasteCells?: (e: PasteCellsEvent<T>) => void;
  /**
   * Makes every row openable: a chevron at the start of the row shows or hides the content this function returns, in a full-width
   * panel under the row. `renderDetail={({ row }) => <Notes row={row} />}`. Not available together with `virtualize`.
   */
  renderDetail?: (params: RowDetailParams<T>) => ReactNode;
  /** Ids of the rows that are open (controlled). Pass back what `onExpandedRowsChange` gives you. */
  expandedRowIds?: (string | number)[];
  /** Ids of the rows that start open (uncontrolled). */
  defaultExpandedRowIds?: (string | number)[];
  /** The open rows changed. */
  onExpandedRowsChange?: (ids: (string | number)[]) => void;
  /**
   * Group the rows by the value of this column's `field`: rows with the same value are put together under a header row with a chevron to
   * hide or show them. Sorting still works inside the groups. Grouping applies to the rows of the page that is shown. Not available with
   * `serverSide` or `virtualize`.
   */
  groupBy?: string;
  /** Your own content for a group header (default: the value in bold and the number of rows). */
  groupRenderer?: (group: GroupHeaderParams<T>) => ReactNode;
  /** Start with every group closed (default: open). */
  defaultGroupsCollapsed?: boolean;
  /** A group header was opened or closed. */
  onGroupToggle?: (e: { key: string; value: unknown; expanded: boolean }) => void;
  /**
   * Remembers the grid's state in the browser (localStorage) under this key and restores it on the next visit.
   * By default: column order, groups, widths, hidden columns, sort, filters and page size (see `stateParts`).
   * Give every grid that should remember its own state a different key: `stateKey="marks-sheet"`.
   * Restoring happens right after the first render, so with server rendering there is no mismatch.
   */
  stateKey?: string;
  /** Which parts of the state `stateKey` saves. Default: everything except `search`, `page` and `groupsOpen`. */
  stateParts?: (keyof GridState)[];
  /** Called (after a short pause) whenever any part of the state changed. Use it to save the state yourself, for example on a server. */
  onStateChange?: (state: GridState) => void;
  /**
   * A right-click menu on cells and column headers. Cells: Copy, Cut, Paste (with `clipboard`), Undo, Redo (with `undoRedo`),
   * Insert row above / below (when you pass `createRow`) and Delete row (when you pass `onRowsChange`, `onRowsDelete` or `createRow`). Headers: sort, hide the column, fit the
   * column to its content, reset the layout. Default false. Change the items with `contextMenuItems`.
   */
  contextMenu?: boolean;
  /**
   * Fill cells from other cells. Off by default. With `fill`:
   * - Ctrl+D (Cmd+D) copies the first row of the selected block down through the block. With one cell selected it copies the cell above.
   * - A small square (the fill handle) shows at the bottom right of the selected cell or block. Drag it down to copy the block into the
   *   rows you pass. If the block has several rows they repeat: 3 rows dragged over 7 rows give 1 2 3 1 2 3 1.
   * Cells that are not editable are skipped, `validate` still applies, and the whole fill is ONE undo step.
   * Each filled cell fires `onCellEdit` with `source: "fill"`.
   */
  fill?: boolean;
  /** Cells were filled. */
  onFill?: (e: FillEvent<T>) => void;
  /**
   * A summary row under the last row: totals, averages and so on, set per column with `footer`. Off by default.
   * `footerRow` (or `footerRow={{ label: "Total", scope: "page" }}`). The row stays at the bottom edge of a scrolling grid.
   */
  footerRow?: boolean | FooterRowOptions;

  /**
   * Settings every column starts with. A column's own setting wins. Example:
   * `defaultColumn={{ sortable: true, resizable: true, filterable: true, minWidth: 80, align: "center" }}`.
   * (Groups can add their own `defaults` for their children too.)
   */
  defaultColumn?: Partial<ColumnDef<T>>;

  /** How tooltips (the columns' `tooltip` / `headerTooltip` and the groups' `tooltip`) appear. A row animation name, or `"pop"` / `"grow"`. Default `"fade"`. */
  tooltipAnimation?: TooltipAnimation;
  /** Milliseconds the pointer rests on a cell or header before its tooltip shows. Default 400. Moving to a neighbour while one is open shows the next at once. */
  tooltipDelay?: number;
  /** Where tooltips open. `"auto"` (default): under the cell, or above it when there is no room. */
  tooltipPlacement?: "auto" | "top" | "bottom";

  /** The master headers (groups) that are collapsed, by `groupId` (controlled). Collapsing hides the children that have `hideWhenCollapsed`. */
  collapsedGroups?: string[];
  /** The groups to start collapsed (uncontrolled). Groups can also have `defaultCollapsed`. */
  defaultCollapsedGroups?: string[];
  /** A master header was collapsed or expanded (by a click on its name, the context menu or the api). */
  onGroupCollapse?: (e: { groupId: string; collapsed: boolean; collapsedGroups: string[] }) => void;
  /**
   * Which rows the header and master-header menu actions (Copy, Cut, Paste, Clear content) work on:
   * - `"page"` (default): the rows shown, this page. Every row when there is no pagination.
   * - `"filtered"`: every row that matches the search and filters, on all pages.
   * - `"all"`: every row, ignoring the search and filters.
   * (With `serverSide` only the rows loaded are known, so `"filtered"` and `"all"` mean those.)
   * Example: `headerActionScope="filtered"`.
   */
  headerActionScope?: "page" | "filtered" | "all";
  /**
   * Chart popups: switch types, drag, resize, edit titles and labels on the chart, drop columns onto it, copy or download it as an image.
   * `true` for the defaults, or an object ({@link ChartOptions}). Opens from the right-click menu ("Chart…"), `api.openChart()`
   * or a toolbar button (`toolbarButton: true`). Default off.
   */
  chart?: boolean | ChartOptions;
  /** Called when a chart is opened, closed or changed, with all open charts as plain data (save them to reopen later with `apiRef.setCharts`). */
  onChartChange?: (charts: ChartSpec[]) => void;
  /** Columns were deleted with the "Delete column" item of the header menu. Their data is not touched: remove them from your `columns` if they should stay gone. */
  onColumnsDelete?: (fields: string[]) => void;
  /**
   * Edit the menu: gets where the click happened and the built-in items, returns the items to show. Add your own, remove or reorder:
   * `contextMenuItems={(ctx, items) => [...items, { id: "mine", label: "Open", onClick: () => open(ctx.row) }]}`.
   */
  contextMenuItems?: (ctx: ContextMenuContext<T>, defaults: ContextMenuItem[]) => ContextMenuItem[];
  /** Makes the blank row for `addRow()` and the "Insert row" menu items. Without it those menu items are not shown. */
  createRow?: () => Partial<T>;
  /** A row was added (`addRow`, the context menu, or undo / redo of a delete). */
  onRowAdd?: (e: RowAddEvent<T>) => void;
  /** Rows were deleted (`deleteRows`, the context menu, or undo / redo of an add). */
  onRowsDelete?: (e: RowsDeleteEvent<T>) => void;

  /* ---- row selection (off by default) ---- */

  /**
   * Adds a checkbox column for selecting rows. `true` or `"multiple"` allows many rows (with a
   * select-all header and Shift+click ranges), `"single"` allows one. Default false.
   */
  rowSelection?: boolean | "single" | "multiple";
  /** Controlled selection: the ids of the selected rows. Pair it with `onSelectionChange`. */
  selectedRowIds?: (string | number)[];
  /** Initial selection when you do not control it. */
  defaultSelectedRowIds?: (string | number)[];
  /** Fires whenever the selection changes. */
  onSelectionChange?: (selection: RowSelection<T>) => void;
  /** Return false for rows that must not be selected (their checkbox is disabled). */
  isRowSelectable?: (row: T) => boolean;

  /* ---- sorting (each column opts in with `sortable: true`) ---- */

  /** Controlled sort. Pair it with `onSortChange`. */
  sort?: SortModel[];
  /** Initial sort when you do not control it. */
  defaultSort?: SortModel | SortModel[] | null;
  /** Fires with the new sort list (empty when no column is sorted). */
  onSortChange?: (sort: SortModel[]) => void;
  /**
   * Fires after the rows on screen change because of a sort, filter, search, page or data change, with the rows
   * themselves (your own objects) and the settings behind them. Also fires once when the grid first shows data,
   * and never while the loading skeleton is shown. Not called in `serverSide` mode for sort/filter changes the
   * server has not answered yet (the rows are whatever you pass).
   */
  onViewChange?: (view: GridView<T>) => void;
  /** Hold Shift while clicking headers to sort by several columns. Default false. */
  multiSort?: boolean;

  /* ---- search (the box only shows when `searchable` is true) ---- */

  /** Show the global search box. Default false. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Controlled search text. Pair it with `onSearchChange`. */
  search?: string;
  onSearchChange?: (search: string) => void;

  /* ---- filters (columns opt in with `filterable: true`) ---- */

  /** Controlled filters, by field. Pair it with `onFiltersChange`. */
  filters?: Record<string, FilterValue>;
  onFiltersChange?: (filters: Record<string, FilterValue>) => void;

  /* ---- pagination (the bar and the page information only show when `pagination` is true) ---- */

  /** Split rows into pages and show the row count and page controls. Default false. */
  pagination?: boolean;
  /** Where the row count and page controls go: "bottom" (default), "top" or "both". */
  /**
   * Set to `false` to remove the toolbar row completely (search box, Columns button, Export button,
   * selected count and your `toolbar` content), even if those features are switched on. The features
   * still work: drive them yourself with `search`, `apiRef.exportCsv()` and so on. Default `true`
   * (the toolbar is drawn only when one of those features is used).
   */
  showToolbar?: boolean;
  /**
   * Set to `false` to remove the footer completely (row count, page-size menu and page buttons), even
   * when `pagination` is on. Rows are still split into pages, so control the page yourself with
   * `page` / `onPageChange`. Default `true` (the footer is drawn when `pagination` is on).
   */
  showFooter?: boolean;
  paginationPosition?: PaginationPosition;
  /** Initial rows per page. */
  pageSize?: number;
  pageSizeOptions?: number[];
  /** Controlled page (zero-based). Pair it with `onPageChange`. */
  page?: number;
  onPageChange?: (page: number) => void;
  /** Fires when the user picks another page size. */
  onPageSizeChange?: (pageSize: number) => void;

  /* ---- server-side mode ---- */

  /**
   * Let your server sort, filter, search and page. The grid then shows `rows` as they are (the
   * current page) and calls `onQueryChange` whenever the query changes. Default false.
   */
  serverSide?: boolean;
  /** Total number of rows on the server, for the page count. Needed with `serverSide` and `pagination`. */
  rowCount?: number;
  /**
   * Called on mount and whenever the query changes (`serverSide` only). If it returns a promise,
   * the grid shows the loading state until the promise settles and shows an error with a Retry
   * button if it rejects. Update your `rows` (and `rowCount`) before the promise resolves.
   */
  onQueryChange?: (query: GridQuery) => void | Promise<unknown>;
  /** Wait this long (ms) after the last keystroke in the search box before querying. Default 250. */
  queryDebounce?: number;
  /**
   * Default for every column's filter: milliseconds to wait after the last keystroke before a typed
   * filter is applied. A column can override it with its own `filterDebounce`. Default 300.
   */
  filterDebounce?: number;

  /* ---- loading, skeleton and errors ---- */

  /**
   * Force the loading state on or off. When you leave it out, the loading state follows the promise
   * returned by `onQueryChange`.
   */
  loading?: boolean;
  /** How many placeholder rows to draw while loading. Default: the page size (at most 20), or 5 without pagination. */
  loadingRows?: number;
  /** A component that draws one placeholder row's content. Without it each cell gets a shimmering bar. */
  skeletonRow?: ComponentType<SkeletonRowProps<T>>;
  /** Shown (with a Retry button) when the promise from `onQueryChange` rejects. */
  errorMessage?: ReactNode;

  /* ---- columns: visibility, keyboard ---- */

  /** Show a "Columns" button that lets users show and hide columns. Default false. */
  columnMenu?: boolean;
  /** Fires with the fields that are hidden now. */
  onColumnVisibilityChange?: (hiddenFields: string[]) => void;
  /**
   * Let users drag a header to a new position (mouse or pen). A bar shows where the column will land, and the column
   * stays inside its group: pinned-left, normal or pinned-right. With the keyboard, focus a header and press Alt+Shift+Left / Right.
   * Lock single columns with `reorderable: false`. Default false.
   */
  reorderableColumns?: boolean;
  /**
   * Columns slide to their new places when they are moved (a drag, the keyboard or `setColumnOrder`).
   * `true` = 220ms (default), a number = that many milliseconds, `false` = no animation.
   * It is skipped for users who asked their system for reduced motion.
   */
  columnMoveAnimation?: boolean | number;
  /** Controlled column order: the fields in the order they should appear. Fields not listed keep their own place. Pass back what `onColumnOrderChange` gives you. */
  columnOrder?: string[];
  /** The column order to start with (uncontrolled), for example one you saved earlier. */
  defaultColumnOrder?: string[];
  /** Fires after a column was moved, with every field (hidden ones too) in the new order. Save it to restore the order later. */
  onColumnOrderChange?: (fields: string[]) => void;
  /**
   * Controlled group of every column: `{ field: groupId | null }`. Lets you save and restore which column sits in which group.
   * Fields not listed keep the group from the `columns` definition. Pass back what `onColumnGroupsChange` gives you.
   */
  columnGroups?: Record<string, string | null>;
  /** The groups to start with (uncontrolled), for example ones you saved earlier. */
  defaultColumnGroups?: Record<string, string | null>;
  /** Fires after a drag changed which group a column is in, with the group of every column. */
  onColumnGroupsChange?: (groups: Record<string, string | null>) => void;
  /** A column or a group header started to move (the pointer moved a few pixels with the button down). */
  onColumnDragStart?: (e: ColumnDragEvent) => void;
  /** A column or group header was dropped (`cancelled: false`) or the drag was cancelled with Esc (`cancelled: true`). */
  onColumnDragEnd?: (e: ColumnDragEndEvent) => void;
  /**
   * Let users drag rows to a new position with the handle at the start of each row. Rows make room for the dragged row
   * as it passes them. It needs the rows in their own order: it is switched off while a sort is active or with `serverSide`.
   * Default false.
   */
  reorderableRows?: boolean;
  /** A row was dropped at a new place. `e.rows` holds all rows in the new order. */
  onRowMove?: (e: RowMoveEvent<T>) => void;
  /** A row started to move. */
  onRowDragStart?: (e: RowDragEvent<T>) => void;
  /** A row drag ended: dropped or cancelled. */
  onRowDragEnd?: (e: RowDragEndEvent<T>) => void;
  /** Rows slide to make room while a row is dragged. `true` = 180ms (default), a number = milliseconds, `false` = no sliding. */
  rowMoveAnimation?: boolean | number;
  /**
   * Arrow keys, Home/End and Page Up/Down move between cells. Default false.
   * With it on, the selected cell (a click, Tab or the arrow keys) is shown with a ring. Without it the grid draws no ring.
   * Without it a click still selects the cell (typing and Enter work); to see a ring anyway, set `--rg-active-cell-ring` to a colour.
   */
  keyboardNavigation?: boolean;

  /* ---- big data ---- */

  /**
   * Render only the rows that are on screen, so tens of thousands of rows stay smooth. Needs a fixed
   * `rowHeight`, and the grid scrolls inside `maxHeight` (400 when you set none). Default false.
   */
  virtualize?: boolean;
  /** Row height in pixels when `virtualize` is on. Rows must fit it. Default 40. */
  rowHeight?: number;
  /** Extra rows rendered above and below the visible ones when `virtualize` is on. Default 6. */
  overscan?: number;

  /* ---- export and imperative API ---- */

  /**
   * Show an export button in the toolbar. `true` gives "Export CSV". Pass an object to set the file name,
   * scope and so on, and `formats: ["csv", "xlsx", "json", "pdf"]` to offer more formats in an "Export" menu. Default false.
   */
  exportable?: boolean | ExportOptions;
  /** Called when an export fails (for example `jspdf` is not installed). Without it the error is logged to the console. */
  onExportError?: (error: Error, format: ExportFormat) => void;
  /** Pass a ref to call methods such as `exportCsv()` or `getSelectedRows()` from outside. */
  apiRef?: MutableRefObject<DataGridApi<T> | null>;

  /* ---- look ---- */

  onRowClick?: (row: T, rowIndex: number) => void;
  /** Extra content on the right side of the toolbar. */
  toolbar?: ReactNode;
  emptyMessage?: ReactNode;
  /**
   * A component drawn instead of the `emptyMessage` text when there are no rows to show. It receives
   * `{ reason, search, filters, columns, clearAll }`, so it can say "nothing matches" and offer a button
   * that clears the filters. Define it outside render so it keeps its identity.
   */
  emptyComponent?: ComponentType<EmptyStateProps<T>>;
  /**
   * The arrow shown in sortable headers. `"default"` (the little ▲ ▼ ↕ text arrows), `"arrow"` (a smooth
   * arrow that turns around when the sort changes), or your own component, which receives
   * `{ column, direction, priority }`. A column can override it with its own `sortIndicator`.
   */
  sortIndicator?: SortIndicatorSetting<T>;
  /**
   * Turn the default ▲ and your own indicator smoothly (half a turn) when the sort direction changes.
   * Default true. Does not affect `sortIndicator="arrow"`, which already turns itself. Set false if your
   * own component animates by itself, so it is not turned twice.
   */
  sortIndicatorRotate?: boolean;
  /** Alternate row shading. Default false. */
  striped?: boolean;
  /** Two colours for the alternating rows, for example `["#ffffff", "#f1f5f9"]`. Implies `striped`. */
  stripeColors?: [string, string];
  /** Checkbox style for `type: "boolean"` columns and the selection column: "button", "tick" or "native" (default). */
  checkboxVariant?: CheckboxVariant;
  /**
   * Rows animate when they come and go. Default true. Respects "reduce motion".
   * Rows are matched by `getRowId`: a row that stays on screen is left alone while new rows animate in
   * and are added to the list, and a row that goes away animates out where it was.
   */
  animateRows?: boolean;
  /**
   * Which animation rows use: one name for both directions (`"zoom"`), or `{ enter, exit }` to mix
   * (`{ enter: "slide-right", exit: "fade" }`). See {@link RowAnimationName}. Default `"slide-up"`.
   */
  rowAnimation?: RowAnimationName | { enter?: RowAnimationName; exit?: RowAnimationName };
  /** Length of the enter animation in milliseconds (exit takes 80% of it). Default 380. */
  rowAnimationDuration?: number;
  /** Delay between rows that appear together, in milliseconds. Use 0 to start all at once. Default 28. */
  rowAnimationStagger?: number;
  /**
   * Your own CSS class (or function) for the animation of a row that leaves, like `rowAnimationClassName`
   * is for rows that arrive. The class should set `animation` and keep the final state (`forwards`).
   */
  rowExitAnimationClassName?: string | ((row: T, rowIndex: number) => string);
  /**
   * Your own CSS class (or a function returning one) for the entrance animation of every row. It
   * replaces the built-in slide-up. The class should set `animation`. Each row also has the CSS
   * variable `--rg-i` (its position, 0 to 24) so you can stagger rows:
   * `.fade-in { animation: fade 0.4s both; animation-delay: calc(var(--rg-i) * 40ms); }`.
   * Does nothing when `animateRows` is false or `virtualize` is on.
   */
  rowAnimationClassName?: string | ((row: T, rowIndex: number) => string);
  /**
   * Name of a theme. Nothing changes unless you pass one: "ocean", "midnight", "sunset", "forest",
   * "lavender", "coffee", "graphite" or "aurora", or the name of your own `[data-rg-theme="..."]` CSS.
   */
  theme?: GridTheme | (string & {});
  /** Makes the body scroll with a sticky header, e.g. 400 or "60vh". */
  maxHeight?: number | string;
  /**
   * Keep the toolbar at the top of the browser window while the PAGE scrolls past a tall grid.
   * Optional (default false). Not needed with `maxHeight` (the toolbar already stays put there).
   */
  stickyToolbar?: boolean;
  /** Keep the column headers at the top of the browser window while the PAGE scrolls (under the toolbar when it is sticky too). Default false. */
  stickyHeader?: boolean;
  /**
   * Space kept free above the sticky parts, for a fixed bar of your own, e.g. 64 or "4rem". Default 0.
   * Page-scroll sticky mode lets the table grow to its full height, so a table wider than the page
   * overflows instead of getting its own horizontal scroll bar; give columns widths that fit.
   */
  stickyOffset?: number | string;
  /**
   * The scroll bars inside the grid. "thin" (default) is a slim bar, "auto" the browser's normal one,
   * "hidden" shows none (scrolling still works) and "custom" adds no scroll bar style at all so
   * your own CSS (`::-webkit-scrollbar`, ...) on `classNames.scroll` applies. The colours of "thin"
   * come from `--rg-scrollbar-thumb` and `--rg-scrollbar-track`.
   */
  scrollbar?: "thin" | "auto" | "hidden" | "custom";

  /** Tailwind or any CSS classes for the root element. */
  className?: string;
  /** Inline styles for the root element. */
  style?: CSSProperties;
  /** Classes per part of the grid. */
  classNames?: Partial<Record<GridSlot, string>>;
  /** Inline styles per part of the grid. */
  styles?: Partial<Record<GridSlot, CSSProperties>>;
  rowClassName?: string | ((row: T, rowIndex: number) => string);
  rowStyle?: CSSProperties | ((row: T, rowIndex: number) => CSSProperties);
}
