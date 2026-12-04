# react-gridix

A React `DataGrid` with row selection, server-side mode, typed per-column filters, date columns, in-cell editing, resizing and pinning, virtualization, export to CSV / Excel / JSON / PDF, 12 row animations, filter comparisons and 8 themes, plus the `Checkbox` it uses.

**Contents**

1. [Overview](#1-overview)
2. [Installation](#2-installation)
3. [Quick start](#3-quick-start)
4. [Theming](#4-theming)
5. [Checkbox](#5-checkbox)
6. [DataGrid](#6-datagrid)
7. [Demos](#7-demos)
8. [Development and building](#8-development-and-building)
9. [Troubleshooting](#9-troubleshooting)
10. [Migrating from the earlier version](#10-migrating-from-the-earlier-version)

---

## 1. Overview

| Component | Purpose |
| --- | --- |
| `DataGrid` | Data table with per-column sorting, search, typed per-column filters, pagination, in-cell editing, date columns, row selection, server-side mode, loading skeletons, resize / pin / hide, keyboard navigation, CSV export, virtualization, nested fields, striping, themes and custom column components |
| `Checkbox` | Checkbox in three looks (button with a span, tick, native), toggles with one click. The grid uses it for boolean columns and row selection, and you can use it on its own |

**Everything extra is opt-in.** A bare `<DataGrid columns={...} rows={...} />` is a plain read-only table. Sorting, the search box, page info, selection, resizing and the rest only appear when you switch them on:

| Feature | How you switch it on | Default |
| --- | --- | --- |
| Sorting | `sortable: true` **on a column** | off |
| Multi-column sort | `multiSort` on the grid | off |
| Global search box | `searchable` | off |
| Pagination bar (row count, page controls) | `pagination` | off |
| Column filter | `filterable: true` on a column | off |
| Editing | `editable` | off |
| Row selection | `rowSelection` | off |
| Server-side mode | `serverSide` | off |
| Resize / pin | `resizable: true` / `pinned` on a column | off |
| Show / hide columns button | `columnMenu` | off |
| Arrow-key navigation | `keyboardNavigation` | off |
| CSV export button | `exportable` | off |
| Virtualization | `virtualize` | off |
| Theme | `theme` | none (plain look) |

Everything is written in TypeScript, ships its own type definitions, and uses plain CSS (no CSS-in-JS runtime). The grid is 100% of its container's width by default. Columns can be moved by dragging their headers when `reorderableColumns` is on.

---

## 2. Installation

**Requirements:** React 18 or newer and `react-dom`.

```bash
npm install react-gridix
```

The stylesheet is included in the package's `style.css`. Import it once, near the root of your app:

```tsx
import "react-gridix/style.css";
```

The library does not inject CSS by itself. If the grid looks unstyled, this import is missing.

**Optional: PDF export.** CSV, Excel (`.xlsx`) and JSON export need nothing extra. PDF export uses three small libraries. The grid does **not** import them (so your app builds and runs without them); you install them and hand them over, ideally through a function that imports them only when someone exports a PDF:

```bash
npm install jspdf jspdf-autotable        # the PDF itself and its table
npm install html2canvas                  # only if the PDF header / footer is a React element (it is drawn to a picture)
```

```tsx
<DataGrid
  exportable={{
    formats: ["csv", "pdf"],
    pdf: {
      libraries: async () => ({
        jsPDF: (await import("jspdf")).jsPDF,
        autoTable: (await import("jspdf-autotable")).default,
        html2canvas: (await import("html2canvas")).default,   // only for a header / footer element
      }),
    },
  }}
/>
```

Without `libraries`, or if an import fails, a PDF export reports an error that says what to install (see `onExportError`) and everything else keeps working.

---

## 3. Quick start

A read-only table, the smallest possible grid:

```tsx
import { DataGrid, type ColumnDef } from "react-gridix";
import "react-gridix/style.css";

interface Person { id: number; name: string; city: string }

const columns: ColumnDef<Person>[] = [
  { field: "id", headerName: "ID" },
  { field: "name", headerName: "Name" },
  { field: "city", headerName: "City" },
];

const rows: Person[] = [
  { id: 1, name: "Amina", city: "Kampala" },
  { id: 2, name: "Brian", city: "Nairobi" },
];

export default function App() {
  return <DataGrid columns={columns} rows={rows} />;
}
```

The same grid with the common features switched on:

```tsx
import { useState } from "react";
import { DataGrid, type ColumnDef } from "react-gridix";
import "react-gridix/style.css";

interface Person {
  id: number;
  name: string;
  joined: string; // "2026-03-14"
  contact: { email: string };
}

const columns: ColumnDef<Person>[] = [
  { field: "id", headerName: "ID", type: "number", editable: false, sortable: true },
  { field: "name", headerName: "Name", sortable: true, filterable: true },
  { field: "joined", headerName: "Joined", type: "date", sortable: true, filterable: true },
  { field: "contact.email", headerName: "Email" },
];

export default function App() {
  const [rows, setRows] = useState<Person[]>([
    { id: 1, name: "Amina", joined: "2026-03-14", contact: { email: "amina@example.com" } },
    { id: 2, name: "Brian", joined: "2025-11-02", contact: { email: "brian@example.com" } },
  ]);

  return (
    <DataGrid
      columns={columns}
      rows={rows}
      getRowId={(r) => r.id}
      editable
      onRowsChange={setRows}
      searchable          // search box
      pagination          // row count and page controls
      rowSelection        // checkbox column
      theme="ocean"
    />
  );
}
```

---

## 4. Theming

### 4.1 Built-in themes

Pass a theme name to the grid. **Without a `theme` prop nothing changes**: the grid keeps its plain default look.

```tsx
<DataGrid theme="midnight" ... />
```

| Theme | Look |
| --- | --- |
| `"ocean"` | Light, cool blues, blue gradient header, soft shadow |
| `"midnight"` | Dark slate, indigo accent, dark popups and inputs |
| `"sunset"` | Warm cream, burnt-orange-to-raspberry gradient header, serif font, rounded corners |
| `"forest"` | Calm greens, solid dark-green header, sharper corners |
| `"lavender"` | Light purple, deep violet gradient header, rounded corners |
| `"coffee"` | Warm browns and cream, serif font, rich brown header |
| `"graphite"` | Dark neutral grey with a teal accent, flat and sharp |
| `"aurora"` | Deep night blue with an emerald-to-blue-to-violet gradient header and a soft glow |

A theme is only a set of CSS variables on `[data-rg-theme="name"]`, written with `:where()` (zero specificity). So you can still override any variable or any class on top of a theme. Popups (the filter popup, the column menu) are drawn in `document.body`, and the grid copies the theme attribute onto them, so they follow the theme too.

**Switching themes at run time** is just a state change:

```tsx
const [theme, setTheme] = useState<GridTheme>("ocean");

<select value={theme} onChange={(e) => setTheme(e.target.value as GridTheme)}>
  {["ocean", "midnight", "sunset", "forest", "lavender", "coffee", "graphite", "aurora"].map((t) => (
    <option key={t}>{t}</option>
  ))}
</select>
<DataGrid theme={theme} ... />
```

**Following the system dark mode.** Choose the theme from a media query:

```tsx
const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
<DataGrid theme={dark ? "graphite" : "lavender"} ... />
```

**Tweaking a built-in theme.** Because themes have zero specificity, any variable or rule you write wins over them:

```css
/* make the aurora header a single colour */
[data-rg-theme="aurora"] { --rg-header-bg: #0f766e; }
```

**Making your own theme.** Any other string works as a theme name. Define the variables you want:

```css
[data-rg-theme="brand"] {
  --rg-header-bg: #7c3aed;
  --rg-header-text: #fff;
  --rg-row-hover: #f5f3ff;
  --rg-selected-bg: #ede9fe;     /* selected rows */
  --rg-primary: #7c3aed;
}
```

```tsx
<DataGrid theme="brand" ... />
```

A dark custom theme should also set the colours that the light defaults assume, for example `--rg-surface`, `--rg-text`, `--rg-border`, `--rg-pinned-bg`, `--rg-skeleton-a` and `--rg-skeleton-b`. Copy the `graphite` block in `themes.css` as a starting point.

### 4.2 CSS variables

Every variable is optional and is read with a fallback, so nothing is declared on the grid itself. Set them on `:root`, on any parent element, in your own theme, or in the grid's `style`.

| Variable | Default | Used for |
| --- | --- | --- |
| `--rg-font` | system UI stack | Font family |
| `--rg-text` | `#111827` | Main text |
| `--rg-muted` | `#6b7280` | Secondary text, empty state |
| `--rg-border` | `#d1d5db` | Borders |
| `--rg-surface` | `#ffffff` | Background of the grid, inputs, buttons |
| `--rg-bg-subtle` | `#f3f4f6` | Header and footer background |
| `--rg-primary` | `#4f46e5` | Focus rings, active editor border |
| `--rg-danger` | `#dc2626` | Invalid editor border |
| `--rg-invalid-bg` | `#fef2f2` | Invalid editor background |
| `--rg-grid-bg` | `--rg-surface` | Grid background |
| `--rg-grid-radius` | `10px` | Grid corner radius |
| `--rg-grid-shadow` | `none` | Grid shadow |
| `--rg-toolbar-bg` | `transparent` | Toolbar background |
| `--rg-input-bg`, `--rg-input-border`, `--rg-input-text` | surface, border, inherit | Search box, filter inputs, editor, page controls |
| `--rg-header-bg` | `--rg-bg-subtle` | Header background. Any CSS background, so gradients work |
| `--rg-header-text` | inherit | Header text colour |
| `--rg-header-hover-bg` | `rgba(0,0,0,.06)` | Header hover |
| `--rg-header-border` | `--rg-border` | Line under the header |
| `--rg-cell-border` | `#eef0f3` | Lines between rows |
| `--rg-row-hover` | `#f3f4f6` | Row hover |
| `--rg-selected-bg` | `#eef2ff` | Background of selected rows |
| `--rg-on-primary` | `#ffffff` | Text colour on top of `--rg-primary` (the selected day in the calendar). Dark themes set a dark colour |
| `--rg-pinned-bg` | `--rg-grid-bg` | Opaque background behind pinned body cells (so scrolled cells do not show through) |
| `--rg-pinned-header-bg` | `--rg-bg-subtle` | Opaque background behind pinned header cells |
| `--rg-skeleton-a`, `--rg-skeleton-b` | `#e5e7eb`, `#f3f4f6` | The two colours of the shimmering loading bars |
| `--rg-stripe-a`, `--rg-stripe-b` | `transparent`, `#fafafa` | Alternating row colours (see [stripes](#striped-rows)) |
| `--rg-footer-bg`, `--rg-footer-text` | subtle, muted | Pagination bar |
| `--rg-btn-hover` | `#e5e7eb` | Page button, toolbar button and Clear button hover |
| `--rg-filter-active` | `--rg-primary` | Filter dot colour while a filter is set |
| `--rg-filter-glow` | `rgba(79,70,229,.25)` | Ring around an active filter dot |
| `--rg-popup-bg`, `--rg-popup-text`, `--rg-popup-border` | white, dark, grey | Filter popup and column menu |
| `--rg-popup-radius`, `--rg-popup-shadow` | `10px`, soft shadow | Popup shape |
| `--rg-row-duration` | `0.38s` | Row entrance animation length |
| `--rg-row-stagger` | `28ms` | Extra delay per row in the entrance animation |
| `--rg-checkbox-size` | `17px` | Checkbox width and height |
| `--rg-checkbox-border-width` | `1px` | Checkbox border width |
| `--rg-checkbox-radius` | `0` | Checkbox corner radius (square by default). The inner mark of the `"button"` variant is rounded half as much. The sunset and lavender themes use `2px` |
| `--rg-checkbox-color` | `#4f46e5` | Checked colour (also the focus ring and the native accent) |
| `--rg-checkbox-border` | `#9ca3af` | Border colour of an unchecked `"button"` / `"tick"` checkbox |
| `--rg-checkbox-bg` | `#ffffff` | Background of an unchecked `"button"` / `"tick"` checkbox |
| `--rg-checkbox-tick` | `#ffffff` | Colour of the tick, and of a custom character in the `"tick"` variant |

```css
:root {
  --rg-primary: #0d9488;
  --rg-row-hover: #f0fdfa;
  --rg-selected-bg: #ccfbf1;
}
```

Scoped to one grid through its `style` prop:

```tsx
<DataGrid style={{ "--rg-header-bg": "#0f172a", "--rg-header-text": "#fff" } as React.CSSProperties} ... />
```

---

## 5. Checkbox

A checkbox in three looks. Every variant toggles with **one click** (or the Space key when it has focus), and clicking the label text toggles it too.

```tsx
<Checkbox variant="button" checked={a} onChange={setA} label="Button + span" />
<Checkbox variant="tick" checked={b} onChange={setB} label="Tick" />
<Checkbox variant="native" checked={c} onChange={setC} label="Native" />
```

| Variant | What it is |
| --- | --- |
| `"button"` | A `<button role="checkbox">` drawn as a box, with a `<span>` inside that is hidden when unchecked and shown when checked |
| `"tick"` | The same button, but the box fills with the checked colour and the span holds a tick icon |
| `"native"` | The browser's own `<input type="checkbox">` |

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `checked` | `boolean` | required | Current value (controlled) |
| `indeterminate` | `boolean` | `false` | Shows the mixed ("some selected") state: a dash instead of a tick. Use it with `checked={false}`. A click then calls `onChange(true)` |
| `onChange` | `(checked: boolean) => void` | required | Called once per toggle with the new value |
| `variant` | `"button" \| "tick" \| "native"` | `"native"` | Which look to use |
| `disabled` | `boolean` | `false` | Disables the checkbox and dims it |
| `label` | `ReactNode` | | Text next to the box. Clicking it toggles the checkbox. An empty string, `null` or `false` renders no label |
| `aria-label` | `string` | | Accessible name when there is no visible `label` |
| `id` | `string` | | `id` of the control |
| `name` | `string` | | `name` of the input (`"native"` variant only) |
| `indicator` | `ReactNode` | | A custom character or icon drawn inside the `"button"` and `"tick"` variants when checked, for example `"★"` |
| `className` | `string` | | Classes for the root element (same as `classNames.root`) |
| `style` | `CSSProperties` | | Inline styles for the root element (same as `styles.root`) |
| `classNames` | `Partial<Record<CheckboxSlot, string>>` | | Classes per part |
| `styles` | `Partial<Record<CheckboxSlot, CSSProperties>>` | | Inline styles per part |

**Parts (`CheckboxSlot`):** `root` (the wrapping `<label>`), `control` (the `<button>` or `<input>`), `indicator` (the span inside, button variants only) and `label` (the text).

**Customising the look from outside**

1. **Classes and inline styles per part**, including Tailwind:

   ```tsx
   <Checkbox
     variant="tick"
     checked={on}
     onChange={setOn}
     classNames={{ control: "rounded-full border-emerald-500 aria-checked:bg-emerald-500" }}
     styles={{ root: { gap: 12 } }}
   />
   ```

   (`aria-checked:` works for the `"button"` and `"tick"` variants. The native input has no `aria-checked`, so use the `--rg-checkbox-color` variable for it.)
2. **CSS variables**: `--rg-checkbox-size`, `--rg-checkbox-border-width`, `--rg-checkbox-radius`, `--rg-checkbox-color`, `--rg-checkbox-border`, `--rg-checkbox-bg` and `--rg-checkbox-tick` (see [Theming](#42-css-variables)). Set them anywhere above the checkbox:

   ```tsx
   <Checkbox styles={{ root: { "--rg-checkbox-color": "#dc2626" } as CSSProperties }} ... />
   ```
3. **A custom character**, for example `indicator="★"` (any text, emoji or React node). It shows when the box is checked, in the `"button"` and `"tick"` variants. The default fill is dropped; the character is sized to the box (70% of `--rg-checkbox-size`) and coloured with `--rg-checkbox-color` in the button variant and `--rg-checkbox-tick` in the tick variant. Restyle it through `classNames.indicator` / `styles.indicator`.
4. **Plain CSS** with these stable classes: `.rg-checkbox`, `.rg-checkbox--button`, `.rg-checkbox--tick`, `.rg-checkbox--native`, `.rg-checkbox--checked`, `.rg-checkbox--indeterminate`, `.rg-checkbox--disabled`, `.rg-checkbox__control`, `.rg-checkbox__indicator`, `.rg-checkbox__indicator--custom` and `.rg-checkbox__label`. State is also exposed as `data-state="checked"`, `"unchecked"` or `"indeterminate"` and, on the button variants, `aria-checked` (`"true"`, `"false"` or `"mixed"`).

**Defaults:** a 1px border and square corners (`--rg-checkbox-border-width: 1px`, `--rg-checkbox-radius: 0`). Round them with `--rg-checkbox-radius: 999px` or a Tailwind `rounded-*` class on `classNames.control`.

The checkbox CSS is written with `:where()` (zero specificity), so any class you add wins without `!important`.

**Accessibility:** the button variants have `role="checkbox"` and `aria-checked`, and the native variant is a real checkbox. When you don't pass a `label`, pass an `aria-label`.

---

---

## 6. DataGrid

### 6.1 Concepts

```tsx
<DataGrid columns={columns} rows={rows} />
```

- **`rows`** is an array of plain objects.
- **`columns`** is an array of column definitions. Each one names a `field` (a key of the row object) and describes how to show, sort, filter and edit it.
- **Row ids.** Pass `getRowId` when your rows have a stable id. Without it the grid uses each row's index in `rows`, which is fine for static data. Selection, server mode and virtualization all work best with real ids.
- **`rowIndex`** in callbacks and params is always the row's index in your original `rows` array, not its position on screen.
- **The grid keeps its own copy of the rows** so edits appear immediately. It re-syncs whenever the `rows` prop changes identity. See [section 6.9](#69-editing).
- **Controlled or uncontrolled.** Search, filters, sort, page and selection each work two ways. Leave the prop out and the grid keeps the state itself (optionally starting from a `default…` value). Pass the prop together with its `on…Change` callback and you own the state. See [6.14](#614-controlled-state).
- **Opt-in everywhere.** Features are off until you switch them on (see the table in the [overview](#1-overview)).

The grid is generic: `DataGrid<T>` infers `T` from `rows`, and `ColumnDef<T>` checks that each `field` is a real key of `T` or a dot path into a nested object (see [nested fields](#612-nested-fields)).

### 6.2 DataGrid props

**Data and editing**

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `columns` | `ColumnDef<T>[]` | required | Column definitions |
| `rows` | `T[] \| null` | | Data. In `serverSide` mode: the current page. `undefined` / `null` = not loaded yet (skeleton); `[]` = loaded and empty. See [6.33](#633-client-side-loading-skeleton-empty-data) |
| `loadRows` | `() => Promise<T[]>` | | The grid loads the rows itself: skeleton, rows, empty message or error with Retry. See [6.33](#633-client-side-loading-skeleton-empty-data) |
| `loadRowsKey` | `unknown` | | Runs `loadRows` again when this changes (a value, an array or an object, compared by content) |
| `getRowId` | `(row, index) => string \| number` | row index | Stable id for each row |
| `editable` | `boolean` | `false` | Allow editing cells. Columns can override this |
| `enterMovesDown` | `boolean` | `true` | After Enter saves a cell, edit the cell below |
| `onCellEdit` | `(event: CellEditEvent<T>) => void` | | Called after a cell edit is saved |
| `onValidationError` | `(event: ValidationErrorEvent<T>) => void` | | Called when an edit is rejected (by `validate`, or because the text is not a valid number / date). The grid already shows the popup |
| `renderValidation` | `({ message, field, rowId, column }) => ReactNode` | | Draws the inside of the validation popup yourself. See [6.42](#642-customizing-the-validation-popup-and-selecting-a-cell-with-one-click) |
| `onRowsChange` | `(rows: T[]) => void` | | Called with the full updated array after an edit |
| `onRowClick` | `(row, rowIndex) => void` | | Called when a row is clicked |

**Row selection** (see [6.13](#613-row-selection))

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `rowSelection` | `boolean \| "single" \| "multiple"` | `false` | Adds a checkbox column. `true` means `"multiple"` |
| `selectedRowIds` | `(string \| number)[]` | | Controlled selection |
| `defaultSelectedRowIds` | `(string \| number)[]` | `[]` | Initial selection when not controlled |
| `onSelectionChange` | `(selection: RowSelection<T>) => void` | | Called with `{ ids, rows }` |
| `isRowSelectable` | `(row) => boolean` | all rows | Return `false` to disable a row's checkbox |

**Sorting** (see [6.4](#64-sorting))

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `multiSort` | `boolean` | `false` | Shift+click adds more sort columns |
| `sort` | `SortModel[]` | | Controlled sort |
| `defaultSort` | `SortModel \| SortModel[] \| null` | `null` | Initial sort when not controlled |
| `onSortChange` | `(sort: SortModel[]) => void` | | Called when the sort changes |

**Search, filters and paging** (see [6.5](#65-searching-and-filtering), [6.7](#67-pagination), [6.14](#614-controlled-state))

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `searchable` | `boolean` | `false` | Show the global search box |
| `searchPlaceholder` | `string` | `"Search…"` | Placeholder of the search box |
| `search` / `onSearchChange` | `string` / `(s) => void` | | Controlled search text |
| `filters` / `onFiltersChange` | `Record<string, FilterValue>` / `(f) => void` | | Controlled column filters |
| `pagination` | `boolean` | `false` | Split rows into pages and show the bar with the row count and page controls |
| `paginationPosition` | `"bottom" \| "top" \| "both"` | `"bottom"` | Where the bar goes |
| `showFooter` | `boolean` | `true` | Set `false` to remove the footer completely (both bars), even with `pagination` on. Rows are still paged, so control the page with `page` / `onPageChange`. See [removing the toolbar and footer](#removing-the-toolbar-and-footer) |
| `pageSize` | `number` | `10` | Rows per page (initial value) |
| `pageSizeOptions` | `number[]` | `[5, 10, 25, 50]` | Choices in the page size menu. The current size is added if missing |
| `page` / `onPageChange` | `number` / `(page) => void` | | Controlled page (zero-based) |
| `onPageSizeChange` | `(pageSize) => void` | | Called when the page size menu changes |

**Server-side mode, loading and errors** (see [6.15](#615-server-side-mode), [6.16](#616-loading-skeleton))

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `serverSide` | `boolean` | `false` | Your server sorts, filters, searches and pages |
| `rowCount` | `number` | | Total rows on the server (for the page count) |
| `onQueryChange` | `(query: GridQuery) => void \| Promise<unknown>` | | Called on mount and whenever the query changes. A returned promise drives the loading state |
| `queryDebounce` | `number` | `250` | Milliseconds to wait after the last keystroke in the search box before querying |
| `filterDebounce` | `number` | `300` | Milliseconds to wait after the last keystroke in a typed column filter (text, exact, number) before it is applied. A column can override it. See [Debouncing typed filters](#debouncing-typed-filters) |
| `loading` | `boolean` | follows the promise | Force the loading state on or off |
| `loadingRows` | `number` | page size (max 20), or 5 | How many skeleton rows to draw |
| `skeletonRow` | `ComponentType<SkeletonRowProps<T>>` | shimmer bars | Your own component for each placeholder row. Not used when a column has its own `skeleton` ([6.32](#632-skeleton-per-column)) |
| `errorMessage` | `ReactNode` | `"Could not load the data."` | Shown with a Retry button when the promise rejects |

**Columns, keyboard, big data and export**

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `columnMenu` | `boolean` | `false` | A "Columns" button to show and hide columns |
| `reorderableColumns` | `boolean` | `false` | Drag headers to move columns. See [6.43](#643-moving-columns-by-dragging-their-headers) |
| `reorderableRows` | `boolean` | `false` | A handle on every row to drag it to a new place. See [6.46](#646-moving-rows-by-dragging) |
| `onRowMove` / `onRowDragStart` / `onRowDragEnd` | functions | | Row drag events. See [6.47](#647-drag-events) |
| `rowMoveAnimation` | `boolean \| number` | `true` | Rows slide aside while a row is dragged (180ms; a number sets the milliseconds) |
| `columnGroups` / `defaultColumnGroups` | `Record<string, string \| null>` | | The group of every column (controlled / initial). See [6.45](#645-moving-columns-and-groups-and-moving-columns-in-and-out-of-groups) |
| `onColumnGroupsChange` | `(groups) => void` | | A column was moved into or out of a group |
| `onColumnDragStart` / `onColumnDragEnd` | functions | | Column and group drag events. See [6.47](#647-drag-events) |
| `columnMoveAnimation` | `boolean \| number` | `true` | Columns slide to their new places after a move. A number sets the time in milliseconds (default 220), `false` turns it off |
| `columnOrder` | `string[]` | | Controlled column order (fields). Pass back what `onColumnOrderChange` gives you |
| `defaultColumnOrder` | `string[]` | | Column order to start with, for example one you saved earlier |
| `onColumnOrderChange` | `(fields: string[]) => void` | | Called after a column was moved, with every field in the new order |
| `onColumnVisibilityChange` | `(hiddenFields: string[]) => void` | | Called with the fields that are hidden |
| `defaultColumn` | `Partial<ColumnDef>` | | Settings every column starts with; a column's own setting wins. See [6.63](#663-settings-for-every-column-defaultcolumn) |
| `tooltipAnimation` / `tooltipDelay` / `tooltipPlacement` | `TooltipAnimation` / `number` / `"auto" \| "top" \| "bottom"` | `"fade"` / `400` / `"auto"` | How, when and where tooltips appear. See [6.68](#668-tooltips-that-return-jsx) |
| `collapsedGroups` / `defaultCollapsedGroups` / `onGroupCollapse` | `string[]` / `string[]` / function | | Collapse master headers. See [6.67](#667-collapsing-a-group-hidewhencollapsed-and-the-chevron) |
| `chart` | `boolean \| ChartOptions` | `false` | Chart windows: nine types, drag, resize, edit on the chart, drop columns on it, copy or download. See [6.73](#673-charts-in-cells-and-in-popup-windows) |
| `onChartChange` | `(charts: ChartSpec[]) => void` | | Called when a chart is opened, closed or edited |
| `headerActionScope` | `"page" \| "filtered" \| "all"` | `"page"` | Rows the header menu's Copy, Cut, Paste and Clear work on. See [6.71](#671-header-actions-on-more-than-one-page-headeractionscope-and-filling-a-block) |
| `onColumnsDelete` | `(fields) => void` | | Columns deleted from the header menu. See [6.69](#669-the-header-and-master-header-menus) |
| `fill` / `onFill` | `boolean` / function | `false` | Ctrl+D and a fill handle to copy cells down. See [6.60](#660-fill-down-and-the-fill-handle) |
| `footerRow` | `boolean \| { label?, scope? }` | `false` | A summary row under the rows; columns choose theirs with `footer`. See [6.61](#661-footer-row-totals-and-averages) |
| `cellSelection` / `onCellSelectionChange` | `boolean` / function | `false` | Select a block of cells. See [6.49](#649-selecting-a-block-of-cells) |
| `clipboard` / `onCopyCells` / `onPasteCells` | `boolean` / functions | `false` | Ctrl+C / X / V as tab separated text. See [6.50](#650-copy-cut-and-paste) |
| `undoRedo` | `boolean \| number` | `false` | Ctrl+Z / Ctrl+Y for edits, pastes, row adds and deletes; a number sets the steps kept. See [6.51](#651-undo-and-redo) |
| `cellRules` (on a column) | `CellRule[]` | | Styles by value: `{ when: { lt: 50 }, style }`. See [6.52](#652-conditional-cell-styles-cellrules) |
| `renderDetail` / `expandedRowIds` / `defaultExpandedRowIds` / `onExpandedRowsChange` | | | Openable rows. See [6.53](#653-open-a-row-renderdetail-and-group-rows-groupby) |
| `groupBy` / `groupRenderer` / `defaultGroupsCollapsed` / `onGroupToggle` | | | Group rows under header rows. See [6.53](#653-open-a-row-renderdetail-and-group-rows-groupby) |
| `createRow` / `onRowAdd` / `onRowsDelete` | functions | | Add and delete rows. See [6.54](#654-add-and-delete-rows) |
| `contextMenu` / `contextMenuItems` | `boolean` / function | `false` | The right-click menu and how to change it. See [6.55](#655-right-click-menu) |
| `stateKey` / `stateParts` / `onStateChange` | `string` / array / function | | Remember the layout. See [6.56](#656-remember-the-layout-statekey-getstate-setstate) |
| `exportable.groupHeaders` | `boolean` | `true` | Group names as an extra header row in CSV, Excel and PDF. See [6.58](#658-group-headers-in-exports) |
| `keyboardNavigation` | `boolean` | `false` | Arrow keys, Home, End, Page Up and Page Down move between cells. The grid then also draws a ring around the selected cell (without `keyboardNavigation` there is no ring, unless you set `--rg-active-cell-ring`) |
| `virtualize` | `boolean` | `false` | Render only the visible rows |
| `rowHeight` | `number` | `40` | Row height in px when virtualizing |
| `overscan` | `number` | `6` | Extra rows drawn above and below the window |
| `exportable` | `boolean \| ExportOptions` | `false` | Show an export button in the toolbar. `true` gives "Export CSV"; `{ formats: ["csv", "xlsx", "json", "pdf"] }` gives an "Export" menu. See [6.19](#619-export-and-the-api) |
| `onExportError` | `(error: Error, format: ExportFormat) => void` | | Called when an export fails (for example `jspdf` is not installed). Without it the error is logged to the console |
| `apiRef` | `MutableRefObject<DataGridApi<T> \| null>` | | Call `exportCsv()`, `getSelectedRows()` and more from outside |

**Look and feel**

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `theme` | `GridTheme \| string` | | Applies a theme. Nothing changes without it. See [Theming](#4-theming) |
| `toolbar` | `ReactNode` | | Extra content on the right of the toolbar |
| `showToolbar` | `boolean` | `true` | Set `false` to remove the toolbar row completely (search box, Columns, Export, selected count and your `toolbar`), even when those features are on |
| `emptyMessage` | `ReactNode` | `"No rows to show"` | Shown when no rows match |
| `emptyComponent` | `ComponentType<EmptyStateProps<T>>` | | Your own component shown instead of `emptyMessage`. Receives `{ reason, search, filters, columns, clearAll }`. See [6.26](#626-custom-empty-state) |
| `sortIndicatorRotate` | `boolean` | `true` | Turn the default ▲ and custom indicators smoothly when the sort changes |
| `sortIndicator` | `"default" \| "arrow" \| ComponentType<SortIndicatorProps<T>>` | `"default"` | The arrow in sortable headers. See [6.25](#625-sort-indicator) |
| `striped` | `boolean` | `false` | Alternate row shading |
| `stripeColors` | `[string, string]` | | Two colours for the alternating rows. Implies `striped`. See [striped rows](#striped-rows) |
| `animateRows` | `boolean` | `true` | Rows animate in when they appear and out when they leave. See [row animation](#row-animation) |
| `rowAnimation` | `RowAnimationName \| { enter?, exit? }` | `"slide-up"` | Which of the 12 built-in animations to use (`"fade"`, `"zoom"`, `"flip-x"`, ...), for both directions or `{ enter, exit }` |
| `rowAnimationDuration` | `number` | `380` | Milliseconds an entrance takes (an exit takes 80% of it) |
| `rowAnimationStagger` | `number` | `28` | Milliseconds between rows that appear together. `0` starts them all at once |
| `rowExitAnimationClassName` | `string \| (row, rowIndex) => string` | | Your own CSS class for rows that leave, like `rowAnimationClassName` is for rows that arrive |
| `rowAnimationClassName` | `string \| (row, rowIndex) => string` | | Your own CSS class for the entrance animation. Replaces the built-in one. See [custom row animation](#custom-row-animation) |
| `checkboxVariant` | `"button" \| "tick" \| "native"` | `"native"` | Checkbox look for boolean columns and row selection. Columns can override it |
| `maxHeight` | `number \| string` | | Makes the body scroll, with a sticky header. Example: `400` or `"60vh"` |
| `stickyToolbar` | `boolean` | `false` | Keep the toolbar at the top of the window while the page scrolls ([6.29](#629-sticky-toolbar-and-header-and-scroll-bars)) |
| `stickyHeader` | `boolean` | `false` | Keep the column headers at the top of the window while the page scrolls |
| `stickyOffset` | `number \| string` | `0` | Space kept free above the sticky parts (for your own fixed bar) |
| `scrollbar` | `"thin" \| "auto" \| "hidden" \| "custom"` | `"thin"` | The scroll bars inside the grid |
| `className` | `string` | | Classes for the root element (Tailwind works). The grid is `width: 100%` of its container by default |
| `style` | `CSSProperties` | | Inline styles for the root element |
| `classNames` | `Partial<Record<GridSlot, string>>` | | Classes for individual parts. See [6.11](#611-styling) |
| `styles` | `Partial<Record<GridSlot, CSSProperties>>` | | Inline styles for individual parts |
| `rowClassName` | `string \| (row, rowIndex) => string` | | Classes for rows |
| `rowStyle` | `CSSProperties \| (row, rowIndex) => CSSProperties` | | Inline styles for rows |

### 6.3 Column definitions

```ts
const columns: ColumnDef<Employee>[] = [
  { field: "name", headerName: "Name", sortable: true, filterable: true },
  { field: "salary", headerName: "Salary", type: "number", align: "right", sortable: true },
  { field: "hired", headerName: "Hired", type: "date", sortable: true, filterable: true },
];
```

| Option | Type | Description |
| --- | --- | --- |
| `field` | `FieldPath<T>` | **Required.** Key of the row object this column reads and writes. Use dot notation for nested objects: `"contact.phone"` |
| `headerName` | `string` | Header text. Defaults to the field name made readable (`first_name` and `firstName` become "First Name", see [6.64](#664-header-names-made-from-fields)), except in `type: "boolean"` columns, where it defaults to an empty string |
| `type` | `"text" \| "number" \| "boolean" \| "date" \| "sequence"` | `"number"` columns edit and parse as numbers, `"boolean"` columns show a checkbox, `"date"` columns have a calendar picker (see [6.6](#66-date-columns)), `"sequence"` columns show row numbers (see [row numbers](#row-numbers-sequence-column)). Default `"text"` |
| `sequenceStart` | `number` | Only for `type: "sequence"`: the number of the first row (default `1`) |
| `sequenceRestartEachPage` | `boolean` | Only for `type: "sequence"`: start again at `sequenceStart` on every page (default `false`: the count continues, 11, 12, ...) |
| `width` | `number \| string` | Column width: pixels or any CSS length such as `"20%"`. Any value from 1 up ([6.28](#628-column-widths)) |
| `overflow` | `"wrap" \| "ellipsis" \| "clip"` | What happens to text that does not fit, in the header and cells ([6.30](#630-very-narrow-columns-and-text-overflow)) |
| `skeleton` | `ComponentType<SkeletonCellProps<T>>` | Placeholder for this column's cells while loading ([6.32](#632-skeleton-per-column)) |
| `minWidth` / `maxWidth` | `number \| string` / `number` | Smallest and largest width (`maxWidth` limits dragging when resizing) |
| `align` | `"left" \| "center" \| "right"` | Moves text, checkboxes and your own components in the header, cells and editor ([6.34](#634-column-align)) |
| `sortable` | `boolean` | **Opt in to sorting this column** (default `false`) |
| `resizable` | `boolean` | Show a drag handle on the header's right edge (default `false`). See [6.17](#617-resize-pin-and-hide-columns) |
| `collapsible` | `boolean` | With `resizable`: the column can be dragged to width 0 and a double bar `\|\|` marks it. Default `true`; `false` keeps it at least 60px wide |
| `flex` | `number` | Share of the free width, like CSS `flex-grow` (`flex: 2` is twice `flex: 1`). See [6.48](#648-sizing-columns-with-flex) |
| `cellRules` | `CellRule[]` | Styles added when the value passes a test: `{ when: { lt: 50 }, style }`. See [6.52](#652-conditional-cell-styles-cellrules) |
| `cellChart` | `CellChartOptions` | A small chart in the cell: line, area, bar, win/loss, progress or pie. See [6.73](#673-charts-in-cells-and-in-popup-windows) |
| `customFilter` | `CustomFilter` | A filter popup and rule you define once and share between columns. See [6.65](#665-a-custom-filter-you-can-reuse-customfilter) |
| `tooltip` / `headerTooltip` | functions returning JSX | Tooltips for the cells and for the header. See [6.68](#668-tooltips-that-return-jsx) |
| `hideWhenCollapsed` | `boolean` | The column hides while its master header is collapsed. See [6.67](#667-collapsing-a-group-hidewhencollapsed-and-the-chevron) |
| `footer` / `footerFormatter` | `"sum" \| "avg" \| "min" \| "max" \| "count" \| function` / function | The column's summary in the footer row (needs `footerRow`). See [6.61](#661-footer-row-totals-and-averages) |
| `reorderable` | `boolean` | With `reorderableColumns`: `false` locks the column in place (it cannot be dragged, and no move may push it to another position). Default `true` |
| `pinned` | `"left" \| "right"` | Stick the column to an edge while scrolling sideways |
| `hidden` | `boolean` | Start hidden (shown again from the Columns menu) |
| `hideable` | `boolean` | Set `false` to keep a column out of the Columns menu (default `true`) |
| `filterable` | `boolean` | Show a filter indicator in this column's header (default `false`). Clicking it opens the filter popup. See [6.5](#65-searching-and-filtering) |
| `filterType` | `"text" \| "exact" \| "number" \| "date" \| "select"` | Which filter controls the popup shows. Default follows `type` |
| `filterOptions` | `(string \| FilterOption)[]` | Choices for a `"select"` filter. Without it they are built from the data |
| `filterPlaceholder` | `string` | Placeholder of the text filter box |
| `filterOperators` | `boolean \| TextFilterOperator[]` | Adds a drop-down to the text filter popup: contains, does not contain, equals, not equal, starts with, ... Off by default (the column then always means "contains"). See [6.24](#624-filter-comparisons) |
| `filterOperator` | `TextFilterOperator` | The comparison selected first when `filterOperators` is on. Default `"contains"` |
| `sortIndicator` | `"default" \| "arrow" \| Component` | Overrides the grid's `sortIndicator` for this column |
| `filterDebounce` | `number` | Milliseconds to wait after typing in **this** column's text / exact / number filter before it is applied. Overrides the grid's `filterDebounce` (default 300). `0` applies on every keystroke |
| `filterIndicator` | `ComponentType<FilterIndicatorProps<T>>` | Your own component drawn instead of the default dot |
| `filterIndicatorClassName` / `filterIndicatorStyle` | `string` / `CSSProperties` | Classes and inline styles for this column's indicator button |
| `filterPopupClassName` / `filterPopupStyle` | `string` / `CSSProperties` | Classes and inline styles for this column's filter popup |
| `filterRenderer` | `ComponentType<FilterRendererProps<T>>` | Component that replaces the filter controls inside the popup |
| `editable` | `boolean \| (params: CellEditableParams<T>) => boolean` | Overrides the grid-level `editable`. A function decides per cell |
| `valueFormatter` | `(params) => string` (the same `{ value, row, rowIndex, field, column }` that `cellRenderer` gets, without `formattedValue` and `updateValue`) | Text used for display, search and text filters. Does not change the stored value. Should return a string; a number, `null` or `undefined` is converted (`null` / `undefined` become empty text) |
| `valueParser` | `(text, row) => unknown` | Turns typed text into the value to store |
| `validate` | `(value, row) => true \| false \| string` | Return `false`, or an error text, to reject an edit. The text appears in a popup above the cell (see [6.41](#641-validation-popup-above-the-cell)) |
| `validationMessage` | `string` | Popup text used when `validate` returns plain `false`. Default `"Invalid value"` |
| `validationClassName` / `validationStyle` | `string` / `CSSProperties` | Class and inline style for this column's validation popup |
| `comparator` | `(a, b, rowA, rowB) => number` | Custom sort order |
| `dateFormat` / `dateLocale` | `Intl.DateTimeFormatOptions` / `string` | How a `"date"` column is displayed |
| `dateMin` / `dateMax` | `string` (`"YYYY-MM-DD"`) | Earliest and latest day the date picker accepts |
| `exportValue` | `(value, row) => string \| number \| boolean \| null` | What goes in the CSV file for this column |
| `cellRenderer` | `ComponentType<CellParams<T>>` | Component that renders the cell |
| `cellEditor` | `ComponentType<CellEditorProps<T>>` | Component used instead of the built-in editor |
| `headerRenderer` | `ComponentType<HeaderRendererProps<T>>` | Component that renders the header label |
| `className` / `style` | `string` / `CSSProperties` | Classes and inline styles for the whole column: header cell and every body cell (Tailwind works) |
| `headerClassName` / `headerStyle` | `string` / `CSSProperties` | Header cell only |
| `cellClassName` / `cellStyle` | `string \| (params) => string` / `CSSProperties \| (params) => CSSProperties` | Body cells only |
| `checkbox` | `ColumnCheckboxOptions` | Look of the checkbox in a `type: "boolean"` column: `variant`, `indicator`, `className`, `style`, `classNames`, `styles` |
| `headerCheckbox` | `boolean` | On a `type: "boolean"` column, draws a select-all checkbox in the header. See [Select-all header checkbox](#select-all-header-checkbox) |

#### Row numbers (sequence column)

`type: "sequence"` adds a column of row numbers. It needs no data in your rows: give it a `field` that starts with `#` (so it can never clash with a real field) and a header.

```tsx
const columns: ColumnDef<Person>[] = [
  { field: "#", type: "sequence", headerName: "No.", width: 64, align: "center" },
  { field: "name", sortable: true, filterable: true },
  { field: "email" },
];
```

- The number is the row's **position in the list the user is looking at**. After a search or a filter the numbers start again at 1, and after sorting they follow the new order.
- With pagination the count **continues** on the next pages (page 2 starts at 11). Set `sequenceRestartEachPage: true` to start at `sequenceStart` on every page.
- `sequenceStart` changes the first number: `sequenceStart: 0` counts from 0.
- In server-side mode the number is `page * pageSize + position`, so page 3 of 10 rows starts at 21.
- The column is display-only: it cannot be sorted, filtered or edited, and it is skipped by the search. It can be pinned (`pinned: "left"`), resized and hidden like any other. The header defaults to `#`.
- `valueFormatter` works on it: `valueFormatter: ({ value: n }) => String(n).padStart(3, "0")` gives `001`, `002`, ...
- CSV export includes it. A `scope: "page"` export numbers like the page does.

```tsx
// "No. 1", "No. 2", ... pinned on the left, starting after a header row of your own
{ field: "#", type: "sequence", sequenceStart: 1, pinned: "left", width: 70, valueFormatter: ({ value: n }) => `No. ${n}` }

// restart on every page
{ field: "#", type: "sequence", sequenceRestartEachPage: true }
```

### 6.4 Sorting

**Sorting is chosen per column.** A column is sortable only when its definition says `sortable: true`. There is no grid-level switch.

```tsx
const columns: ColumnDef<Employee>[] = [
  { field: "id", type: "number" },                       // not sortable
  { field: "name", sortable: true },                      // click to sort
  { field: "salary", type: "number", sortable: true },
];
```

- Click a header to sort ascending, click again for descending, click a third time to clear the sort.
- Numbers sort numerically, dates by day, booleans false before true. Everything else sorts as text with natural number ordering (`"item 2"` before `"item 10"`), ignoring case.
- Empty values (`null`, `undefined`, `""`) always sort last, in both directions.
- Headers are keyboard accessible (Tab to a header, Enter or Space to sort) and expose `aria-sort`. A column that is not sortable gets no sort arrow, no pointer cursor and no focus stop.

**Custom order** with a `comparator`:

```tsx
const order = ["low", "medium", "high", "urgent"];
{ field: "priority", sortable: true, comparator: (a, b) => order.indexOf(a) - order.indexOf(b) }
```

**Starting sorted** with `defaultSort`:

```tsx
<DataGrid defaultSort={{ field: "salary", direction: "desc" }} ... />
```

**Multi-column sort.** Switch on `multiSort`. A plain click still replaces the sort with that one column. **Shift+click** adds the column as the next tie-breaker (or cycles its direction if it is already in the sort). Small numbers in the headers show the priority.

```tsx
<DataGrid
  multiSort
  defaultSort={[
    { field: "department", direction: "asc" },
    { field: "salary", direction: "desc" },   // inside each department, highest salary first
  ]}
  columns={columns}
  rows={rows}
/>
```

**Reacting to the sort** (always an array, empty when unsorted):

```tsx
<DataGrid
  onSortChange={(sort) => console.log(sort)}
  // [{ field: "department", direction: "asc" }, { field: "salary", direction: "desc" }]
  ...
/>
```

**Controlling the sort yourself** (also see [6.14](#614-controlled-state)):

```tsx
const [sort, setSort] = useState<SortModel[]>([{ field: "name", direction: "asc" }]);

<button onClick={() => setSort([])}>Reset sort</button>
<DataGrid sort={sort} onSortChange={setSort} ... />
```

### 6.5 Searching and filtering

**Global search.** Off by default. Switch it on with `searchable` and a box appears above the grid. It matches rows where any column's displayed text contains the typed text (case-insensitive). "Displayed text" means the result of `valueFormatter` if there is one.

```tsx
<DataGrid searchable searchPlaceholder="Search people…" ... />
```

**Column filters.** Filters are set per column. Only columns with `filterable: true` get one:

```tsx
const columns: ColumnDef<Person>[] = [
  { field: "name", filterable: true },
  { field: "department", filterable: true, filterPlaceholder: "Which team?" },
  { field: "salary" },                      // no filter
];
```

- A filterable column shows a small **indicator** in its header, next to the label. By default it is a dot. It is dim while no filter is set, and lit (with a glow) while one is active.
- **Clicking the indicator** opens a popup right below it. The popup is not there until you click. It closes on Escape, on a click outside, or on Enter in a text box. Clicking the indicator does not sort the column.
- The popup shows a **Clear** button while a filter is set.
- All filters and the global search combine (a row must pass every one).
- The popup is drawn in `document.body` and positioned next to the indicator, so a scrolling grid never clips it. It follows scrolling and resizing, and stays inside the window.
- There is no grid-level filter prop to turn filters on: a column without `filterable: true` has no filter, and a filter value is ignored if its column stops being filterable.

#### Filter types

Each column's filter has a kind. By default it follows the column `type`; set `filterType` to choose another.

| `filterType` | Default for | Popup shows | Rows pass when |
| --- | --- | --- | --- |
| `"text"` | `type: "text"` | One text box | The displayed text **contains** the typed text (case-insensitive) |
| `"exact"` | | One text box | The displayed text **equals** the typed text (case-insensitive) |
| `"number"` | `type: "number"` | Min and Max boxes | The number is between Min and Max (either may be left empty). Rows without a number never match |
| `"date"` | `type: "date"` | From and To boxes with a range calendar | The day is between From and To (either may be left empty) |
| `"select"` | `type: "boolean"` | A checkbox per value | The raw value is one of the ticked values |

```tsx
const columns: ColumnDef<Task>[] = [
  // "contains": typing "log" finds "Fix login" and "Catalogue"
  { field: "title", filterable: true },

  // "exact": typing "active" finds "active" but NOT "inactive"
  { field: "status", filterable: true, filterType: "exact" },

  // number range: type: "number" gives a Min / Max popup by default
  { field: "budget", type: "number", filterable: true },

  // date range: type: "date" gives From / To boxes and a calendar by default
  { field: "due", type: "date", filterable: true },

  // choose from a list: values are collected from the data...
  { field: "owner", filterable: true, filterType: "select" },

  // ...or you decide the list and the labels
  {
    field: "priority",
    filterable: true,
    filterType: "select",
    filterOptions: [
      { value: "p1", label: "Urgent" },
      { value: "p2", label: "Normal" },
      "p3",                              // a plain string is its own label
    ],
  },
];
```

Notes on `select`: when `filterOptions` is left out, the choices are the distinct values in the data, sorted. A boolean column gets "Yes" and "No". Ticking several values combines them with OR.

#### Reading and setting filters

The shape of a filter value depends on its kind:

```ts
// text / exact:  "sales"
// number:        { min: 1000, max: 5000 }        (either key may be missing)
// date:          { from: "2026-01-01", to: "2026-03-31" }
// select:        ["active", "pending"]
```

Listen with `onFiltersChange`, or control the filters completely:

```tsx
const [filters, setFilters] = useState<Record<string, FilterValue>>({
  status: ["open", "blocked"],                  // select
  budget: { min: 1000 },                        // number
  due: { from: "2026-06-01" },                  // date
});

<button onClick={() => setFilters({})}>Clear all filters</button>
<DataGrid filters={filters} onFiltersChange={setFilters} ... />
```

#### Styling each indicator

Every column has its own options:

```tsx
{
  field: "status",
  filterable: true,
  filterIndicatorClassName: "text-amber-300",        // Tailwind on this indicator only
  filterIndicatorStyle: { color: "#f59e0b" },        // or inline styles
  filterPopupStyle: { borderColor: "#f59e0b" },      // style this column's popup
}
```

The dot takes its colour from the button's text colour, so `color` (or `text-*`) restyles it. The colour while a filter is active comes from `--rg-filter-active`. To style all indicators or popups at once, use `classNames.filterIndicator`, `classNames.filterPopup`, `classNames.filterInput` (or the matching `styles`).

#### A custom indicator component

Replace the dot with any component. It receives `{ column, active, open }`:

```tsx
function FunnelIndicator({ active }: FilterIndicatorProps<Employee>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 2h13l-5 6v5l-3 1.5V8z" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

{ field: "department", filterable: true, filterIndicator: FunnelIndicator }
```

The component is drawn inside the indicator `<button>`, so do not put another button in it.

#### A custom filter control

`filterRenderer` replaces **all** the built-in controls inside the popup, whatever the filter type (see [filterRenderer](#filterrenderer-custom-filter-control)). A custom control produces a text filter, so it works with the "contains" matching.

#### Debouncing typed filters

Typing in a text, exact or number filter does not apply the filter on every keystroke. The box updates at once, and the filter is applied once the user has stopped typing for a moment. This keeps a big grid responsive, and in [server-side mode](#615-server-side-mode) it means one request per pause instead of one per letter.

- The default wait is **300 ms**, set for the whole grid with `filterDebounce`.
- Any column can choose its own wait with `filterDebounce` in its definition (it wins over the grid's).
- `0` applies the filter on every keystroke.
- **Enter** applies a text or number filter immediately. Closing the popup also applies what is waiting, so typed text is never lost.
- **Clear**, or changing `filters` from outside, drops anything still waiting.
- Select checkboxes and date pickers are single clicks, so they apply at once. A custom `filterRenderer` also applies at once (debounce inside your component if you need it).
- The filter indicator lights up when the filter is applied, which is after the wait.

```tsx
// the whole grid waits 500 ms
<DataGrid filterDebounce={500} ... />

const columns: ColumnDef<Person>[] = [
  { field: "name", filterable: true },                          // 500 ms (from the grid)
  { field: "email", filterable: true, filterDebounce: 800 },    // slow typers: 800 ms
  { field: "age", type: "number", filterable: true, filterDebounce: 0 },   // instant, a small local data set
  { field: "status", filterable: true, filterType: "select" },  // clicks: always instant
];
```

For a server grid you will often raise it, for a local grid you can lower it:

```tsx
<DataGrid serverSide filterDebounce={600} queryDebounce={400} onQueryChange={load} ... />
```

#### Notes

- Searching and text filters use the displayed text, so a salary shown as `$52,000` is found by `52,000` and not by `52000` unless your formatter says so. Number, date and select filters look at the raw value instead, so formatting never gets in their way.
- Changing the search, a filter, the sort or the page size sends the grid back to page 1.
- In [server-side mode](#615-server-side-mode) the filters are not applied by the grid: they are handed to your server in the query.

### 6.6 Date columns

`type: "date"` is a built-in column type with formatting, a date picker editor, chronological sorting and a From / To filter.

```tsx
interface Task { id: number; title: string; due: string; created: Date }

const columns: ColumnDef<Task>[] = [
  { field: "title", editable: true },
  {
    field: "due",
    type: "date",
    sortable: true,
    filterable: true,
    editable: true,
    dateMin: "2026-01-01",           // the picker will not accept earlier days
    dateMax: "2027-12-31",
  },
];

<DataGrid columns={columns} rows={tasks} editable onRowsChange={setTasks} />
```

**What a row may hold.** The cell understands `"2026-11-05"`, a full ISO string (`"2026-11-05T10:30:00Z"`, whose date part is used as written), a `Date` object, a timestamp number, or any string `Date.parse` understands. Empty values show blank and sort last. Text that is not a date is shown as it is.

**Editing.** Double-click a date cell (or press Enter / F2). A text box opens with a **calendar** under it:

- Click a day to save it at once. **Today** picks today and **Clear** saves an empty date (`null`).
- Or type the date as `YYYY-MM-DD`. The calendar follows what you type, and Enter (or a click elsewhere) saves it. Tab saves and moves on, Escape cancels.
- **Keys while the text box has focus:** Up / Down move the date a week, Ctrl (or Alt) + Left / Right move it a day, Page Up / Page Down move it a month. The text box and the calendar update together, and Enter saves. Plain Left / Right still move the text cursor. (Arrow-key movement *between cells* is a separate opt-in: `keyboardNavigation`.)
- The arrows change month (`‹ ›`) and year (`« »`). Days before `dateMin` or after `dateMax` are dimmed and cannot be picked.
- Text that is not a real date (such as `2026-02-31`) marks the editor invalid and is not saved. Clicking away from it throws it away.
- Typing letters does not start an editor on a date cell: use double-click, Enter or F2.
- The calendar is drawn by the library, so it looks the same in every browser and follows your theme (`--rg-popup-*`, `--rg-primary`, `--rg-on-primary`). Month and weekday names follow `dateLocale`.

```tsx
{ field: "due", type: "date", editable: true, dateLocale: "fr-FR", dateMin: "2026-01-01" }
```

**The saved value keeps the shape the row already had.**

| Row held | Saved value |
| --- | --- |
| `"2026-03-14"` (text) | `"2026-03-14"` |
| a `Date` object | a `Date` at local midnight |
| a timestamp number | a timestamp at local midnight |
| empty | the same shape as the other rows in the column (the ISO text when there are none) |

Dates are handled in the **user's local time zone**, so typing 5 November never turns into 4 November because of UTC.

**Display.** The default is the browser's medium date format (`Nov 5, 2026`). Change it with `dateLocale` and `dateFormat` (any `Intl.DateTimeFormat` options):

```tsx
{ field: "created", type: "date", dateLocale: "en-GB", dateFormat: { dateStyle: "long" } }  // 5 November 2026
{ field: "created", type: "date", dateLocale: "de-DE", dateFormat: { day: "2-digit", month: "2-digit", year: "numeric" } } // 05.11.2026
```

A `valueFormatter` still wins over these two if you set one.

**Sorting and filtering.** Dates sort by day (earliest first, empties last). The filter popup has From and To pickers; either may be empty for an open-ended range:

```tsx
<DataGrid filters={{ due: { from: "2026-03-01", to: "2026-06-30" } }} onFiltersChange={setFilters} ... />
```

**The date filter calendar.** The filter popup of a date column has From and To boxes and a calendar. Type the dates, or click on the calendar: the first click sets **From**, the second sets **To** (swapped if it is earlier), and a third click starts a new range. Days in the range are highlighted. With the keyboard, Tab into the calendar, then arrows move a day or a week, Page Up / Page Down change month, Home / End go to the start / end of the week, Enter picks.

**CSV export** writes dates as `"YYYY-MM-DD"` unless you give `exportValue`.

### 6.7 Pagination

Pagination is off by default. Switch it on to split the rows into pages and show the bar with the row range ("11–20 of 200"), a rows-per-page menu, first / previous / next / last buttons and "Page x of y". **The bar (and its page information) only appears when `pagination` is passed.**

```tsx
<DataGrid pagination pageSize={20} pageSizeOptions={[10, 20, 50, 100]} paginationPosition="both" ... />
```

| `paginationPosition` | Result |
| --- | --- |
| `"bottom"` | Bar under the table (default) |
| `"top"` | Bar above the table, below the toolbar |
| `"both"` | Both bars, kept in sync |

Without `pagination` every row is rendered and there is no footer at all. Combine it with `maxHeight` for a scrolling grid with a sticky header:

```tsx
<DataGrid maxHeight={400} ... />
```

`pageSize` is only read when the grid first mounts. The user's choice in the menu is then kept inside the grid. To own the page, see [6.14](#614-controlled-state).

**Reacting to paging:**

```tsx
<DataGrid
  pagination
  onPageChange={(page) => console.log("page", page)}          // zero-based
  onPageSizeChange={(size) => localStorage.setItem("size", String(size))}
  pageSize={Number(localStorage.getItem("size")) || 10}
  ...
/>
```

### 6.8 Row click, toolbar and empty state

```tsx
<DataGrid
  onRowClick={(row, rowIndex) => navigate(`/people/${row.id}`)}
  toolbar={<button onClick={openNewPersonDialog}>Add person</button>}
  emptyMessage="Nothing matches your search"
  striped
/>
```

The toolbar row is drawn when at least one of `searchable`, `columnMenu`, `exportable` or `toolbar` is used. Your `toolbar` content sits on the right, next to the built-in buttons. To style a toolbar button the same way as the built-in ones, give it the class `rg-grid__tool-btn`:

```tsx
toolbar={<button className="rg-grid__tool-btn" onClick={refetch}>Reload</button>}
```

#### Removing the toolbar and footer

Both bars are drawn automatically: the **toolbar** when `searchable`, `columnMenu`, `exportable` or `toolbar` is used, and the **footer** when `pagination` is on. To remove one completely, even though its feature is on, switch it off:

```tsx
<DataGrid showToolbar={false} showFooter={false} ... />
```

The features keep working, so you can drive them yourself:

```tsx
const api = useRef<DataGridApi<Person> | null>(null);
const [search, setSearch] = useState("");
const [page, setPage] = useState(0);

// your own search box and pager, with the grid's bars removed
<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" />
<button onClick={() => api.current?.exportCsv({ filename: "people" })}>Export</button>
<button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
<button onClick={() => setPage(page + 1)}>Next</button>

<DataGrid
  apiRef={api}
  searchable showToolbar={false}                 // the search still filters, from `search`
  pagination pageSize={10} showFooter={false}    // still 10 rows per page, from `page`
  search={search} onSearchChange={setSearch}
  page={page} onPageChange={setPage}
  exportable showToolbar={false}
  columns={columns}
  rows={rows}
/>
```

Remember the "N selected" count lives in the toolbar and the footer, so read the selection from `onSelectionChange` instead when both are removed. Each bar can be removed on its own: `showToolbar={false}` leaves the footer, `showFooter={false}` leaves the toolbar.

### 6.9 Editing

Turn editing on with `editable` on the grid, then lock or unlock columns:

```tsx
<DataGrid editable columns={[
  { field: "id", editable: false },                                   // locked column
  { field: "name" },                                                  // editable (grid default)
  { field: "status", editable: ({ row }) => row.department !== "HR" } // decided per cell
]} />
```

A column can also be the only editable one: leave the grid's `editable` off and set `editable: true` on that column.

**Starting an edit**

| Action | Result |
| --- | --- |
| Double-click a cell | Opens the editor, cursor at the end |
| Select a cell (click or Tab) and press **Enter** or **F2** | Opens the editor, cursor at the end |
| Select a cell and type a character | Opens the editor with that character replacing the old value |

Typing to start does not apply to columns with a custom `cellEditor`. Those open with double-click, Enter or F2.

**While editing**

| Key | Result |
| --- | --- |
| **Enter** | Save, then edit the cell below (the text is pre-selected so typing replaces it) |
| **Shift+Enter** | Save, then edit the cell above |
| **Tab** / **Shift+Tab** | Save, then edit the next / previous editable cell, wrapping across rows |
| **Esc** | Cancel without saving |
| Click elsewhere | Save |

Details:

- When there is no editable cell in that direction (for example Enter on the last row of the page), the value is saved and the editor closes. Focus returns to the cell.
- Set `enterMovesDown={false}` to make Enter save and stay put.
- Cells locked by `editable` are skipped when moving.
- If sorting, filtering or paging changes the position of rows while you move between cells, editing follows the row, not the screen position.

**How the typed text becomes a value**

1. If the column has a `valueParser`, its return value is stored.
2. Otherwise, in a `type: "number"` column, an empty text stores `null`, a valid number stores that number, and anything else is rejected.
3. Otherwise the text is stored as a string.

**Validation.** After parsing, `validate(value, row)` is called. If it returns `false` or an error text (or a number could not be parsed), the value is not saved, the editor stays open, it gets the `rg-grid__editor--invalid` class and `aria-invalid="true"`, and a red popup with the reason appears above the cell. Typing again hides the popup. Pressing Esc discards the invalid text; clicking away discards it too and leaves the popup visible for a few seconds. See [6.41](#641-validation-popup-above-the-cell).

```tsx
{ field: "email", validate: (v) => /^\S+@\S+\.\S+$/.test(String(v)) }
```

A value that equals the old value is treated as "no change" and fires no events.

**Events.** When a value is saved the grid calls, in this order:

```ts
onCellEdit({ rowId, rowIndex, field, oldValue, newValue, row })  // row is the updated row
onRowsChange(nextRows)                                            // the whole updated array
```

**Keeping your data in sync.** The simplest pattern is state plus `onRowsChange`:

```tsx
const [rows, setRows] = useState(initialRows);
<DataGrid rows={rows} onRowsChange={setRows} editable />
```

Important: the grid copies `rows` into its own state and re-syncs whenever the `rows` prop *changes identity*. If your parent re-creates the array on every render (for example `rows={data.map(...)}` written inline), the grid resets to it each time and edits are lost. Keep `rows` in state or memoize it with `useMemo`.

**Saving to a server:**

```tsx
<DataGrid
  rows={rows}
  onRowsChange={setRows}
  onCellEdit={async (e) => {
    await fetch(`/api/people/${e.rowId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [e.field]: e.newValue }),
    });
  }}
/>
```

### 6.10 Custom components per column

Four hooks let you replace parts of a column with your own React components. They are rendered as real components, so they can use hooks and state.

> **Define these components at module level**, not inline inside your render function. An inline component gets a new identity on every render, so React unmounts and remounts it each time (inputs lose focus, state resets).

#### `cellRenderer`: custom cell content

Receives `CellParams<T>`:

| Prop | Description |
| --- | --- |
| `value` | The raw value from the row |
| `formattedValue` | The value as text, after `valueFormatter` |
| `row` | The whole row |
| `rowIndex` | Index of the row in `rows` |
| `field` | The column's field |
| `column` | The column definition |
| `editable` | `true` if the cell may be changed (the column's `editable`, or the grid's) |
| `updateValue(value)` | Saves a new value for this cell right away, without opening the editor. It runs `validate` and fires `onCellEdit` / `onRowsChange`. Returns `false` if the value was rejected or the cell is not editable |

```tsx
function StatusCell({ value }: CellParams<Employee>) {
  return <span className={value === "active" ? "text-green-700" : "text-gray-500"}>{String(value)}</span>;
}

{ field: "status", cellRenderer: StatusCell }
```

Searching, filtering and sorting still use the underlying value and `valueFormatter`, not what your component draws.

#### `cellEditor`: custom editor

Replaces the text box when the cell is being edited. Receives `CellEditorProps<T>`:

| Prop | Description |
| --- | --- |
| `value` | The current draft value. Starts as the cell's raw value |
| `row`, `rowIndex`, `field`, `column` | Same as in `CellParams` |
| `onChange(value)` | Update the draft without saving |
| `onCommit(value?, move?)` | Save and close. Pass a value to save it, or nothing to save the latest draft. `move` can be `"down" \| "up" \| "left" \| "right" \| "none"` (default `"none"`) and also starts editing the neighbouring cell |
| `onCancel()` | Close without saving |

Rules your editor should follow:

- Focus something when it mounts (`autoFocus` or a ref) so the keyboard works straight away.
- Esc is handled by the grid. Clicking or tabbing out of the editor saves the current draft.
- A value passed to `onCommit` is stored as is. `valueParser` and the `type: "number"` conversion are not applied, but `validate` still is.

```tsx
function StatusEditor({ value, onCommit }: CellEditorProps<Employee>) {
  return (
    <select autoFocus value={String(value)} onChange={(e) => onCommit(e.target.value)}>
      <option>active</option>
      <option>pending</option>
      <option>inactive</option>
    </select>
  );
}

{ field: "status", cellEditor: StatusEditor }
```

An editor with its own keyboard handling, saving and moving down on Enter:

```tsx
function SliderEditor({ value, onChange, onCommit }: CellEditorProps<Employee>) {
  return (
    <input
      autoFocus
      type="range"
      value={Number(value) || 0}
      onChange={(e) => onChange(Number(e.target.value))}
      onKeyDown={(e) => e.key === "Enter" && onCommit(undefined, "down")}
    />
  );
}
```

#### `headerRenderer`: custom header label

Receives `{ column, sortDirection }`. The filter indicator (if `filterable`) and the sort arrow are still added next to it. The whole header cell is clickable for sorting, so call `event.stopPropagation()` on any interactive element you put inside.

```tsx
function SalaryHeader({ column }: HeaderRendererProps<Employee>) {
  return <span>{column.headerName} <small>USD</small></span>;
}
```

#### `filterRenderer`: custom filter control

Shown inside the filter popup instead of the text box (the column still needs `filterable: true`). Receives `{ column, value, onChange }`, where `value` is the filter text. Whatever string you pass to `onChange` is matched with "contains" against the displayed text.

```tsx
function DepartmentFilter({ value, onChange }: FilterRendererProps<Employee>) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All</option>
      <option>Engineering</option>
      <option>Design</option>
    </select>
  );
}
```

#### Checkbox columns (`type: "boolean"`)

Set `type: "boolean"` on a column and each cell shows a [Checkbox](#5-checkbox). One click saves the new `true` / `false` value.

```tsx
const columns: ColumnDef<Task>[] = [
  { field: "title", headerName: "Task" },
  { field: "done", type: "boolean", align: "center", checkbox: { variant: "button" } },        // no headerName: the header is empty
  { field: "starred", headerName: "Starred", type: "boolean", checkbox: { variant: "button", indicator: "★" } }, // custom character
  { field: "urgent", headerName: "Urgent", type: "boolean", align: "center", checkbox: { variant: "tick" } },
  { field: "archived", headerName: "Archived", type: "boolean", align: "center" },          // grid default: native
  { field: "approved", headerName: "Approved", type: "boolean", editable: false },          // shown disabled
];

<DataGrid columns={columns} rows={rows} editable onRowsChange={setRows} checkboxVariant="native" />
```

How it behaves:

- **One click saves.** The change goes through the same path as a typed edit: `validate` runs, then `onCellEdit` and `onRowsChange` fire. Space toggles a focused checkbox, and Tab reaches them.
- **Who can click.** A checkbox is active only where the cell is editable: grid `editable`, overridden per column by `editable: true | false` or a function. Otherwise it is shown disabled.
- **No text editor.** Boolean cells never open the text editor, and Enter and Tab navigation skip them. A click on the checkbox does not trigger `onRowClick`.
- **Sorting, search and filters.** Unchecked sorts before checked. Search and filters match the text `Yes` / `No`, or whatever your `valueFormatter` returns. A missing value (`null`, `undefined`) shows unchecked.
- **Header label.** The header of a boolean column is empty unless you set `headerName`. Screen readers still get the field name.
- **Custom character.** `checkbox: { indicator: "★" }` draws that character instead of the default fill or tick when checked. Colour it with `--rg-checkbox-color` (button variant) or `--rg-checkbox-tick` (tick variant), for example through `checkbox.styles.root`.
- **Defaults.** 1px border, no rounded corners. See [Checkbox](#5-checkbox).
- **A column with its own `cellEditor`** is treated as a normal editable column instead.

**Choosing and styling the checkbox**

| Where | How |
| --- | --- |
| Whole grid | `checkboxVariant="tick"` |
| One column | `checkbox: { variant: "tick" }` |
| Whole grid, classes or inline styles | `classNames` / `styles` slots `checkbox`, `checkboxControl`, `checkboxIndicator` |
| One column, classes or inline styles | `checkbox: { className, style, classNames, styles, indicator }` (same parts as the standalone `Checkbox`) |
| Colours and size | CSS variables such as `--rg-checkbox-color`, set on the grid's `className` / `style`, or per column in `checkbox.styles.root` |

```tsx
<DataGrid
  checkboxVariant="tick"
  classNames={{
    checkboxControl: "rounded-full border-emerald-500 aria-checked:bg-emerald-500",
    checkboxIndicator: "text-white",
  }}
  ...
/>
```

When both are given, the column's options are merged after the grid-level ones, so the column wins.

**Fully custom checkbox in a cell.** Any `cellRenderer` can toggle the value itself through `updateValue`. This example is the "button with a span inside" written by hand:

```tsx
function PinCell({ value, editable, updateValue }: CellParams<Task>) {
  return (
    <button
      type="button"
      aria-pressed={!!value}
      disabled={!editable}
      onClick={(e) => {
        e.stopPropagation(); // keep onRowClick from also firing
        updateValue(!value);
      }}
    >
      <span style={{ visibility: value ? "visible" : "hidden" }}>✓</span>
    </button>
  );
}

{ field: "pinned", cellRenderer: PinCell }
```

#### Select-all header checkbox

Add `headerCheckbox: true` to a boolean column. The header label becomes a checkbox (the header name is its label, or no label if the name is empty) that checks or clears the whole column.

```tsx
{ field: "done", headerName: "Done", type: "boolean", align: "center", headerCheckbox: true, checkbox: { variant: "tick" } }
{ field: "done", type: "boolean", headerCheckbox: true }   // just the checkbox, no text
```

- **Click:** if every target row is checked, it unchecks them all. Otherwise (none or only some are checked) it checks them all.
- **Which rows:** every row that matches the current search and column filters, on all pages, and whose cell is editable. Rows the filters hide are left alone.
- **State:** checked when all target rows are checked, a dash (mixed) when only some are, unchecked when none are. It updates as you toggle individual rows.
- **Events:** `onCellEdit` fires once for each row that changed, and `onRowsChange` fires once with the whole updated array. Rows already at the target value, and rows where `validate` rejects the value, are skipped.
- **Locked columns:** if no cell in the column is editable, the header checkbox is disabled but still shows the real state.
- **Look:** it uses the same variant and styling as the column's cell checkboxes (`checkbox` options, `checkboxVariant`, and the `checkbox`, `checkboxControl` and `checkboxIndicator` slots).
- **Sorting:** clicking the checkbox or its label does not sort. Click the sort arrow beside it (or the empty part of the header cell) to sort.
- **Custom header:** if the column also has a `headerRenderer`, that is used and `headerCheckbox` is ignored. `headerCheckbox` does nothing on columns that are not `type: "boolean"`.

### 6.11 Styling

#### Whole grid

```tsx
<DataGrid className="rounded-xl shadow-lg" style={{ maxWidth: 900 }} ... />
```

#### Parts of the grid

`classNames` and `styles` take the same keys. Each key is a part ("slot") of the grid:

| Slot | Element |
| --- | --- |
| `root` | Outer container |
| `toolbar` | Bar holding the search box and your `toolbar` content |
| `search` | Global search input |
| `scroll` | Scrolling wrapper around the table |
| `table` | The `<table>` |
| `thead` | The `<thead>` |
| `headerRow` | The row of column headers |
| `headerCell` | Each column header (`<th>`) |
| `filterIndicator` | Each column's filter indicator button |
| `filterPopup` | The filter popup (drawn in `document.body`) |
| `filterInput` | The default filter text box in the popup |
| `tbody` | The `<tbody>` |
| `row` | Each body row |
| `cell` | Each body cell (`<td>`) |
| `editor` | The default text editor input |
| `validationPopup` | The red validation message above a cell (drawn in `document.body`) |
| `empty` | The "no rows" cell |
| `footer` | The pagination bar (both top and bottom) |
| `rowCount` | The "1–10 of 200" text |
| `pageInfo` | The "Page 1 of 20" text |
| `pageSize` | The rows-per-page `<select>` |
| `pagination` | Wrapper around the page-size menu and buttons |
| `toolButton` | Toolbar buttons (Columns, Export, Retry) |
| `exportMenu` | The "Export" button when several formats are offered (in addition to `toolButton`) |
| `sortIndicator` | The wrapper of the arrow in a sortable header |
| `skeleton` | The shimmering bars of the loading skeleton |
| `pageButton` | Each first/previous/next/last button |
| `checkbox` | Root of each checkbox in a `type: "boolean"` column |
| `checkboxControl` | The checkbox's button or input |
| `checkboxIndicator` | The span inside the `"button"` / `"tick"` checkboxes |

#### Tailwind

```tsx
<DataGrid
  className="rounded-2xl border-0 shadow-xl ring-1 ring-slate-200"
  classNames={{
    toolbar: "bg-slate-50 px-4 py-3",
    search: "rounded-full border-slate-300 px-4",
    headerCell: "bg-slate-900 text-xs uppercase tracking-wider text-slate-100",
    row: "hover:bg-indigo-50",
    footer: "bg-slate-50 text-slate-500",
    pageButton: "rounded-full hover:bg-indigo-100",
  }}
  rowClassName={(row) => (row.status === "inactive" ? "opacity-50" : "")}
/>
```

You do not need to add the library to Tailwind's `content` setting, because the class names live in your own code.

The grid's built-in CSS is written with `:where()`, which gives it zero specificity. That means any class you add, Tailwind utilities included, overrides it without `!important`.

#### Inline styles

```tsx
<DataGrid
  style={{ border: "2px solid #111", borderRadius: 0 }}
  styles={{
    headerCell: { background: "#111", color: "#ffe66d" },
    footer: { background: "#ffe66d" },
  }}
  rowStyle={(row) => (row.status === "pending" ? { background: "#fff7cc" } : {})}
/>
```

When both are given, `style` wins over `styles.root`.

#### Per column and per cell

`className` and `style` style a whole column (its header and every cell). The `header*` and `cell*` options target only one part:

```tsx
{
  field: "salary",
  className: "font-mono text-slate-700",     // header and every cell (Tailwind)
  style: { letterSpacing: 0.3 },            // header and every cell (inline)
  headerClassName: "text-right",
  headerStyle: { minWidth: 120 },
  cellClassName: ({ value }) => (Number(value) > 100000 ? "font-bold text-green-600" : ""),
  cellStyle: ({ value }) => (value === null ? { color: "#9ca3af" } : {}),
}
```

#### Striped rows

```tsx
<DataGrid striped />                                   // default shading
<DataGrid stripeColors={["#fef3c7", "#e0f2fe"]} />     // your two colours (implies striped)
```

Rows alternate between the two colours, starting with the first. `stripeColors` sets `--rg-stripe-a` and `--rg-stripe-b` on the grid. You can also set those variables in your own CSS or theme, and turn on `striped`. Hovering a row still highlights it (`--rg-row-hover`).

#### Row animation

Rows animate when they appear and when they leave. It is on by default (a slide up, and a slide up and fade out). The important part is that **rows are matched by their id (`getRowId`)**, so the grid never replays the animation on rows that stay:

- A **new row** adds itself to the list with the "in" animation, while every other row stays exactly where it is.
- A **removed row** (deleted, or hidden by a search or filter) stays on screen for a moment, plays the "out" animation where it was, then goes. The rows around it do not move until it is gone.
- Changing the **page** (or the page size) replaces the rows at once with the "in" animation: it would be odd to show the old page leaving.
- Sorting moves rows without animating them.

```tsx
<DataGrid animateRows={false} />                                         // turn it off
<DataGrid rowAnimation="zoom" />                                         // zoom in, zoom out
<DataGrid rowAnimation={{ enter: "slide-left", exit: "fade" }} />        // mix the two directions
<DataGrid rowAnimation={{ enter: "bounce", exit: "none" }} />            // "none": rows just disappear
<DataGrid rowAnimation="flip-x" rowAnimationDuration={600} rowAnimationStagger={60} />
```

The built-in animations (each has an "in" and an "out" version):

| Name | In | Out |
| --- | --- | --- |
| `"fade"` | fades in | fades out |
| `"slide-up"` (default) | rises from below | floats up |
| `"slide-down"` | drops from above | sinks down |
| `"slide-left"` | slides in from the left | slides out to the left |
| `"slide-right"` | slides in from the right | slides out to the right |
| `"zoom"` | grows from small | shrinks away |
| `"flip-x"` | flips up around its horizontal axis | flips away |
| `"flip-y"` | swings in around its vertical axis | swings out |
| `"rotate"` | turns and scales in | turns and scales out |
| `"skew"` | slides in leaning over | slides out leaning over |
| `"blur"` | comes into focus | blurs away |
| `"bounce"` | drops in and bounces | hops and jumps out |
| `"none"` | no animation | removed at once |

Use a row id that does not change: `getRowId={(row) => row.id}`. Without it the grid uses the row's position as its id, and removing a row from the middle makes every row after it look different, so the wrong row animates out.

Tuning: `rowAnimationDuration` (default 380 ms; exits take 80%), `rowAnimationStagger` (default 28 ms between rows that appear together, up to 24 rows). The same values exist as CSS variables on the grid: `--rg-row-duration`, `--rg-row-exit-duration` and `--rg-row-stagger`, so you can also set them in your own CSS. Visitors who ask their system for reduced motion get no animation, and rows leave at once. Animation is also off while `virtualize` is on.

#### Custom row animation

Pass your own CSS class to replace the built-in animation: `rowAnimationClassName` for rows that arrive and `rowExitAnimationClassName` for rows that leave. The class should set `animation`; an exit class should end in the hidden state and keep it (`forwards`). Every row also gets the CSS variable `--rg-i` (its position among the rows that appear or leave together, 0 to 24), so a delay of `calc(var(--rg-i) * 40ms)` makes rows come one after another.

```css
@keyframes fade-left { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
@keyframes fade-right { to { opacity: 0; transform: translateX(24px); } }
.row-fade-left  { animation: fade-left 0.45s ease-out both; animation-delay: calc(var(--rg-i, 0) * 45ms); }
.row-fade-right { animation: fade-right 0.3s ease-in forwards; }
```

```tsx
<DataGrid rowAnimationClassName="row-fade-left" rowExitAnimationClassName="row-fade-right" ... />
```

Both can be functions of the row, for example to flash new rows:

```tsx
<DataGrid rowAnimationClassName={(row) => (row.isNew ? "row-flash" : "row-fade-left")} ... />
```

With Tailwind, define the keyframes in your config and use the utility, for example `rowAnimationClassName="animate-fade-in-left [animation-delay:calc(var(--rg-i)*40ms)]"`.

- A custom class replaces the built-in animation of its direction only: you can customise just the entrance and keep the built-in exit, or the reverse.
- A leaving row is removed when its animation ends (or after 2.5 seconds if your class has none).
- `animateRows={false}` turns every row animation off, custom or not.
- Reduced motion: the built-in animations stop for people who ask for it. Your own class is yours to handle: wrap it in `@media (prefers-reduced-motion: no-preference) { ... }`.

#### What does `classNames={{ cell: "border border-teal-400 py-2" }}` do?

`classNames` adds your own CSS classes to named parts of the grid. The key is the part (a **slot**), and the value is the class string. `cell` is the slot for **every body cell** (`<td>`) in every column. So this:

```tsx
<DataGrid classNames={{ cell: "border border-teal-400 py-2" }} ... />
```

adds those three Tailwind classes to each body cell:

| Class | Effect |
| --- | --- |
| `border` | A 1px border on all four sides of every cell, drawn on top of the grid's normal line under each row (`border-collapse` merges neighbouring borders into a grid of lines) |
| `border-teal-400` | Makes that border teal |
| `py-2` | Vertical padding of 0.5rem (8px) top and bottom, replacing the default 9px. The horizontal padding (12px) is unchanged |

It works with no `!important` because the library's own CSS has zero specificity, so any class you add wins. The header cells are not affected (use `classNames.headerCell`), and neither is a single column (use that column's `cellClassName`, see below). The inline-style twin is `styles`: `styles={{ cell: { border: "1px solid #2dd4bf", paddingBlock: 8 } }}`.

Other slots work the same way: `root`, `toolbar`, `search`, `table`, `thead`, `headerRow`, `headerCell`, `tbody`, `row`, `cell`, `editor`, `validationPopup`, `empty`, `footer`, and so on (the full list is in the slot table below).

**Where each kind of class goes**

| You want to style | Use |
| --- | --- |
| Every body cell | `classNames.cell` / `styles.cell` |
| Every header cell | `classNames.headerCell` / `styles.headerCell` |
| Whole rows, or some rows | grid `rowClassName` / `rowStyle` (a string or a function of the row) |
| One column (header and cells) | column `className` / `style` |
| One column's body cells | column `cellClassName` / `cellStyle` (a string or a function of the cell) |
| One column's header | column `headerClassName` / `headerStyle` |

#### Width

The grid is `width: 100%` of its container by default (it never overflows it: `max-width: 100%; min-width: 0`). To make it narrower, give it a width through `className` (`max-w-3xl`) or `style` (`{ maxWidth: 900 }`).

#### Plain CSS class reference

If you prefer writing CSS, these class names are stable.

| Class | Element |
| --- | --- |
| `.rg-grid` | Root |
| `.rg-grid__toolbar`, `.rg-grid__search` | Toolbar and search box |
| `.rg-grid__scroll`, `.rg-grid__table`, `.rg-grid__thead`, `.rg-grid__tbody` | Table structure |
| `.rg-grid__tr` | Every row |
| `.rg-grid__th`, `.rg-grid__th--sortable`, `.rg-grid__th-content`, `.rg-grid__sort` | Header cells and sort arrow |
| `.rg-grid__filter-btn`, `.rg-grid__filter-btn--active`, `.rg-grid__filter-btn--open`, `.rg-grid__filter-dot` | Filter indicator button and its default dot |
| `.rg-grid-popup`, `.rg-grid__filter-input`, `.rg-grid__filter-clear` | Filter popup (in `document.body`), its text box and Clear button |
| `.rg-grid__row`, `.rg-grid__row--stripe-a`, `.rg-grid__row--stripe-b`, `.rg-grid__row--enter`, `.rg-grid__row--clickable` | Body rows |
| `.rg-grid__td`, `.rg-grid__td--editable`, `.rg-grid__td--editing` | Body cells |
| `.rg-grid__editor`, `.rg-grid__editor--invalid`, `.rg-grid__custom-editor` | Editors |
| `.rg-grid__empty` | Empty state |
| `.rg-grid__checkbox-cell` | Wrapper around a checkbox in a boolean column (the checkbox's own classes start with `.rg-checkbox`, see [Checkbox](#5-checkbox)) |
| `.rg-grid__footer`, `.rg-grid__footer--top` | Pagination bar (`data-position="top"` or `"bottom"`) |
| `.rg-grid__count`, `.rg-grid__pagination`, `.rg-grid__page-size-label`, `.rg-grid__page-size`, `.rg-grid__page-btn`, `.rg-grid__page-info` | Pagination parts |
| `.rg-grid__toolbar-left`, `.rg-grid__toolbar-actions` | The two halves of the toolbar (search and selected count / buttons) |
| `.rg-grid__tool-btn`, `.rg-grid__selected-count` | Toolbar buttons and the "N selected" label |
| `.rg-grid__select-cell`, `.rg-grid__row--selected` | Row-selection checkbox cell and a selected row |
| `.rg-grid__pinned`, `.rg-grid__pinned--left`, `.rg-grid__pinned--right`, `.rg-grid__pinned--edge` | Pinned cells (the edge class marks the last left / first right one) |
| `.rg-grid__resizer` | The column resize handle |
| `.rg-grid__sort-order` | The priority number next to a sort arrow in multi-column sort |
| `.rg-grid--virtual`, `.rg-grid__spacer` | Virtualized grid and its spacer rows |
| `.rg-grid__skeleton`, `.rg-grid__skeleton-row`, `.rg-grid__skeleton-cell` | Loading placeholder bar, row and (custom) cell |
| `.rg-cal`, `.rg-cal__head`, `.rg-cal__nav`, `.rg-cal__title`, `.rg-cal__grid`, `.rg-cal__dow`, `.rg-cal__foot`, `.rg-cal__link` | The calendar: frame, month bar and arrows, weekday names, footer buttons |
| `.rg-cal__day`, `.rg-cal__day--today`, `.rg-cal__day--selected`, `.rg-cal__day--in-range`, `.rg-cal__day--range-start`, `.rg-cal__day--range-end`, `.rg-cal__day--outside` | A day button and its states |
| `.rg-grid__error` | The error message cell (with the Retry button) |
| `.rg-grid__filter-fields`, `.rg-grid__filter-field`, `.rg-grid__filter-options`, `.rg-grid__filter-empty` | Controls inside the filter popup (number, date, select) |


### 6.12 Nested fields

A column's `field` can point into nested objects with dot notation:

```tsx
interface Person {
  id: number;
  name: string;
  contact: { email: string; phone: string };
  address: { city: string };
}

const columns: ColumnDef<Person>[] = [
  { field: "name" },
  { field: "contact.email", headerName: "Email", filterable: true },
  { field: "contact.phone", headerName: "Phone" },
  { field: "address.city", headerName: "City" },
];
```

- **TypeScript checks the path.** `field` is typed `FieldPath<Person>`: `"contact.phone"` is accepted, `"contact.fax"` is a type error. It follows up to 5 levels deep, and arrays and dates are treated as plain values.
- **Everything uses the path:** display, global search, filters, sorting, editing, `valueFormatter`, `cellRenderer` (`value`, `field`), and boolean columns and select-all headers (`"prefs.newsletter"`).
- **Editing never mutates your data.** Saving `contact.phone` copies `row` and `row.contact` and replaces the value, so the original objects are left alone. A missing level on the way is created. `onCellEdit` reports `field: "contact.phone"` and the updated row.
- **A missing level reads as empty.** If `row.contact` is `undefined`, the cell is blank and sorts last. No error is thrown.
- A key that really contains a dot (`{ "a.b": 1 }`) is read as that literal key first.
- `__proto__`, `prototype` and `constructor` are never read or written through a path.
- `getRowId`, `onRowClick` and other callbacks work as before.

### 6.13 Row selection

Off by default. `rowSelection` adds a checkbox column on the left.

```tsx
<DataGrid columns={columns} rows={rows} getRowId={(r) => r.id} rowSelection />
```

| Value | Behaviour |
| --- | --- |
| `true` or `"multiple"` | Many rows. The header has a select-all checkbox. Shift+click selects a range |
| `"single"` | One row at a time (selecting another replaces it). No select-all checkbox |

- Selected rows get the class `rg-grid__row--selected`, the colour `--rg-selected-bg` and `aria-selected="true"`.
- Selection is kept **by row id**, so it survives paging, sorting, searching and filtering. Pass `getRowId` so ids are stable.
- The **select-all checkbox** in the header acts on every selectable row that matches the current search and filters, **across all pages**. It shows a dash while only some of them are selected.
- **Shift+click** on a row's checkbox selects (or clears) everything between it and the last row you clicked, as shown on screen. Disabled rows in between are skipped.
- A "N selected" count appears in the toolbar (when a toolbar is shown) and in the pagination bar.

**Reading the selection** (`onSelectionChange` receives the ids and the row objects):

```tsx
function Page() {
  const [selection, setSelection] = useState<RowSelection<Person>>({ ids: [], rows: [] });

  return (
    <>
      <button disabled={!selection.ids.length} onClick={() => deletePeople(selection.ids)}>
        Delete {selection.ids.length} people
      </button>
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        rowSelection
        onSelectionChange={setSelection}
      />
    </>
  );
}
```

**Controlled selection.** Pass `selectedRowIds` and keep it up to date from `onSelectionChange`:

```tsx
const [ids, setIds] = useState<(string | number)[]>([2, 4]);

<button onClick={() => setIds([])}>Clear</button>
<DataGrid rowSelection selectedRowIds={ids} onSelectionChange={(s) => setIds(s.ids)} ... />
```

Or start with some rows selected and let the grid manage it: `defaultSelectedRowIds={[2, 4]}`.

**Rows that cannot be selected.** Return `false` from `isRowSelectable`. The row's checkbox is disabled, select-all skips it and Shift ranges pass over it:

```tsx
<DataGrid rowSelection isRowSelectable={(row) => row.status !== "archived"} ... />
```

**Single selection**, for a master / detail layout:

```tsx
const [current, setCurrent] = useState<Person | null>(null);

<DataGrid
  rowSelection="single"
  getRowId={(r) => r.id}
  onSelectionChange={(s) => setCurrent(s.rows[0] ?? null)}
  ...
/>
{current && <PersonDetails person={current} />}
```

**From outside the grid**, with `apiRef` (see [6.19](#619-export-and-the-api)):

```tsx
const api = useRef<DataGridApi<Person> | null>(null);

<button onClick={() => api.current?.selectAll()}>Select all</button>
<button onClick={() => api.current?.clearSelection()}>Clear</button>
<button onClick={() => console.log(api.current?.getSelectedRows())}>Log selection</button>
<DataGrid rowSelection apiRef={api} ... />
```

**Combined with other features.** Row selection works together with pinning (the checkbox column is pinned automatically when any column is pinned left), virtualization, keyboard navigation, and CSV export (`scope: "selected"`).

**In server-side mode** the grid only holds the current page, so it remembers every row it has seen. `onSelectionChange` and `getSelectedRows()` return those remembered rows, including ones selected on pages you have left. Select-all selects the rows of the page that is loaded.

### 6.14 Controlled state

Search, filters, sort, page and selection can each be **uncontrolled** (the grid keeps the state; the default) or **controlled** (you pass the value and the change callback).

| State | Value prop | Change callback | Initial value (uncontrolled) |
| --- | --- | --- | --- |
| Search text | `search` | `onSearchChange(text)` | |
| Column filters | `filters` | `onFiltersChange(filters)` | |
| Sort | `sort` | `onSortChange(sort)` | `defaultSort` |
| Page (zero-based) | `page` | `onPageChange(page)` | page 0 |
| Page size | | `onPageSizeChange(size)` | `pageSize` |
| Selection | `selectedRowIds` | `onSelectionChange({ ids, rows })` | `defaultSelectedRowIds` |

**Rules.**

- Pass the value **and** its callback. A value without a callback makes that piece of state read-only.
- You may control some pieces and leave the rest to the grid.
- The page goes back to 0 automatically whenever the search, a filter, the sort or the page size changes. In a controlled grid you receive that through `onPageChange(0)`.

**Example: keep the grid in sync with the URL** so a page can be bookmarked and the Back button works:

```tsx
import { useSearchParams } from "react-router-dom";

function PeopleGrid() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get("page") ?? 0);
  const search = params.get("q") ?? "";

  const update = (changes: Record<string, string | null>) =>
    setParams((p) => {
      for (const [k, v] of Object.entries(changes)) v === null ? p.delete(k) : p.set(k, v);
      return p;
    });

  return (
    <DataGrid
      columns={columns}
      rows={rows}
      searchable
      pagination
      page={page}
      onPageChange={(p) => update({ page: String(p) })}
      search={search}
      onSearchChange={(q) => update({ q: q || null })}
    />
  );
}
```

**Example: buttons outside the grid**

```tsx
const [page, setPage] = useState(0);
const [search, setSearch] = useState("");

<button onClick={() => setPage(2)}>Go to page 3</button>
<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search outside the grid" />
<DataGrid searchable pagination pageSize={5} page={page} onPageChange={setPage} search={search} onSearchChange={setSearch} ... />
```

**Example: saved views.** Remember a user's filters and sort between visits:

```tsx
const [filters, setFilters] = useState<Record<string, FilterValue>>(() => JSON.parse(localStorage.getItem("filters") ?? "{}"));
const [sort, setSort] = useState<SortModel[]>(() => JSON.parse(localStorage.getItem("sort") ?? "[]"));

useEffect(() => localStorage.setItem("filters", JSON.stringify(filters)), [filters]);
useEffect(() => localStorage.setItem("sort", JSON.stringify(sort)), [sort]);

<DataGrid filters={filters} onFiltersChange={setFilters} sort={sort} onSortChange={setSort} ... />
```

### 6.15 Server-side mode

When your data lives on a server, switch on `serverSide`. The grid then **does not sort, filter, search or page the rows itself**. It shows the `rows` you give it (the current page) and tells you what to fetch.

```tsx
<DataGrid
  serverSide
  columns={columns}
  rows={rows}               // only the current page
  rowCount={total}          // total rows on the server, for "1–10 of 237" and the page count
  pagination
  searchable
  onQueryChange={load}
/>
```

`onQueryChange(query)` is called **on mount and whenever the query changes**: the sort, the search text (after `queryDebounce` ms), a filter (after `filterDebounce` ms when typed), the page or the page size. The query is:

```ts
interface GridQuery {
  sort: SortModel[];                      // [{ field: "salary", direction: "desc" }]
  filters: Record<string, FilterValue>;   // only active ones, by field
  search: string;                         // trimmed
  page: number;                           // zero-based
  pageSize: number;
}
```

Filter values have the shapes from [6.5](#65-searching-and-filtering): a string for text / exact, `{ min, max }` for number, `{ from, to }` for date, an array for select. Only columns marked `sortable` appear in `sort`.

**Loading is caught from a function.** If `onQueryChange` returns a promise, the grid shows the [loading skeleton](#616-loading-skeleton) until the promise settles. If it rejects, the grid shows `errorMessage` with a **Retry** button that runs the same query again. You do not manage any `loading` state.

```tsx
function PeopleGrid() {
  const [rows, setRows] = useState<Person[]>([]);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (q: GridQuery) => {
    const res = await fetch("/api/people?" + new URLSearchParams({
      page: String(q.page),
      pageSize: String(q.pageSize),
      search: q.search,
      sort: JSON.stringify(q.sort),
      filters: JSON.stringify(q.filters),
    }));
    if (!res.ok) throw new Error("Request failed");   // -> error row with Retry
    const body = await res.json();
    setRows(body.rows);
    setTotal(body.total);
  }, []);

  return (
    <DataGrid
      serverSide
      columns={columns}
      rows={rows}
      rowCount={total}
      getRowId={(r) => r.id}
      pagination
      searchable
      onQueryChange={load}
      errorMessage="Could not reach the server."
    />
  );
}
```

**Ignoring stale answers.** The grid ignores the *loading state* of an older query when a newer one has started, but it cannot know which response **you** store. Cancel old requests with `AbortController`, or compare a counter:

```tsx
const controller = useRef<AbortController>();

const load = useCallback(async (q: GridQuery) => {
  controller.current?.abort();                         // cancel the previous request
  controller.current = new AbortController();
  const res = await fetch(url(q), { signal: controller.current.signal });
  const body = await res.json();
  setRows(body.rows);
  setTotal(body.total);
}, []);
```

An aborted `fetch` rejects with an `AbortError`. If you do not want that to show the error row, catch it: `catch (e) { if ((e as Error).name !== "AbortError") throw e; }`.

**Using a data library.** Anything that returns a promise works:

```tsx
// the grid calls your function; you call the library
const load = (q: GridQuery) => queryClient.fetchQuery({ queryKey: ["people", q], queryFn: () => api.people(q) })
  .then((res) => { setRows(res.rows); setTotal(res.total); });
```

**Forcing the loading state.** If your loading flag lives somewhere else (a hook, a store), pass `loading` and it replaces the promise-based state:

```tsx
const { data, isFetching } = useQuery(...);
<DataGrid serverSide rows={data?.rows ?? []} rowCount={data?.total} loading={isFetching} onQueryChange={setQuery} />
```

**Refreshing** after your data changed (for example after deleting a row) runs the last query again:

```tsx
api.current?.refresh();
```

**Debounce.** Typing in the search box waits `queryDebounce` milliseconds (250 by default) after the last keystroke, and typing in a column filter waits `filterDebounce` (300 by default, also settable per column), so fast typing makes one request, not one per letter. Set either to `0` for instant queries. Select checkboxes, date pickers, sorting and paging query immediately.

**Server mode and the other features.**

- Selection, [CSV export of selected rows](#619-export-and-the-api) and keyboard navigation work on the loaded page.
- With `scope: "filtered"` the CSV contains the rows currently loaded (the current page), because the grid does not have the rest.
- `defaultSort` is sent in the first query. `multiSort` lets users send several sort columns.
- `onQueryChange` is the only place the grid asks for data. Without `serverSide`, the grid never calls it.

### 6.16 Loading skeleton

While loading, the body shows **placeholder rows** with shimmering bars instead of data. The header, toolbar and footer stay in place, and the grid root gets `aria-busy="true"`. When the promise from `onQueryChange` settles (or `loading` turns `false`), the real rows appear.

```tsx
<DataGrid serverSide onQueryChange={load} loadingRows={8} ... />
```

- `loadingRows` is how many placeholder rows to draw. Default: the page size (at most 20), or 5 without pagination.
- With `rowSelection` the checkbox column shows a small bar too.
- Bar widths vary slightly from row to row so the placeholder does not look like identical stripes.
- Colours come from `--rg-skeleton-a` and `--rg-skeleton-b`. Each theme sets them. The shimmer stops when the user has "reduce motion" turned on.
- Style the bars with `classNames.skeleton` / `styles.skeleton` (they are `<span class="rg-grid__skeleton">`).

**A custom skeleton for each row.** Pass a component as `skeletonRow`. It is drawn once per placeholder row, inside a single cell that spans the whole row, and receives `{ rowIndex, columns }`:

```tsx
function PersonSkeleton({ rowIndex }: SkeletonRowProps<Person>) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "4px 0" }}>
      <span className="avatar-skeleton" />
      <span style={{ display: "grid", gap: 6, flex: 1 }}>
        <span className="line-skeleton" style={{ width: `${40 + ((rowIndex * 17) % 30)}%` }} />
        <span className="line-skeleton" style={{ width: "25%" }} />
      </span>
    </div>
  );
}

<DataGrid serverSide onQueryChange={load} skeletonRow={PersonSkeleton} loadingRows={6} ... />
```

You can reuse the built-in shimmer in your own placeholder by giving your elements the class `rg-grid__skeleton`:

```tsx
function RowSkeleton({ columns }: SkeletonRowProps<Person>) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns.length}, 1fr)`, gap: 16 }}>
      {columns.map((c) => <span key={c.field} className="rg-grid__skeleton" style={{ width: "70%" }} />)}
    </div>
  );
}
```

Define the skeleton component at module level (not inline in render), like every other custom component.

**Showing it without a server.** `loading` works in a normal grid too, for example while a parent fetches `rows`:

```tsx
<DataGrid columns={columns} rows={rows} loading={isLoading} />
```

**The error state.** If the promise from `onQueryChange` rejects, the body shows `errorMessage` (default "Could not load the data.") and a Retry button. Style it with `.rg-grid__error`:

```tsx
<DataGrid serverSide onQueryChange={load} errorMessage={<strong>The server is not answering.</strong>} ... />
```

### 6.17 Resize, pin and hide columns

All of these are opt-in. Moving columns by dragging is covered in [6.43](#643-moving-columns-by-dragging-their-headers), groups in [6.44](#644-column-groups-a-master-header-above-columns) and moving rows in [6.46](#646-moving-rows-by-dragging).

**Resizing.** Add `resizable: true` to a column. A drag handle appears on its right edge. Drag it, or use a touch or pen: it uses pointer events.

```tsx
const columns: ColumnDef<Employee>[] = [
  { field: "name", resizable: true, minWidth: 100 },
  { field: "email", resizable: true, minWidth: 140, maxWidth: 480 },
  { field: "id", width: 70 },                       // no handle: fixed
];
```

- On the first drag the grid fixes every column at the width it has at that moment (so nothing jumps) and switches the table to `table-layout: fixed`.
- `minWidth` and `maxWidth` limit the drag. Without a `minWidth`, a resizable column can be dragged all the way to 0 (see below).
- Widths live inside the grid and are not saved. To remember them, store the `width` you want per column yourself.

**Dragging a column down to width 0.** Drag the handle left until the column is closed (it snaps shut within 8px of the edge). The header text and cells disappear, and a thin **double bar** `||` stays on the boundary, so users can see that a column is hidden there. Drag the bar to the right to open the column again, or double-click it to restore the column's `width` (150px if it has none).

```tsx
const columns: ColumnDef<Employee>[] = [
  { field: "name", resizable: true },                       // can be dragged to 0
  { field: "email", resizable: true, minWidth: 80 },        // stops at 80px, never closes
  { field: "phone", resizable: true, collapsible: false },  // stops at 60px, never closes
];
```

| Setting | Effect |
|---|---|
| `resizable: true` | The column can be dragged down to 0 |
| `minWidth: 80` | The drag stops at 80px (the column cannot close) |
| `collapsible: false` | The column stops at 60px (or `minWidth`) and never closes |

Colour of the double bar: `--rg-collapsed-marker` (default: the text colour). The `rg-grid__col--collapsed` class is on the header and cells of a closed column, and `rg-grid__resizer--collapsed` is on the bar:

```css
:root { --rg-collapsed-marker: #dc2626; }
.rg-grid__resizer--collapsed { cursor: pointer; }
```

A closed column is only hidden, not removed: it is still in the data, in exports and in `onViewChange`. To remove it from the grid for good use `hidden` / the column menu ([6.17](#617-resize-pin-and-hide-columns)).

**Pinning.** Add `pinned: "left"` or `"right"` to keep a column visible while the rest scrolls sideways. Pinned columns are moved to the edges (left-pinned first, right-pinned last), keep their order among themselves, and have an opaque background.

```tsx
const columns: ColumnDef<Employee>[] = [
  { field: "id", width: 70, pinned: "left" },
  { field: "name", width: 160, pinned: "left" },    // sits next to ID
  { field: "email", width: 280 },
  { field: "department", width: 200 },
  { field: "salary", width: 160 },
  { field: "status", width: 120, pinned: "right" }, // always at the right edge
];

<DataGrid columns={columns} rows={rows} />          // scroll sideways: ID, Name and Status stay put
```

The row-selection checkbox column is pinned too when any column is pinned left. A thin shadow line (`.rg-grid__pinned--edge`) marks where pinned columns end. Give pinned columns an explicit `width` for the cleanest look. Pinning needs the grid to be narrower than its columns, which happens when the columns' widths add up to more than the container.

Colours: `--rg-pinned-bg` and `--rg-pinned-header-bg`. Stripes, hover and selection are layered on top.

**Showing and hiding.** Switch on `columnMenu` for a "Columns" button with a checkbox per column:

```tsx
<DataGrid
  columnMenu
  onColumnVisibilityChange={(hiddenFields) => localStorage.setItem("hidden", JSON.stringify(hiddenFields))}
  columns={[
    { field: "id", hideable: false },               // always visible, not listed
    { field: "name" },
    { field: "email" },
    { field: "notes", hidden: true },               // starts hidden
  ]}
  rows={rows}
/>
```

- `hidden: true` starts a column hidden. The menu shows it unchecked.
- `hideable: false` keeps a column out of the menu, so it cannot be hidden.
- The last visible column cannot be hidden.
- Hidden columns are skipped by search, keyboard navigation and CSV export (unless `includeHidden`).

### 6.18 Keyboard

Switch on `keyboardNavigation` to move between cells with the keyboard. The grid has **one tab stop**: Tab enters the body at the last cell you used (or the first one), and the arrow keys move from there. Tab again leaves the grid.

| Key (on a cell) | Action |
| --- | --- |
| Arrow keys | Move one cell |
| Home / End | First / last column of the row |
| Ctrl+Home / Ctrl+End | First cell of the first row / last cell of the last row |
| Page Up / Page Down | Move 10 rows |
| Enter / F2 | Start editing (editable cells) |
| Any character | Start editing and replace the value (text and number cells) |

Other keys, always available:

| Where | Key | Action |
| --- | --- | --- |
| Header | Enter / Space | Sort by this column (sortable columns) |
| Editor | Enter | Save, edit the cell below |
| Editor | Shift+Enter | Save, edit the cell above |
| Editor | Tab / Shift+Tab | Save, edit the next / previous cell |
| Editor | Esc | Cancel |
| Filter popup | Esc | Close |
| Text filter box | Enter | Close the popup |

With `virtualize`, moving past the visible window scrolls the target row into view before focusing it, so you can arrow through 20,000 rows. Combined with `maxHeight`, the focused cell is scrolled into view.

```tsx
<DataGrid keyboardNavigation editable maxHeight={420} columns={columns} rows={rows} />
```

Without `keyboardNavigation`, cells are reachable with Tab (editable cells) or the mouse, as before.

### 6.19 Export and the API

**The export button.** Switch on `exportable` for an "Export CSV" button in the toolbar. It downloads what the user sees: the visible columns, in order, for every row matching the search and filters (across all pages).

```tsx
<DataGrid exportable ... />                                                   // downloads export.csv
<DataGrid exportable={{ filename: "employees" }} ... />                        // employees.csv
<DataGrid exportable={{ filename: "page-1", scope: "page" }} ... />            // only the current page
<DataGrid exportable={{ scope: "selected" }} rowSelection ... />               // only the selected rows
```

**More formats: Excel, JSON and PDF.** List the formats you want and the button becomes an "Export" menu:

```tsx
<DataGrid
  rowSelection
  pagination
  exportable={{ filename: "employees", formats: ["csv", "xlsx", "json", "pdf"] }}
  columns={columns} rows={rows} getRowId={(r) => r.id}
/>
```

The menu has two parts. **Rows to export** lets the user pick *Visible rows* (what is on screen: the current page), *All matching rows* (every page; only offered with `pagination`) or *Selected rows* (only offered with `rowSelection`, and disabled while nothing is selected). Each choice shows how many rows it covers. **Download as** has one button per format. The menu remembers the last choice. With a single format (the default `["csv"]`) you get the plain "Export CSV" / "Export Excel" / "Export JSON" / "Export PDF" button instead, using `scope` from `exportable`.

| Format | What you get | Needs |
| --- | --- | --- |
| `"csv"` | Text of the displayed values, opens in any spreadsheet | nothing |
| `"xlsx"` | A real Excel workbook: bold coloured header row that stays in place while you scroll, auto-filter, sized columns, real numbers, real dates and real booleans | nothing (written by the library itself) |
| `"json"` | An array of objects, one per row, with real numbers and booleans and ISO dates (`"2026-11-05"`) | nothing |
| `"pdf"` | A paged table with an optional title, header, footer and "Page 1 of 3" | `jspdf` and `jspdf-autotable` (and `html2canvas` for a header / footer element), given in `pdf.libraries` |

The same exports are available from code, for your own buttons:

```tsx
const api = useRef<DataGridApi<Employee> | null>(null);
<DataGrid apiRef={api} rowSelection ... />

api.current?.exportXlsx({ scope: "selected", filename: "picked", sheetName: "Picked" });
api.current?.exportJson({ scope: "visible", jsonKeys: "header", jsonIndent: 0 });
await api.current?.exportPdf({ scope: "filtered", pdf: { title: "All employees" } });
await api.current?.exportAs("csv", { scope: "page" });          // any format by name

const json: string = api.current!.getJson({ scope: "filtered" });       // build without downloading
const blob: Blob = await api.current!.getXlsx();                        // e.g. upload it to your server
const pdf: Blob = await api.current!.getPdf();
const csv: string = api.current!.getCsv();
```

`exportXlsx` and `exportPdf` return promises. They **reject** when something goes wrong (a missing library, for instance), so `try / catch` them in your own code. The toolbar menu catches errors for you and sends them to `onExportError`:

```tsx
<DataGrid
  onExportError={(error, format) => toast.error(`${format} export failed: ${error.message}`)}
  exportable={{ formats: ["csv", "pdf"] }}
/>
```

**Which rows.** `scope` accepts `"filtered"` (default), `"visible"` or `"page"` (the same: the rows on screen) and `"selected"`. A page export continues the row numbers of a `sequence` column (page 2 starts at 11) unless the column has `sequenceRestartEachPage`.

**What each format writes.** CSV and PDF write the displayed text (`valueFormatter` applied, `Yes` / `No` for booleans, dates as `YYYY-MM-DD`). Excel and JSON write real values: a number column stays a number (`52000`, not `"$52,000"`), a boolean column stays `true` / `false`, a date column is a real Excel date, a column with a `valueFormatter` that changes text (for example codes shown as names) writes the shown text. A column's `exportValue(value, row)` overrides all of this in every format.

#### PDF header and footer

`pdf.title`, `pdf.header` and `pdf.footer` each accept **a string, a React element, a function, or a React component**. The header and footer appear on every page; the title once, above the table (or above the chart in a chart's PDF).

```tsx
// A string. {page}, {pages} and {date} are replaced on each page.
<DataGrid
  exportable={{
    formats: ["pdf"],
    pdf: {
      title: "Employee list",
      header: "Acme Corporation, People report ({date})",
      footer: "Confidential, page {page} of {pages}",
    },
  }}
/>
```

```tsx
// A component: a logo, colours, borders, anything you can style. Images and inline styles work.
import logo from "./logo.png";

<DataGrid
  exportable={{
    formats: ["pdf"],
    pdf: {
      header: (
        <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "3px solid #4f46e5", paddingBottom: 6 }}>
          <img src={logo} alt="" width={40} height={40} style={{ borderRadius: 8 }} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, color: "#312e81" }}>Acme Corporation</div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>People &amp; Culture report</div>
          </div>
        </div>
      ),
      footer: <div style={{ textAlign: "center", fontSize: 11, color: "#6b7280" }}>Confidential. Do not share.</div>,
    },
  }}
/>
```

```tsx
// A function: called for every page with { page, pages, date, rows }. Return a string or an element.
pdf: {
  title: ({ date, rows }) => `Employee list: ${rows.length} people (${date})`,
  header: ({ page }) => (page === 1 ? "Acme Corporation" : "Acme Corporation (continued)"),
  footer: ({ page, pages }) => `Page ${page} of ${pages}`,
}

// A component: it receives the same values as props, so it can use hooks, be a class, memo() or forwardRef()
function Letterhead({ page, pages, date }: PdfPageContext) {
  const theme = useTheme();                         // hooks are fine: it is rendered as a real component
  return <div style={{ color: theme.primary }}>Acme · {date} · page {page}/{pages}</div>;
}
pdf: { header: Letterhead, footer: "Confidential" }
```

A function is first called as a plain function; if that throws (what a component with hooks or a class does), it is rendered as a component instead. A component or element result is drawn with `html2canvas` (a string result is plain text and needs nothing extra). A component is rendered on its own, outside your app, so it cannot read your React context (theme provider, i18n); pass what it needs through its props or a closure.

An element is drawn off-screen, turned into a picture with `html2canvas`, and placed on each page, shrunk to fit the page width and `maxImageHeight` (default 90 pt) with its proportions kept. A few things to know about elements:

- They fill the page width, so lay them out with `display: flex` and `justify-content` inside (the `headerAlign` / `footerAlign` options move strings, not elements).
- They are drawn once, so they cannot show the page number. Use a string footer for "page 2 of 5", or both: an element header and a string footer.
- Images must be loadable from the page: your own assets, data URLs, or servers that allow cross-origin use (CORS). Otherwise the browser blocks the picture.
- Inline styles and plain CSS classes work. Very new CSS features may not be supported by `html2canvas`.

Other `pdf` options:

| Option | Default | Meaning |
| --- | --- | --- |
| `libraries` | | **Required.** `{ jsPDF, autoTable, html2canvas? }` or a function returning them (see Installation) |
| `title` | | A heading above the table on the first page: a string, or a React element (drawn to a picture like `header`, needs `html2canvas` in `libraries`; `style.titleColor` / `titleSize` apply to strings only) |
| `header`, `footer` | | A string or element, on every page |
| `headerAlign`, `footerAlign` | `"left"`, `"center"` | Where a **string** goes: `"left"`, `"center"`, `"right"` |
| `orientation` | `"auto"` | `"portrait"`, `"landscape"`, or `"auto"` (landscape when there are more than 6 columns) |
| `pageSize` | `"a4"` | `"a3"`, `"a4"`, `"a5"`, `"letter"`, `"legal"` |
| `margin` | `36` | Points around the page (72 points = 1 inch): a number, or `{ top, right, bottom, left }` |
| `fontSize` | `9` | Table text size in points |
| `tableTheme` | `"striped"` | `"striped"`, `"grid"` or `"plain"` |
| `headColor`, `headTextColor` | `"#4f46e5"`, `"#ffffff"` | Colours of the table's header row (any CSS colour) |
| `matchGridStyle` | `false` | Copy the grid's on-screen look into the PDF. See [PDF styling](#pdf-styling) |
| `style` | | Colours, stripes, borders, padding, page background, per-column looks. See [PDF styling](#pdf-styling) |
| `autoTableOptions` | | Raw options for jspdf-autotable, merged last, for anything not covered |
| `pageNumbers` | `true` | "Page 1 of 3" in the bottom right |
| `maxImageHeight` | `90` | Tallest header / footer picture, in points |
| `fontName`, `beforeRender` | | Use another font (see below) |

jsPDF's built-in fonts cover Western European letters. For other alphabets (Arabic, Chinese, ...) register a font in `beforeRender` and name it in `fontName`:

```tsx
pdf: {
  fontName: "NotoSans",
  beforeRender: (doc) => {
    doc.addFileToVFS("NotoSans.ttf", notoSansBase64);   // your font file as base64
    doc.addFont("NotoSans.ttf", "NotoSans", "normal");
  },
}
```

#### PDF styling

By default the PDF has its own look (indigo header, light stripes). Two ways to change it, and they combine.

**1. Copy the grid's look, only when you ask.** `matchGridStyle: true` reads the grid as it is on screen when the export runs: the header's background and text colour, the text colour and size of the rows, the two stripe colours (with `striped`), the row borders, and the grid's own background (which matters for dark themes). It reads real elements, so it follows `theme`, Tailwind classes and your CSS. Without the option nothing is read.

```tsx
<DataGrid theme="midnight" striped exportable={{ formats: ["pdf"], pdf: { libraries, matchGridStyle: true } }} />
```

Fonts are not copied: jsPDF cannot use a web font without its file (see `fontName`).

**2. Set it yourself with `style`.** Every field is optional, and colours are any CSS colour (`"#4f46e5"`, `"rgb(79,70,229)"`, `"tomato"`).

```tsx
pdf: {
  libraries,
  margin: { top: 60, right: 30, bottom: 50, left: 30 },
  tableTheme: "grid",                                  // "striped" | "grid" | "plain"
  style: {
    pageBackground: "#0f172a",                         // colour behind everything, on every page
    headColor: "#f59e0b",
    headTextColor: "#111827",
    stripeColors: ["#1e293b", "#334155"],              // rows alternate between these two
    bodyTextColor: "#e2e8f0",
    borderColor: "#475569",
    borderWidth: 0.4,                                  // points
    cellPadding: { top: 6, bottom: 6, left: 8, right: 8 },
    fontSize: 10,
    columns: {                                         // per column, by its `field`
      salary: { fontStyle: "bold", textColor: "#fbbf24", align: "right" },
      name: { width: 120 },
    },
  },
}
```

| `style` field | Meaning |
| --- | --- |
| `headColor`, `headTextColor`, `headFontSize`, `headFontStyle` | The table's header row (`headFontStyle`: `"normal"`, `"bold"` (default), `"italic"`, `"bolditalic"`) |
| `bodyColor` | Background of every body row (when there are no `stripeColors`) |
| `stripeColors` | `[colorA, colorB]`: rows alternate, starting with A |
| `bodyTextColor` | Text colour of body rows |
| `borderColor`, `borderWidth` | Lines between cells (points) |
| `cellPadding` | Space inside cells: a number or `{ top, right, bottom, left }`. Default 4 |
| `minRowHeight` | Smallest row height in points |
| `fontSize`, `fontName` | Table text size (default 9) and a font you registered |
| `pageBackground` | Paper colour. Header, footer, title and table text turn light by themselves when it is dark |
| `textColor`, `titleColor`, `titleSize` | Header / footer / page-number text, and the `title` |
| `margin` | Same as the `margin` option |
| `columns` | `{ [field]: { width, align, textColor, backgroundColor, fontStyle, fontSize } }`. `width` is points, `"auto"` or `"wrap"` |

**Which wins.** Weakest to strongest: built-in defaults, the grid's look (`matchGridStyle`), the flat options (`headColor`, `fontSize`, `margin`, ...), then `style`. So you can copy the grid and still force one colour:

```tsx
pdf: { matchGridStyle: true, style: { headColor: "#0f766e" } }     // the grid's look, but a teal header
```

**Anything else.** `autoTableOptions` is handed to jspdf-autotable last, and its `styles`, `headStyles`, `bodyStyles`, `alternateRowStyles` and `margin` are merged key by key into ours:

```tsx
pdf: { autoTableOptions: { rowPageBreak: "avoid", didParseCell: (data) => { if (data.column.index === 5 && Number(data.cell.raw.replace(/\D/g, "")) > 100000) data.cell.styles.textColor = [220, 38, 38]; } } }
```

Header and footer *elements* are drawn on the page's colour, so they blend into a `pageBackground`.

#### Export options

| `ExportOptions` | Default | Meaning |
| --- | --- | --- |
| `filename` | `"export"` | File name without the extension |
| `scope` | `"filtered"` | `"filtered"` all rows matching search and filters, `"visible"` / `"page"` the rows on screen, `"selected"` the selected rows |
| `includeHidden` | `false` | Also write hidden columns |
| `sanitize` | `true` | CSV only: put an apostrophe in front of text starting with `=`, `+`, `-` or `@`, so Excel does not run it as a formula |
| `formats` | `["csv"]` | The formats the toolbar offers: any of `"csv"`, `"xlsx"`, `"json"`, `"pdf"` |
| `sheetName` | `"Sheet1"` | Excel only: the worksheet's name |
| `jsonKeys` | `"field"` | JSON only: use each column's `"field"` or its `"header"` text as the key |
| `jsonIndent` | `2` | JSON only: spaces of indentation (`0` for one line) |
| `pdf` | | PDF only: an object, or an array of objects for several layouts ([6.72](#672-several-pdf-layouts-pdf-as-an-array-and-the-checkbox-character)) |
| `pdfPreset` | `0` | With a `pdf` array, from code: which layout to use (position or `id`) |

**What goes in the file.** The header row uses the column header names. Cell values are the displayed text (the result of `valueFormatter`, `Yes` / `No` for booleans), except that dates are written as `YYYY-MM-DD`. Numbers therefore export formatted (`$52,000`) unless you give an `exportValue`. To decide a column's value yourself, add `exportValue`:

```tsx
{
  field: "status",
  exportValue: (value) => String(value).toUpperCase(),          // ACTIVE
}
{
  field: "salary",
  valueFormatter: ({ value: v }) => `$${v.toLocaleString()}`,              // shown as $52,000
  exportValue: (v) => v,                                        // exported as 52000, so a spreadsheet can add it up
}
```

The file starts with a byte-order mark so Excel reads accents and non-Latin text correctly. Commas, quotes and line breaks inside values are quoted.

**The API.** Pass a ref as `apiRef` to call methods from outside the grid:

```tsx
const api = useRef<DataGridApi<Employee> | null>(null);

<DataGrid apiRef={api} rowSelection ... />

api.current?.exportCsv({ filename: "selected", scope: "selected" });   // download
const text = api.current?.getCsv();                                     // the CSV as a string
```

| Method | Does |
| --- | --- |
| `getCsv(options?)` | Returns the CSV text without downloading it |
| `exportCsv(options?)` | Downloads a CSV file |
| `undo()` / `redo()` / `canUndo()` / `canRedo()` / `clearHistory()` | Undo history ([6.51](#651-undo-and-redo)) |
| `addRow(row?, { index?, position? })` / `deleteRows(ids?)` | Add and delete rows ([6.54](#654-add-and-delete-rows)) |
| `getState()` / `setState(partial)` / `resetState()` | The layout as data ([6.56](#656-remember-the-layout-statekey-getstate-setstate)) |
| `expandRow(id)` / `collapseRow(id)` / `expandAllGroups()` / `collapseAllGroups()` | Openable rows and row groups ([6.53](#653-open-a-row-renderdetail-and-group-rows-groupby)) |
| `autoSizeColumn(field)` / `autoSizeColumns()` | Fit to content ([6.57](#657-fit-a-column-to-its-content)) |
| `getColumnGroups()` / `setColumnGroups(groups \| null)` / `setColumnOrder(fields \| null)` | Column order and groups ([6.45](#645-moving-columns-and-groups-and-moving-columns-in-and-out-of-groups)) |
| `getSelectedRows()` | The selected row objects |
| `getSelectedRowIds()` | The selected ids |
| `selectAll()` | Selects every selectable row matching the search and filters |
| `clearSelection()` | Clears the selection |
| `refresh()` | Runs the last query again (`serverSide` only) |

**Sending the CSV somewhere else** (upload, email) instead of downloading:

```tsx
const csv = api.current!.getCsv({ scope: "selected" });
await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "text/csv" }, body: csv });
```

**Your own button** next to the built-in ones:

```tsx
<DataGrid
  apiRef={api}
  toolbar={<button className="rg-grid__tool-btn" onClick={() => api.current?.exportCsv({ filename: "all", includeHidden: true })}>Export everything</button>}
  ...
/>
```

### 6.20 Virtualization

For tens of thousands of rows, switch on `virtualize`. Only the rows in (and just around) the scroll window are in the DOM; empty spacer rows stand in for the rest, so the scroll bar still reflects the full data.

```tsx
<DataGrid
  virtualize
  rowHeight={40}          // every row must be exactly this tall
  maxHeight={480}         // the grid scrolls inside this height (400 if you give none)
  overscan={8}            // extra rows drawn above and below
  columns={columns}
  rows={twentyThousandRows}
  getRowId={(r) => r.id}
  searchable
/>
```

- **Fixed row height.** Rows are laid out as `rowHeight` pixels each and cell text does not wrap (long text is cut off). Set `rowHeight` to fit your content.
- Use it without `pagination` so everything scrolls in one list. Sorting, search and filters still work on the whole data set.
- Row animation is skipped while virtualizing, because rows come and go as you scroll.
- Keyboard navigation, selection and editing all work. Moving focus to a row outside the window scrolls it into view first.
- Choose a `rowHeight` that suits your padding: 40 is right for the default cell padding.

```tsx
// 50,000 rows, searchable, selectable, keyboard friendly
<DataGrid virtualize rowHeight={36} maxHeight="70vh" searchable rowSelection keyboardNavigation theme="graphite" ... />
```

### 6.21 Accessibility

- The table has `role="grid"`. Sortable headers are focusable, expose `aria-sort`, and work with Enter and Space. Columns that are not sortable are not focus stops.
- Editable cells are focusable (`tabindex="0"`). With `keyboardNavigation` the body has a single tab stop and arrow keys move between cells ([6.18](#618-keyboard)).
- The search box, filter indicators (`aria-haspopup="dialog"`, `aria-expanded`), filter popups (`role="dialog"`), the Columns menu, editors, page buttons and page-size menu have `aria-label`s. Filter inputs are named after their column ("Minimum Budget", "Due from"). Checkboxes in columns with an empty header are named after the field.
- Selected rows have `aria-selected="true"`. Row checkboxes are named "Select row N", and the header one "Select all rows".
- The "N selected" count is a status region (`role="status"`).
- While loading, the grid has `aria-busy="true"` and the placeholder rows are hidden from assistive technology. The error message has `role="alert"`.
- Invalid editors set `aria-invalid="true"`.
- The shimmer and row animations stop when the system has "reduce motion" turned on.
- Custom components you supply (renderers, editors, skeleton rows, indicators) are responsible for their own accessibility.

### 6.22 TypeScript

All types are exported:

```ts
import type {
  // grid and columns
  DataGridProps, ColumnDef, DataGridApi, GridTheme, GridSlot, FieldPath,
  // cells, editors, headers
  CellParams, CellEditEvent, CellEditorProps, CellEditableParams, HeaderRendererProps, MoveDirection,
  // sorting, paging
  SortModel, SortDirection, PaginationPosition,
  // filters
  FilterType, FilterValue, FilterOption, NumberRangeFilter, DateRangeFilter, FilterRendererProps, FilterIndicatorProps,
  // selection, server, export, loading
  RowSelection, GridQuery, ExportOptions, SkeletonRowProps,
  // checkbox
  ColumnCheckboxOptions, CheckboxProps, CheckboxVariant, CheckboxSlot,
} from "react-gridix";
```

Typing tips:

```tsx
const columns: ColumnDef<Employee>[] = [ ... ];       // field is checked against Employee (dot paths too)
function Cell({ row }: CellParams<Employee>) { ... }   // row is typed as Employee

const api = useRef<DataGridApi<Employee> | null>(null);           // typed apiRef
const [sel, setSel] = useState<RowSelection<Employee>>({ ids: [], rows: [] });
const [filters, setFilters] = useState<Record<string, FilterValue>>({});

// narrowing a filter value yourself (for example when building a server query)
function toParams(f: Record<string, FilterValue>) {
  return Object.entries(f).map(([field, v]) => {
    if (typeof v === "string") return `${field}~${v}`;                 // text / exact
    if (Array.isArray(v)) return `${field}=${v.join(",")}`;            // select
    if ("min" in v || "max" in v) return `${field}:${(v as NumberRangeFilter).min ?? ""}..${(v as NumberRangeFilter).max ?? ""}`;
    return `${field}:${(v as DateRangeFilter).from ?? ""}..${(v as DateRangeFilter).to ?? ""}`;   // date
  });
}
```

### 6.23 Recipes

**Read-only grid**

```tsx
<DataGrid columns={columns} rows={rows} />   // editable, sortable, searchable... all default to off
```

**A typical admin table**

```tsx
<DataGrid
  columns={columns}              // sortable / filterable chosen per column
  rows={rows}
  getRowId={(r) => r.id}
  searchable
  pagination
  rowSelection
  columnMenu
  exportable={{ filename: "users" }}
  striped
  theme="lavender"
/>
```

**Currency column that accepts "$1,200" when typed**

```tsx
{
  field: "salary",
  type: "number",
  align: "right",
  sortable: true,
  valueFormatter: ({ value: v }) => (v == null ? "" : money.format(v)),
  valueParser: (text) => Number(text.replace(/[$,]/g, "")),
  validate: (v) => Number.isFinite(v),
}
```

(The editor opens with the raw number, such as `52000`. The parser only matters if the user types symbols.)

**Only one column editable**

```tsx
<DataGrid columns={[{ field: "id" }, { field: "notes", editable: true }]} />
```

**Lock rows after approval**

```tsx
{ field: "amount", editable: ({ row }) => !row.approved }
```

**Scrolling grid with sticky header**

```tsx
<DataGrid maxHeight="60vh" ... />
```

**Highlight a row based on its data**

```tsx
<DataGrid rowClassName={(row) => (row.overdue ? "bg-red-50" : "")} />
```

**Overdue dates in red**

```tsx
{
  field: "due",
  type: "date",
  cellStyle: ({ value }) => (value && String(value) < new Date().toISOString().slice(0, 10) ? { color: "#dc2626" } : {}),
}
```

**Status as a coloured badge, with an exact filter**

```tsx
const Badge = ({ value }: CellParams<Task>) => <span className={`badge badge-${value}`}>{String(value)}</span>;

{ field: "status", sortable: true, filterable: true, filterType: "select", cellRenderer: Badge }
```

**Delete the selected rows**

```tsx
const [rows, setRows] = useState(initial);
const [ids, setIds] = useState<(string | number)[]>([]);

<button disabled={!ids.length} onClick={() => { setRows((r) => r.filter((x) => !ids.includes(x.id))); setIds([]); }}>
  Delete {ids.length}
</button>
<DataGrid rows={rows} columns={columns} getRowId={(r) => r.id} rowSelection selectedRowIds={ids} onSelectionChange={(s) => setIds(s.ids)} />
```

**Bulk edit the selected rows** (`onRowsChange` gives the whole array back):

```tsx
const markDone = () => setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, status: "done" } : r)));
```

**Choose the page size once and remember it**

```tsx
<DataGrid pagination pageSize={Number(localStorage.getItem("ps")) || 25} onPageSizeChange={(n) => localStorage.setItem("ps", String(n))} />
```

**A fast, big, read-only table**

```tsx
<DataGrid virtualize rowHeight={32} maxHeight="80vh" animateRows={false} searchable columns={columns} rows={hugeArray} getRowId={(r) => r.id} />
```

**An infinite-looking server table with a dark theme**

```tsx
<DataGrid serverSide pagination searchable multiSort theme="aurora" columns={columns} rows={rows} rowCount={total} onQueryChange={load} />
```

### 6.24 Filter comparisons

A text filter normally means "contains". Switch on `filterOperators` on a column and its popup gets a drop-down on top, so the user chooses **how** to compare:

| Choice | A row passes when its text... |
| --- | --- |
| Contains | has the typed text anywhere |
| Does not contain | does not have it anywhere |
| Equals | is exactly the typed text |
| Not equal | is anything else |
| Starts with | begins with it |
| Does not start with | does not begin with it |
| Ends with | ends with it |
| Does not end with | does not end with it |

All comparisons ignore upper / lower case. Changing the choice filters straight away; typing waits for `filterDebounce` as usual.

```tsx
const columns: ColumnDef<User>[] = [
  { field: "name", filterable: true, filterOperators: true },                    // all eight
  { field: "email", filterable: true,
    filterOperators: ["contains", "startsWith", "endsWith", "equals"],            // only these four
    filterOperator: "startsWith" },                                              // selected first
  { field: "department", filterable: true },                                     // no drop-down: always "contains"
];
```

- It is **off by default**. A column without `filterOperators` shows just the box and always means "contains" (or "equals" for `filterType: "exact"`).
- It applies to text columns (`filterType` `"text"` or `"exact"`). It does nothing for number, date or select filters, nor when you supply your own `filterRenderer`.
- Pass `true` for all eight, or a list to offer fewer. The list keeps the order shown above. `filterOperator` sets the first choice (default `"contains"`).
- Keyboard: focus the drop-down, then Up / Down open it and move, Enter or Space choose, Esc closes just the list.

**The filter value.** With `filterOperators` on, the column's filter is an object, not a string: `{ operator: "startsWith", value: "ann" }` (type `TextFilter`). You see it in `filters` / `onFiltersChange` (controlled mode) and in the `serverSide` query, where your API applies it:

```tsx
onQueryChange={async (query) => {
  const nameFilter = query.filters.name;           // string, or { operator, value } when filterOperators is on
  const { operator, value } = typeof nameFilter === "string" ? { operator: "contains", value: nameFilter } : nameFilter;
  // ... translate to your database: operator "startsWith" -> LIKE 'value%'
}}
```

Controlled filters work the same way, and a plain string is still accepted (it is read as "contains"):

```tsx
<DataGrid filters={{ name: { operator: "notContains", value: "test" } }} onFiltersChange={setFilters} ... />
```

### 6.25 Sort indicator

The arrow in sortable headers can be changed. The default is the small text arrow (▲ ▼ ↕). Two other choices:

```tsx
<DataGrid sortIndicator="arrow" ... />                 // a smooth arrow that turns around
<DataGrid sortIndicator={MyIndicator} ... />           // your own component
// Note: an unsorted column always shows the default ↕; your indicator (or "arrow") appears once the column is sorted.
<DataGrid sortIndicatorRotate={false} ... />           // switch off the smooth turn of the default ▲ and of your own component
// The default ▲ and your own component turn half a turn on every sort change (always the same way, 0.28s,
// speed: --rg-sort-turn, off for reduced motion). Use sortIndicatorRotate={false} if your component animates itself.
```

**`"arrow"`** is an SVG arrow. Ascending points up, descending points down, and "not sorted" is a dim up arrow. When the sort changes it **rotates smoothly** (a CSS transition of `--rg-sort-turn`, default `0.28s`, off for reduced motion). It always keeps turning the same way (up, down, back up), so each click is one clean half-turn. With several sorted columns it shows each column's priority number.

**Your own component** receives `{ column, direction, priority }`: `direction` is `"asc"`, `"desc"` or `null`, and `priority` is 1, 2, ... when several columns are sorted. The grid keeps the component mounted in the same place, so a CSS `transition` on it animates between states. Define it outside any component:

```tsx
import { SortArrow, type SortIndicatorProps } from "react-gridix";

// Reuse the rotating arrow with your own size and colour
function BigArrow({ direction }: SortIndicatorProps<User>) {
  return <SortArrow direction={direction} size={18} style={{ color: "tomato" }} />;
}

// Or draw anything, turned with CSS
function Chevron({ direction }: SortIndicatorProps<User>) {
  return (
    <span style={{ display: "inline-block", transition: "transform .3s", transform: direction === "desc" ? "rotate(180deg)" : "none", opacity: direction ? 1 : 0.3 }}>
      ⌃
    </span>
  );
}

<DataGrid sortIndicator={BigArrow} columns={columns} rows={rows} />
```

A single column can use its own: `{ field: "name", sortable: true, sortIndicator: "arrow" }`. The wrapper `<span>` has the `sortIndicator` slot (`classNames={{ sortIndicator: "..." }}`) and a `data-direction` attribute (`asc`, `desc` or `none`) you can style.

### 6.26 Custom empty state

When there are no rows to show, the grid draws `emptyMessage` (default "No rows to show"). For more than a sentence, pass a component with `emptyComponent`. It replaces the message and receives:

| Prop | Meaning |
| --- | --- |
| `reason` | `"no-data"` when the grid was given no rows, `"no-results"` when the search or filters hide them all |
| `search` | The search text (empty when none) |
| `filters` | The active filters, by field |
| `columns` | The visible columns |
| `clearAll()` | Clears the search and all filters, which brings the rows back |

```tsx
import type { EmptyStateProps } from "react-gridix";

function NothingHere({ reason, clearAll, search }: EmptyStateProps<User>) {
  if (reason === "no-data") {
    return (
      <div style={{ textAlign: "center" }}>
        <img src="/empty-box.svg" alt="" width={96} />
        <h3>No users yet</h3>
        <button onClick={openAddUserDialog}>Add the first user</button>
      </div>
    );
  }
  return (
    <div style={{ textAlign: "center" }}>
      <h3>Nothing matches{search ? ` "${search}"` : ""}</h3>
      <button onClick={clearAll}>Clear search and filters</button>
    </div>
  );
}

<DataGrid emptyComponent={NothingHere} columns={columns} rows={users} />
```

- It is drawn inside one full-width table cell (class `rg-grid__empty rg-grid__empty--custom`, slot `empty`), so `classNames={{ empty: "py-10" }}` still works.
- Define the component outside render so it keeps its identity (and its state).
- While loading, the skeleton is shown, not this. After a failed load, the error message and Retry button are shown.
- When rows are removed with an exit animation, the component appears once the last row has left.
- Keep using `emptyMessage` for a plain sentence. `emptyComponent` wins when both are set.

### 6.28 Column widths

`width` takes a number (pixels) or any CSS length. `minWidth` and `maxWidth` limit the column.

```tsx
const columns = [
  { field: "id",    header: "ID",    width: 70 },        // 70 px
  { field: "name",  header: "Name",  width: "30%" },     // a share of the grid
  { field: "email", header: "Email", width: "16rem" },   // any CSS length
  { field: "notes", header: "Notes", minWidth: 200 },    // no width: takes the space that is left
];
```

- When any column has a `width`, the grid uses a fixed table layout, so the browser takes your widths literally.
- If **every** column has a numeric width, the table is exactly as wide as their sum (it does not stretch).
- Columns without a `width` share the remaining space.
- Dragging a column border still works and overrides the starting width (limited by `minWidth` / `maxWidth`).

### 6.29 Sticky toolbar and header, and scroll bars

**With an inner scroll box** (`maxHeight`) the header already stays at the top and the toolbar and footer stay outside the scrolling part:

```tsx
<DataGrid rows={rows} columns={columns} maxHeight="60vh" />
```

**While the whole page scrolls** (optional, off by default):

```tsx
<DataGrid rows={rows} columns={columns} stickyToolbar stickyHeader />

// Under a fixed top bar of your own that is 64px tall
<DataGrid rows={rows} columns={columns} stickyToolbar stickyHeader stickyOffset={64} />

// Only the header
<DataGrid rows={rows} columns={columns} stickyHeader stickyOffset="4rem" />
```

The header sits right under the toolbar when both are sticky. In this mode the grid has no scroll box of its own, so a table wider than the page overflows: give the columns widths that fit (see 6.28). It is ignored when `maxHeight` or `virtualize` is set, because those already scroll inside the grid.

**Scroll bars inside the grid** are thin by default. Use `scrollbar` to change them:

```tsx
<DataGrid scrollbar="thin" />     // default: slim bar
<DataGrid scrollbar="auto" />     // the browser's normal bar
<DataGrid scrollbar="hidden" />   // no bar, scrolling still works
<DataGrid scrollbar="custom" />   // no style from the grid: your CSS applies
```

Colours of the thin bar come from CSS variables:

```css
.my-grid {
  --rg-scrollbar-thumb: #6366f1;     /* the moving part */
  --rg-scrollbar-track: #eef2ff;     /* the rail */
  --rg-scrollbar-width: auto;        /* thin | auto | none */
}
```

Full control (size, rounded ends, hover colour) with `scrollbar="custom"`:

```tsx
<DataGrid scrollbar="custom" classNames={{ scroll: "my-scroll" }} />
```

```css
.my-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.my-scroll::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 999px; }
.my-scroll::-webkit-scrollbar-thumb:hover { background: #475569; }
.my-scroll { scrollbar-width: thin; scrollbar-color: #94a3b8 transparent; } /* Firefox */
```

The list of options in a `filterType: "select"` popup scrolls without showing a scroll bar.

### 6.30 Very narrow columns and text overflow

Any `width` from 1 upward is honored. Widths under 40 also drop the side padding of that column, so `width: 1` really is 1px wide (cells have 5px 7px padding by default, see 6.35). Use `overflow` to choose what happens to text that does not fit (header and cells):

```tsx
const columns = [
  { field: "color", header: "",     width: 6 },                          // a thin strip (cut off: "clip" is the default under 40)
  { field: "id",    header: "ID",   width: 50 },                         // wraps onto new lines by default when a width is set
  { field: "name",  header: "Name", width: 120, overflow: "ellipsis" },  // "Alexander Ha..."
  { field: "notes", header: "Notes", width: 200, overflow: "wrap" },     // breaks lines, even inside a word
  { field: "code",  header: "Code", width: 80,  overflow: "clip" },      // cut off without dots
];
```

Tip: show the full text in a tooltip with a cell renderer, `cellRenderer: ({ value }) => <span title={String(value)}>{String(value)}</span>`.

### 6.31 Skeleton on the first render (refresh, server rendering)

In server-side mode (`serverSide` with `onQueryChange`) the grid starts in the loading state, so the skeleton is in the server-rendered HTML and in the first paint after a refresh. If you control loading yourself, start with `true` so the first render already shows it:

```tsx
// Fetching in your own code: start as loading, not false
const [loading, setLoading] = useState(true);
useEffect(() => { fetchRows().then(setRows).finally(() => setLoading(false)); }, []);

<DataGrid rows={rows} columns={columns} loading={loading} loadingRows={8} />
```

### 6.32 Skeleton per column

Give a column its own placeholder with `skeleton`. It replaces the default bar (and the grid's `skeletonRow`) for that column; the other columns keep the default bar.

```tsx
import type { ColumnDef, SkeletonCellProps } from "react-gridix";

// A round avatar placeholder with a text line beside it
const UserSkeleton = ({ rowIndex }: SkeletonCellProps) => (
  <div className="flex items-center gap-2 animate-pulse">
    <span className="h-8 w-8 rounded-full bg-gray-200" />
    <span className="h-3 rounded bg-gray-200" style={{ width: 60 + (rowIndex % 3) * 20 }} />
  </div>
);

const columns: ColumnDef<User>[] = [
  { field: "name",   headerName: "Name",   skeleton: UserSkeleton },   // custom placeholder
  { field: "email",  headerName: "Email" },                        // default bar
  { field: "status", headerName: "Status", skeleton: () => <span className="inline-block h-5 w-14 rounded-full bg-gray-200" /> },
];

<DataGrid rows={rows} columns={columns} loading={loading} loadingRows={8} />
```

If any column has a `skeleton`, the grid's whole-row `skeletonRow` is not used (it draws one wide cell, which cannot be mixed with per-column cells).

### 6.33 Client-side loading (skeleton, empty, data)

You do not need your own `loading` flag. There are two ways to let the grid handle it.

**A. `loadRows`: the grid runs your fetch.** It shows the skeleton on the first render (also on the server), then the rows, or "No rows to show" when the answer is `[]`, or an error with a Retry button when the promise rejects.

```tsx
const columns: ColumnDef<User>[] = [{ field: "name", header: "Name" }, { field: "email", header: "Email" }];

// Always the same function: no useEffect, no loading state
const loadUsers = async () => {
  const res = await fetch("/api/users");
  if (!res.ok) throw new Error("HTTP " + res.status);   // a rejected promise shows the error + Retry
  return (await res.json()) as User[];
};

<DataGrid columns={columns} loadRows={loadUsers} loadingRows={8} />
```

Run it again when something of yours changes, or from code:

```tsx
// Reload whenever categoryId changes
<DataGrid columns={columns} loadRows={() => fetchUsers(categoryId)} loadRowsKey={categoryId} />

// Reload from a button
const api = useRef<DataGridApi<User> | null>(null);
<button onClick={() => api.current?.reload()}>Refresh</button>
<DataGrid columns={columns} loadRows={loadUsers} apiRef={api} />
```

**Several values at once.** `loadRows` is one function, so it can use as many variables as you like. Put them all in `loadRowsKey` (an array or an object) so the grid reloads when any of them changes:

```tsx
const [category, setCategory] = useState("all");
const [status, setStatus] = useState("active");
const [from, setFrom] = useState("2026-01-01");

<DataGrid
  columns={columns}
  loadRows={async () => {
    const q = new URLSearchParams({ category, status, from });
    const res = await fetch("/api/orders?" + q);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }}
  loadRowsKey={[category, status, from]}   // or { category, status, from }
/>
```

The key is compared by its contents, so an inline array or object does not reload on every render.

**B. `rows` stays `undefined` until the data arrives.** Use this with your own state or a query library:

```tsx
const [users, setUsers] = useState<User[]>();           // undefined = not loaded yet
useEffect(() => { fetchUsers().then(setUsers); }, []);

<DataGrid columns={columns} rows={users} />            // skeleton -> rows (or "No rows" for [])

// React Query / SWR: `data` is undefined while loading
const { data } = useQuery({ queryKey: ["users"], queryFn: fetchUsers });
<DataGrid columns={columns} rows={data} />
```

`undefined` or `null` means "not loaded yet" (skeleton); `[]` means "loaded and empty" (empty message). An explicit `loading` prop still overrides all of this.

### 6.34 Column `align`

`align: "left" | "center" | "right"` moves the content of the column in the header and in every cell. It works for text, checkboxes and any component you render (`cellRenderer`, `headerRenderer`), not only for text.

```tsx
const columns: ColumnDef<Order>[] = [
  { field: "name",   header: "Name" },                                  // left (default)
  { field: "status", header: "Status", align: "center" },               // text centered
  { field: "paid",   header: "Paid",   type: "boolean", align: "center" }, // the checkbox is centered
  { field: "total",  header: "Total",  type: "number", align: "right" },   // header and numbers on the right
  {
    field: "actions",
    header: "Actions",
    align: "right",                                                     // your own buttons move too
    cellRenderer: ({ row }) => (
      <div className="flex gap-2">
        <button onClick={() => edit(row)}>Edit</button>
        <button onClick={() => remove(row)}>Delete</button>
      </div>
    ),
  },
];
```

It also works together with `width` and `overflow` (for example a right-aligned column with `overflow: "ellipsis"`). Multi-line text is aligned line by line.

### 6.35 Cell and header padding

Header cells and body cells have **5px 7px** padding by default (3px 5px while a cell is being edited). Change it with CSS variables (on the grid, a parent or your own class), or per column with `style`:

```css
.my-grid {
  --rg-cell-padding: 8px 12px;     /* body cells: vertical horizontal */
  --rg-header-padding: 10px 12px;  /* header cells */
  --rg-cell-edit-padding: 3px 5px; /* a cell while it is edited */
}
```

```tsx
<DataGrid className="my-grid" ... />

// Only one column
{ field: "notes", header: "Notes", style: { padding: "6px 16px" } }
```

### 6.36 PDF row and cell colors from your data

`pdf.rowStyle` colors whole rows from any column's value, and `pdf.cellStyle` colors single cells. Return nothing for rows that keep the normal look (stripes, `bodyColor`). They only change the PDF; for the grid on screen use `rowStyle` / `cellStyle` on the grid and column.

```tsx
<DataGrid
  rows={orders}
  columns={columns}
  exportable={{
    formats: ["pdf"],
    pdf: {
      libraries,
      stripeColors: ["#ffffff", "#f1f5f9"],

      // Whole row, chosen from the row's data
      rowStyle: (row) => {
        if (row.status === "overdue") return { backgroundColor: "#fee2e2", textColor: "#991b1b" };
        if (row.status === "paid")    return { backgroundColor: "#dcfce7", textColor: "#166534" };
        // nothing returned: the stripes stay
      },

      // One cell, chosen from its own value (wins over rowStyle for that cell)
      cellStyle: ({ field, value, row }) => {
        if (field === "total" && Number(value) > 1000) return { fontStyle: "bold", textColor: "#b91c1c" };
      },
    },
  }}
/>
```

Both accept a **function** (decides per row or cell) or a plain **object** (the same look for every body row or cell):

```tsx
pdf: { rowStyle: { textColor: "#111827" }, cellStyle: { fontSize: 9 } }
```

A style can hold `backgroundColor`, `textColor`, `fontStyle` (`"normal" | "bold" | "italic" | "bolditalic"`) and `fontSize`. `cellStyle` receives `{ row, value, field, rowIndex }`; `value` is the raw, unformatted value. Both work with the "visible", "filtered" and "selected" scopes, because the row passed in is the one being exported. If you also pass `autoTableOptions.didParseCell`, it still runs, after these.

### 6.37 PDF: custom body, header, footer and title

`header`, `footer`, `title` and `body` are all optional. Each can be a string, a React element or a function. Leave `body` out and you get the usual table.

```tsx
<DataGrid
  rows={rows}
  columns={columns}
  rowSelection
  exportable={{
    formats: ["pdf"],
    pdf: {
      libraries,                                   // see 6.19 (html2canvas is needed for elements)

      // String: {page}, {pages}, {date} are filled in
      footer: "Page {page} of {pages}",

      // Function: called for every page, so it can show the page number in an element
      header: ({ page, pages, date }) => (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <img src="/logo.png" height={28} />
          <span>{date} - page {page}/{pages}</span>
        </div>
      ),

      // Function of the exported rows
      title: ({ rows }) => `Staff list (${rows.length} people)`,

      // The body: one block per exported row
      body: { render: "{index}. {name} - {email}", rows: "auto" },   // as many per page as fit
    },
  }}
/>
```

**Body forms**

```tsx
// 1. Template string: {field} is that column's text, {index} the row number (1, 2, 3 ...)
body: "{name} <{email}>"            // one block per page (the default is 1 column x 1 row)

// 2. Function: text or a React element for each row
body: (row, index) => `${index + 1}. ${row.name}`
body: (row) => <div style={{ border: "1px solid #ddd", padding: 8 }}><b>{row.name}</b><br />{row.email}</div>

// 3. A component: receives { row, index, count }
const Card = ({ row, index, count }: PdfBodyItemProps<User>) => (
  <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 8 }}>
    <b>{row.name}</b> <small>({index + 1} of {count})</small>
    <div>{row.email}</div>
  </div>
);
body: { component: Card, columns: 2, rows: 4 }   // 8 cards per page

// 4. A fixed grid per page: 2 across and 2 down, 4 blocks on every page
body: { component: Card, columns: 2, rows: 2 }

// 5. Several options at once
body: { render: (row) => row.name, rows: 5, columns: 2, gap: 12 }   // 10 per page
```

**Pages.** Blocks are placed one after the other. When the next block does not fit on the page, or `perPage` blocks are already on it, it moves to a new page. `columns` and `rows` both default to **1**, so by default each page holds one block. `columns` x `rows` is the number of blocks per page (`columns: 2, rows: 2` = 4). Use `rows: "auto"` to put as many lines on a page as fit. If you also give `perPage`, the smaller number wins. `columns` puts blocks side by side (like cards); `perPage` counts blocks, not lines.

| Body option | Meaning | Default |
| --- | --- | --- |
| `render` | Template string or `(row, index) => text / element` | |
| `component` | React component with `{ row, index, count }` | |
| `columns` | Blocks side by side | `1` |
| `rows` | Lines of blocks on one page. `columns: 2, rows: 2` = 4 blocks per page (2 across, 2 down). `"auto"` = as many as fit | `1` |
| `perPage` | A second limit on blocks per page (the smaller of `columns` x `rows` and `perPage` wins) | none |
| `gap` | Space between blocks, in points | `8` |

**Which rows.** A PDF only holds the rows currently shown (`"visible"`) or the selected rows (`"selected"`). If the scope is `"filtered"` (all matching rows) the PDF uses `"visible"`, the rows of the current page.

Notes: elements are drawn to pictures with html2canvas, one per row, so a custom element body for hundreds of rows takes a while; strings need no html2canvas and are fast. `rowStyle` / `cellStyle` and `style.stripeColors` only apply to the table, not to a custom body.

### 6.38 First load and row animations

Rows that appear in an empty grid (the first load, right after the skeleton) just appear. They do not play the enter animation, because the staggered fade-in left blank rows on screen for a moment while the rows waited for their turn. Rows added or removed later, and rows on a new page, still animate as set by `rowAnimation`. To switch animations off completely use `animateRows={false}` or `rowAnimation="none"`; to make them quicker use `rowAnimationDuration` and `rowAnimationStagger`:

```tsx
<DataGrid rowAnimation="fade" rowAnimationDuration={200} rowAnimationStagger={10} ... />
```

### 6.39 `onViewChange` and `getRows`: the sorted and filtered records

`onSortChange` and `onFiltersChange` only report the settings. `onViewChange` gives you the rows themselves, after the search, filters and sort, together with those settings:

```tsx
import type { GridView } from "react-gridix";

<DataGrid
  rows={users}
  columns={columns}
  searchable
  pagination
  onViewChange={(view: GridView<User>) => {
    view.rows;          // the rows on screen now (the current page), your own objects
    view.filteredRows;  // every row matching the search and filters, in the current sort order (all pages)
    view.totalRows;     // view.filteredRows.length
    view.sort;          // [{ field: "age", direction: "desc" }]
    view.filters;       // { name: "ann" }
    view.search;        // "n1"
    view.page;          // 0
    view.pageSize;      // 10

    setMatching(view.filteredRows);   // e.g. keep them for a chart, a total or a "send to all" button
  }}
/>
```

- It fires after a sort, filter, search, page or data change, and once when the grid first shows data.
- It does not fire while the loading skeleton is shown, and not twice for the same content.
- In `serverSide` mode the grid does not sort or filter, so `rows` is whatever your server returned for this page. Use `onQueryChange` for the settings.

To read the rows only when you need them (a button click, a save), use `apiRef`:

```tsx
const api = useRef<DataGridApi<User> | null>(null);

<button onClick={() => console.log(api.current?.getRows())}>Log matching rows</button>   // filtered (default)
api.current?.getRows("visible");    // the current page
api.current?.getRows("selected");   // the selected rows
```

### 6.40 Every row needs its own id

Cells are found, focused and edited by the row's id, so `getRowId` must return a **unique** value for every row:

```tsx
<DataGrid rows={students} getRowId={(s) => s.id} ... />            // good: unique
<DataGrid rows={marks} getRowId={(m) => `${m.studentId}-${m.exam}`} ... />   // several rows per student: combine fields
```

If it returns `undefined`, an empty value, or the same id for several rows, the grid prints a warning in the browser console (`[react-gridix] getRowId ...`) and falls back to an internal id so it keeps working. Before this fallback, a repeated id made every row look like one row: a double-click scrolled to the last cell of the column and editing never started. Fix the cause by returning a unique value; selection and `onCellEdit` report the id you return.

### 6.41 Validation popup above the cell

When an edit is rejected, a red popup with the reason appears above the cell, with a small arrow pointing at it. The editor stays open and turns red, so the user fixes the value and presses Enter again.

`validate(value, row)` may return:

| Return value | Result |
|---|---|
| `true`, `undefined`, `null`, `""` | The value is accepted and saved |
| `false` | Rejected. The popup shows the column's `validationMessage`, or "Invalid value" |
| A non-empty string | Rejected. The popup shows that text |

**Example: messages written per rule**

```tsx
const columns: ColumnDef<Student>[] = [
  {
    field: "name",
    header: "Name",
    // Return the error text, or true when the value is fine
    validate: (v) => (String(v).trim() === "" ? "Name is required" : true),
  },
  {
    field: "age",
    header: "Age",
    type: "number",
    validate: (v) => {
      if (typeof v !== "number") return "Age is required";
      if (v < 18) return "Age must be 18 or more";
      if (v > 120) return "That age looks wrong";
      return true;
    },
  },
  {
    field: "email",
    header: "Email",
    // Plain false: the popup uses validationMessage
    validate: (v) => /^\S+@\S+\.\S+$/.test(String(v)),
    validationMessage: "Enter an email like name@school.com",
  },
];
```

**Messages the grid writes itself** (you do not need `validate` for these):

| Situation | Popup text |
|---|---|
| Text in a `type: "number"` column is not a number | Enter a valid number |
| Text in a `type: "date"` column is not a date | Enter a valid date (YYYY-MM-DD) |
| A date outside `dateMin` / `dateMax` | Pick a date on or after 2020-01-01 (or "on or before", or "between ... and ...") |

**Example: also tell your own system (toast, log)**

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  editable
  onRowsChange={setRows}
  // Fires for every rejected edit. The popup is already shown.
  onValidationError={({ field, value, message, rowId }) => {
    console.warn(`Row ${rowId}, ${field}: "${value}" rejected: ${message}`);
  }}
/>
```

**Behaviour**

- **Position.** The popup is drawn in `document.body`, so a scrolling grid, a sticky header or `overflow: hidden` never cuts it off. It follows the cell while the page or grid scrolls, drops below the cell when there is no room above, and hides when the cell scrolls out of view.
- **When it disappears.** When the user types again, presses Esc, saves a valid value or starts editing another cell. If the user clicks away, the invalid edit is discarded, the old value comes back and the popup stays for about 3.5 seconds so the reason is not lost.
- **Checkboxes and your own components.** `updateValue(value)` in a `cellRenderer` runs the same `validate`. When it is rejected there is no editor to keep open, so the popup shows for about 3.5 seconds above the cell.
- **Header checkboxes** (`headerCheckbox`) skip rows where `validate` rejects the value, without a popup.
- **Screen readers.** The popup has `role="alert"`, and the invalid editor has `aria-invalid="true"`.

**Styling.** CSS variables (set them on the grid, on `body`, or inside a `[data-rg-theme]` block):

```css
:root {
  --rg-validation-bg: #b91c1c;        /* popup and arrow colour (default #dc2626) */
  --rg-validation-text: #fff;         /* text colour (default #fff) */
  --rg-validation-radius: 6px;        /* corner radius (default 8px) */
  --rg-validation-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
}
```

Or use the `validationPopup` slot for a class or inline style:

```tsx
<DataGrid
  classNames={{ validationPopup: "my-error-popup" }}
  styles={{ validationPopup: { fontSize: 14, maxWidth: 360 } }}
  ...
/>
```

```css
/* The class is on the popup itself. It sits in document.body, so write the selector without a grid parent. */
.my-error-popup { font-weight: 600; }
```

### 6.42 Customizing the validation popup, and selecting a cell with one click

**Validation popup, four ways to style it** (from simple to full control):

```css
/* 1. CSS variables, for every popup */
:root { --rg-validation-bg: #92400e; --rg-validation-text: #fff7ed; --rg-validation-radius: 4px; }
```

```tsx
// 2. Per column: a class and/or inline style (an amber warning on one column, red on the others)
{ field: "email", validationClassName: "warn", validationStyle: { background: "#92400e" }, validate: ... }

// 3. For all popups: the `validationPopup` slot
<DataGrid classNames={{ validationPopup: "my-popup" }} styles={{ validationPopup: { fontSize: 14 } }} />

// 4. Your own content inside the popup (icon, bold text, a link). Position and arrow stay.
<DataGrid
  renderValidation={({ message, column }) => (
    <span><b>{column.header}:</b> {message}</span>
  )}
/>
```

The popup is in `document.body`, so write your CSS without a grid parent (`.my-popup { ... }`, not `.my-grid .my-popup`).

**Selecting a cell with one click.** A single click now selects the cell, like Tab or the arrow keys do. It gets a ring when the grid has `keyboardNavigation` (the ring is drawn with `box-shadow`, so a global `outline: none` in your app does not hide it; the cell has the `rg-grid__td--active` class and `:focus`) and does **not** start editing. What happens next:

| You do | Result |
|---|---|
| Click once | The cell is selected, no editor |
| Double-click, Enter or F2 | Starts editing, keeping the old value |
| Start typing | Starts editing with what you typed (like Excel) |
| Arrow keys (with `keyboardNavigation`) | Moves the selection |
| Tab / Shift+Tab | Moves to the next cell |

**The ring and `keyboardNavigation`.** The ring around the selected cell is shown when the grid has `keyboardNavigation`. Without it the grid draws no ring, but a click still selects the cell (typing and Enter work). To see a ring on a grid without `keyboardNavigation`, set its colour, or style the active cell yourself:

```tsx
<DataGrid keyboardNavigation ... />            {/* arrow keys work, the selected cell has a ring */}
<DataGrid ... />                               {/* click selects, no ring */}
```

```css
/* any colour turns the ring on, even without keyboardNavigation */
:root { --rg-active-cell-ring: #059669; }

/* or mark the active cell your own way (works with or without keyboardNavigation) */
.rg-grid__td--active { background: #ecfdf5; font-weight: 600; }
```

```css
/* Change the ring colour, tint the selected cell, or hide the ring */
:root {
  --rg-active-cell-ring: #059669;                 /* ring colour (default: --rg-primary) */
  --rg-active-cell-bg: rgba(5, 150, 105, 0.12);   /* tint, stripes and colours stay visible under it */
  /* --rg-active-cell-ring: transparent;           turns the ring off */
}
```

```css
/* Full control with the class */
.rg-grid__td--active { font-weight: 600; }
```

### 6.43 Moving columns by dragging their headers

Add `reorderableColumns` to let users drag a header to a new position.

```tsx
<DataGrid columns={columns} rows={rows} reorderableColumns />
```

While dragging, the header and its cells fade, a label with the column name follows the pointer, and a bar on a header edge shows where the column will land. Release to drop. Press Esc to cancel. A plain click on a header still sorts it, and a drag never sorts.

| Rule | Detail |
|---|---|
| Mouse and pen | Drag a header. The drag starts after the pointer moved 5px. |
| Touch | A finger can drag a header (headers have `touch-action: none`). Scroll the grid by starting the touch on a cell. The keyboard shortcut, the `columnOrder` prop and `apiRef.setColumnOrder` also work. |
| Keyboard | Focus a header (Tab) and press **Alt+Shift+Left** or **Alt+Shift+Right**. Focus stays on the header. |
| Pinned columns | A column moves only inside its group: pinned left, normal, pinned right. |
| Locked columns | `reorderable: false` on a column: it cannot be dragged, and no move is allowed to push it to another position (so columns cannot be moved across it). |
| Hidden columns | Stay where they are in the order, and keep their place when shown again. |
| Closed columns (width 0) | Cannot be dragged or used as a drop target (see 6.17). |
| Near the edge | Dragging near the left or right edge of the grid scrolls it sideways. |
| Sliding | After a drop, a keyboard move or `setColumnOrder`, the header and cells of every column that changed place slide to the new position (220ms). Set `columnMoveAnimation={400}` for slower or `false` for none. Skipped when the user's system asks for reduced motion. |
| Everything follows | Cells, the Columns menu, CSV / Excel / JSON / PDF exports and `apiRef.getCsv()` all use the new order. |

**Example: the sliding speed**

```tsx
<DataGrid reorderableColumns columnMoveAnimation={400} ... />   {/* slower: 400ms */}
<DataGrid reorderableColumns columnMoveAnimation={false} ... />  {/* no sliding, columns jump */}
```

**Example: lock one column**

```tsx
const columns: ColumnDef<Learner>[] = [
  { field: "learner", headerName: "LEARNER", reorderable: false }, // stays where it is
  { field: "marks.paper_1", headerName: "PAPER 1" },
  { field: "marks.paper_2", headerName: "PAPER 2" },
];
<DataGrid columns={columns} rows={rows} reorderableColumns />
```

**Example: save the order and restore it next time (localStorage)**

```tsx
"use client";
import { useEffect, useState } from "react";

export default function Page() {
  // undefined until the saved order is read (localStorage only exists in the browser)
  const [order, setOrder] = useState<string[] | undefined>();
  useEffect(() => {
    const saved = localStorage.getItem("learner-columns");
    setOrder(saved ? JSON.parse(saved) : []);
  }, []);

  if (order === undefined) return null;
  return (
    <DataGrid
      columns={columns}
      rows={rows}
      reorderableColumns
      columnOrder={order}                       // controlled: the page owns the order
      onColumnOrderChange={(fields) => {
        setOrder(fields);                       // show it
        localStorage.setItem("learner-columns", JSON.stringify(fields)); // keep it
      }}
    />
  );
}
```

**Example: start with an order, let the grid manage it afterwards**

```tsx
<DataGrid columns={columns} rows={rows} reorderableColumns defaultColumnOrder={["learner", "marks.paper_2", "marks.paper_1"]} />
```

Fields that are not listed in `columnOrder` / `defaultColumnOrder` keep their own place, so a column added later does not jump to the front or the end.

**Example: a "Reset order" button**

```tsx
const api = useRef<DataGridApi<Learner> | null>(null);

<button onClick={() => api.current?.setColumnOrder(null)}>Reset column order</button>
<DataGrid apiRef={api} reorderableColumns columns={columns} rows={rows} />

// api.current?.getColumnOrder()  ->  ["learner", "marks.paper_1", ...] in the order shown now
// api.current?.setColumnOrder(["marks.paper_1", "learner"])  // set it from code
```

`setColumnOrder(null)` goes back to the order of the `columns` array. Both calls `onColumnOrderChange`.

**Styling.**

```css
:root {
  --rg-reorder-indicator: #059669;       /* colour of the outline around the faint copy (default: --rg-primary) */
  --rg-drag-gap-bg: rgba(5, 150, 105, .12);  /* the tint of the gap where the column will land */
  --rg-drag-ghost-opacity: 0.5;          /* how faint the copy that follows the pointer is (default 0.6) */
}
.rg-grid__drag-ghost { box-shadow: 0 10px 30px rgba(0,0,0,.35); }  /* the copy of the whole column / row */
.rg-grid__th--dragging, .rg-grid__col--dragging { box-shadow: none; }  /* the gap itself (header and cells) */
```

While a column is dragged the other columns slide aside and leave a **gap**, so you can see exactly where it will land. A faint copy of the whole column (header and the cells on screen) follows the pointer.

### 6.44 Column groups (a master header above columns)

A group is written inside `columns` like a column, with a `headerName` and a list of `children`. The children are ordinary column definitions: the same options, the same nested `field` names, written exactly like the columns outside a group.

```tsx
const columns: Array<ColumnDef<Result> | ColumnGroupDef<Result>> = [
  { field: "learner", headerName: "Learner" },            // a loose column: it spans all header rows
  {
    headerName: "Sciences",                                // the master header
    groupId: "sciences",                                   // optional: a name for events and saving (default: headerName)
    children: [
      { field: "marks.maths", headerName: "Maths", sortable: true },
      { field: "marks.physics", headerName: "Physics", resizable: true },
    ],
  },
  { headerName: "Languages", children: [{ field: "marks.english", headerName: "English" }, { field: "marks.kiswahili", headerName: "Kiswahili" }] },
];

<DataGrid columns={columns} rows={rows} />
```

Sorting, filters, editing, pinning, resizing, the Columns menu and exports all work on the children as on any column, because the grid works with the flat list of children. Exports repeat the master headers as extra header rows ([6.58](#658-group-headers-in-exports)). Groups can contain groups ([6.66](#666-styling-and-configuring-master-headers)).

| Group option | Description |
| --- | --- |
| `headerName` | The text of the master header |
| `groupId` | A unique name. Used by `onColumnGroupsChange`, `columnGroups` and the drag events. Default: `headerName` |
| `children` | The column definitions inside the group |
| `reorderable` | `false` stops users from dragging this master header (default `true`) |
| `className` / `style` | For the master header cell |
| `headerRenderer` | `({ groupId, headerName, fields, collapsed }) => ReactNode`: your own content for the master header. More options: [6.66](#666-styling-and-configuring-master-headers) |

To style every master header at once use `classNames.groupHeader` / `styles.groupHeader` (or the CSS class `.rg-grid__th--group`).

Notes:
- One level of groups is supported. A group inside a group is flattened into the outer one.
- A group header is only as wide as its visible children. Hide all the children (Columns menu) and the master header goes too.
- Pinned columns: pin all the children of a group on the same side and the master header sticks too. Columns can only be moved inside their own zone (pinned-left, normal, pinned-right).
- With groups the table uses `<colgroup>` to take the widths, so `width`, `flex` and resizing keep working.

### 6.45 Moving columns and groups, and moving columns in and out of groups

With `reorderableColumns` on the grid:

```tsx
<DataGrid columns={columns} rows={rows} reorderableColumns />
```

| You drag | What happens |
| --- | --- |
| A child header, sideways | The other columns slide aside to leave a gap. Drop it there. It stays in its group while it moves between the group's columns |
| A child header **up to the master header row** (the top row) and past the group | It leaves the group and becomes a loose column outside it (a group that loses its last child disappears) |
| A child (or a loose column) between the columns of **another group**, with the pointer on the lower header row | It joins that group, at that place |
| A master header | The whole group moves, children together |
| Esc while dragging | Cancels. Everything slides back |

How the grid decides: it lays out the columns that are **not** being dragged and drops the dragged column into the gap that is closest to it. Over the master header row a column always goes **outside** the group it is next to; over the column headers it goes **inside**.

Locked things: `reorderable: false` on a column keeps it in place (nothing can be moved across it), and `reorderable: false` on a group stops that master header being dragged. The keyboard also works: focus a column header and press **Alt+Shift+Left / Right**. A column that reaches the edge of its group steps out of it, and one that moves between the columns of another group steps into it.

**Remembering the layout.** The order and the group of every column are reported, and can be given back:

```tsx
// Read what was saved earlier (null when nothing was saved: the grid then uses the columns definition)
const order: string[] | undefined = JSON.parse(localStorage.getItem("order") ?? "null") ?? undefined;
const groups: Record<string, string | null> | undefined = JSON.parse(localStorage.getItem("groups") ?? "null") ?? undefined;

<DataGrid
  columns={columns}
  rows={rows}
  reorderableColumns
  defaultColumnOrder={order}                 // start with the saved order ...
  defaultColumnGroups={groups}               // ... and the saved groups
  onColumnOrderChange={(o) => localStorage.setItem("order", JSON.stringify(o))}
  onColumnGroupsChange={(g) => localStorage.setItem("groups", JSON.stringify(g))}
/>
// groups looks like { learner: null, "marks.maths": "sciences", "marks.physics": "sciences", "marks.english": "languages" }
```

`columnOrder` / `columnGroups` (controlled) work like their `default...` versions but you keep the state. The api has `getColumnOrder()`, `setColumnOrder(fields | null)`, `getColumnGroups()` and `setColumnGroups(groups | null)`. Passing `null` to either goes back to the `columns` definition (its order and its groups).

A column can only join groups that exist in the `columns` definition (a drag cannot make a new group).

### 6.46 Moving rows by dragging

```tsx
<DataGrid columns={columns} rows={rows} getRowId={(r) => r.id} reorderableRows />
```

A handle column (`⋮⋮`) appears at the start of each row. Drag a handle up or down: the rows slide aside and leave a gap where the row will land, and a faint copy of the whole row follows the pointer. Keyboard: focus a handle and press **Alt+Shift+Up / Down**. Esc cancels a drag. The grid scrolls by itself when the pointer is near the top or bottom edge.

Things to know:
- The grid keeps the new order in its own copy of the rows. Use `onRowMove` to save it (for example to send the new order to your server).
- It works while the grid shows rows in their own order. While a **sort** is active, or with `serverSide`, or while loading, the handles are dimmed and cannot be used (a sort would put the rows straight back).
- With a search or filters active a row can still be moved: it lands next to the row you dropped it by in the full data.
- With pagination a row moves inside its page. With `virtualize` it works too.

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  getRowId={(r) => r.id}
  reorderableRows
  onRowMove={(e) => {
    setRows(e.rows);                         // all rows in the new order: keep them in your state
    save(e.rowId, e.fromIndex, e.toIndex);   // or tell your server
  }}
/>
```

`rowMoveAnimation` sets the sliding time (`true` = 180ms, a number = ms, `false` = none).

### 6.47 Drag events

| Prop | Called with | When |
| --- | --- | --- |
| `onColumnDragStart` | `{ type: "column" \| "group", id, fields, fromGroup }` | The pointer moved 5px with the button down on a header |
| `onColumnDragEnd` | `{ type, id, fields, fromGroup, toGroup, cancelled, order, groups }` | The drop, or Esc. `cancelled: true` means nothing changed |
| `onColumnOrderChange` | `fields: string[]` | The order changed (drop, keyboard or api) |
| `onColumnGroupsChange` | `{ field: groupId \| null }` | Which column is in which group changed |
| `onRowDragStart` | `{ row, rowId, index }` | A row handle was dragged 5px |
| `onRowMove` | `{ row, rowId, fromIndex, toIndex, targetId, side, rows }` | A row was dropped at a new place |
| `onRowDragEnd` | `{ row, rowId, index, cancelled }` | The drag ended (after `onRowMove` when it moved) |

```tsx
<DataGrid
  reorderableColumns
  reorderableRows
  onColumnDragStart={(e) => console.log("lifting", e.type, e.id)}
  onColumnDragEnd={(e) => console.log(e.cancelled ? "cancelled" : `dropped in ${e.toGroup ?? "no group"}`, e.order)}
  onRowDragStart={(e) => console.log("lifting row", e.rowId)}
  onRowMove={(e) => console.log(`row ${e.rowId}: ${e.fromIndex} -> ${e.toIndex}`)}
  onRowDragEnd={(e) => e.cancelled && console.log("row drag cancelled")}
/>
```

### 6.48 Sizing columns with `flex`

`flex` works like CSS `flex-grow`: the free width of the grid is shared by the columns that have it, in proportion.

```tsx
const columns = [
  { field: "name", headerName: "Name", flex: 2 },        // twice the share of the others
  { field: "email", headerName: "Email", flex: 1 },
  { field: "role", headerName: "Role", flex: 1, minWidth: 120 },   // never narrower than 120px
  { field: "id", headerName: "ID", width: 80 },           // fixed 80px: it is taken out before the rest is shared
];
```

With a 1000px grid: ID is 80px, the other 920px are shared 2 : 1 : 1, so Name is 460px, Email and Role 230px.

- The free space is the grid's width minus the columns with a numeric `width` (and the checkbox / handle columns). It is measured again when the grid is resized.
- `minWidth` (default 50 for flex columns) stops a flex column getting too narrow, and `maxWidth` too wide. When the columns do not fit, the grid scrolls sideways.
- Once the user resizes a column by dragging, all widths freeze at what they are at that moment.
- As soon as one column has `flex`, a column with neither `width` nor `flex` is 150px wide.
- `flex` wins over `width` on the same column.

### 6.49 Selecting a block of cells

`cellSelection` lets users select a rectangle of cells, like a spreadsheet. Turn it on, and listen to the block with `onCellSelectionChange`.

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  getRowId={(r) => r.id}
  cellSelection
  onCellSelectionChange={(block) => {
    // block is null when nothing is selected
    if (block) console.log(`${block.rows.length} rows x ${block.fields.length} columns`, block.rowIds, block.fields);
  }}
/>
```

| Do this | To get |
| --- | --- |
| Drag from one cell to another | A block. The grid scrolls by itself near the edges |
| Click a cell, then Shift+click another | The block between them |
| Shift+Arrow (with `keyboardNavigation`) | Grow the block one cell |
| Ctrl+A (Cmd+A) | All cells |
| Esc | Clear the block |

The first cell you clicked keeps its ring and the block is tinted. Change the tint with `--rg-range-bg`:

```css
.my-grid { --rg-range-bg: rgba(16, 185, 129, 0.18); }
```

Clicking inside an editor, a checkbox or a button does not start a block. The block is remembered by row id and column, so it follows the cells when you sort. `onCellSelectionChange` gives `{ rowIds, fields, rows }`.

### 6.50 Copy, cut and paste

Add `clipboard`. Ctrl+C, Ctrl+X and Ctrl+V (Cmd on a Mac) work on the selected block (with `cellSelection`) or on the focused cell. The text is tab separated, so it pastes into Excel and Google Sheets, and text copied from them pastes into the grid.

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  onRowsChange={setRows}
  getRowId={(r) => r.id}
  cellSelection
  clipboard
  undoRedo                                   // a whole paste is ONE undo step
  onCopyCells={(e) => console.log(e.cut ? "cut" : "copied", e.text)}
  onPasteCells={(e) => {
    console.log(`pasted ${e.pasted} cells`);
    // cells that `validate` refused, with the reason
    e.rejected.forEach((r) => console.warn(r.rowId, r.field, r.value, r.message));
  }}
/>
```

Rules of paste:

- It starts at the top-left cell of the block (or the focused cell) and goes right and down. Text longer than the rows you have is ignored past the last row.
- Each cell goes through the column's `validate`, `type` and `editable`. Cells that are not editable are skipped quietly. A refused cell is listed in `onPasteCells` and the first one shows the validation popup.
- Pasting **one** value into a bigger block fills the whole block, like a spreadsheet. Copy `75`, select 20 marks, paste.
- Delete clears the selected cells that can be edited (also one undo step). `type: "boolean"` columns accept `true`, `false`, `yes`, `no`, `1`, `0`.
- A date is copied as `YYYY-MM-DD`, a number without its formatting, so what you paste back is exact.
- Inside a text box (an open editor, the search box) the browser's own copy and paste are used.

Every pasted cell fires `onCellEdit` with `source: "paste"`, so a save handler you already have keeps working:

```tsx
onCellEdit={(e) => {
  if (e.source === "paste" || e.source === "clear") queueSave(e.rowId, e.field, e.newValue);
}}
```

### 6.51 Undo and redo

```tsx
<DataGrid columns={columns} rows={rows} getRowId={(r) => r.id} onRowsChange={setRows} undoRedo />
// undoRedo={200}   // how many steps to keep (default 100)
```

Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes (Cmd on a Mac) while a cell is focused. These steps are recorded: an edit, a paste, clearing cells, `addRow`, `deleteRows`. A paste or clear of many cells is one step.

Steps remember rows **by id**, so give the grid `getRowId`. A step whose row has gone (deleted by your code) is skipped.

Undo and redo fire `onCellEdit` with `source: "undo"` or `"redo"` (`oldValue` and `newValue` are already swapped for the direction), so your saving code stays correct:

```tsx
onCellEdit={(e) => {
  // e.source is "edit" | "paste" | "clear" | "undo" | "redo" ...
  save(e.rowId, e.field, e.newValue);
}}
```

From code, and for your own buttons:

```tsx
const api = useRef<DataGridApi<Row> | null>(null);
<DataGrid apiRef={api} ... undoRedo />

<button disabled={!api.current?.canUndo()} onClick={() => api.current?.undo()}>Undo</button>
<button onClick={() => api.current?.redo()}>Redo</button>
<button onClick={() => api.current?.clearHistory()}>Forget history</button>   // e.g. after saving
```

`undo()` and `redo()` return `false` when there was nothing to do.

### 6.52 Conditional cell styles (`cellRules`)

Style a cell by its value, without a function for every column. A rule is `{ when, className?, style? }`. The `when` is an object of tests (all must hold), or a function.

```tsx
const columns = [
  {
    field: "maths",
    headerName: "Maths",
    type: "number",
    cellRules: [
      { when: { lt: 50 }, style: { background: "#fee2e2", color: "#991b1b", fontWeight: 600 } },  // fail
      { when: { gte: 80 }, className: "mark-high" },                                              // distinction
      { when: { empty: true }, style: { background: "#fef9c3" } },                                // missing
    ],
  },
  {
    field: "status",
    headerName: "Status",
    cellRules: [
      { when: { in: ["Absent", "Left"] }, style: { opacity: 0.5 } },
      { when: { contains: "late" }, className: "is-late" },          // not case sensitive
      { when: (p) => p.row.total > 400, style: { fontWeight: 700 } }, // any logic you like
    ],
  },
];
```

Tests: `gt`, `gte`, `lt`, `lte`, `eq`, `ne`, `between: [low, high]` (inclusive), `empty: true | false`, `in: [...]`, `contains`, `startsWith`, `endsWith`. Number tests never hold for an empty cell, so `{ lt: 50 }` does not paint blanks red.

Several rules can match one cell: classes are joined and styles merged, later rules winning. Rules go on top of `cellClassName` / `cellStyle`. The selected block tint is drawn over the colour, so both can be seen.

### 6.53 Open a row (`renderDetail`) and group rows (`groupBy`)

**Open a row.** Every row gets a chevron. It shows your content in a full-width panel under the row.

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  getRowId={(r) => r.id}
  renderDetail={({ row }) => (
    <div style={{ padding: 12 }}>
      <strong>{row.learner}</strong> was absent {row.absences} times.
    </div>
  )}
  defaultExpandedRowIds={[3]}                 // row 3 starts open
  onExpandedRowsChange={(ids) => console.log("open:", ids)}
/>
```

Control it from outside with `expandedRowIds` and `onExpandedRowsChange`, or from code: `api.current?.expandRow(3)`, `collapseRow(3)`. It is not available with `virtualize`.

**Group rows.** Rows with the same value in a column are put together under a header row with a chevron.

```tsx
<DataGrid columns={columns} rows={rows} groupBy="stream" />

// start closed, with your own header, and know when one is opened
<DataGrid
  columns={columns}
  rows={rows}
  groupBy="stream"
  defaultGroupsCollapsed
  groupRenderer={({ value, count, expanded }) => (
    <span>{expanded ? "v" : ">"} Stream {String(value)} ({count} learners)</span>
  )}
  onGroupToggle={(e) => console.log(e.key, e.expanded)}
/>
```

```tsx
api.current?.collapseAllGroups();
api.current?.expandAllGroups();
```

Sorting still works inside each group, and a group with no rows left is not drawn. Grouping works on the rows of the page that is shown, and is not available with `serverSide` or `virtualize`. Exports include every row of the page, also the ones in closed groups. Change the colours with `--rg-group-bg` and `--rg-detail-bg`.

### 6.54 Add and delete rows

Give the grid a `createRow` (the blank row) and use the API or the context menu.

```tsx
const [rows, setRows] = useState<Learner[]>(initial);
const api = useRef<DataGridApi<Learner> | null>(null);

<DataGrid
  apiRef={api}
  columns={columns}
  rows={rows}
  onRowsChange={setRows}
  getRowId={(r) => r.id}
  undoRedo
  createRow={() => ({ id: crypto.randomUUID(), learner: "", stream: "A" })}
  onRowAdd={(e) => console.log("added", e.rowId, "at", e.index, e.source)}
  onRowsDelete={(e) => console.log("deleted", e.rowIds, e.source)}
/>

api.current?.addRow();                                              // at the end
api.current?.addRow({ learner: "New" }, { position: "start" });    // at the start, with values
api.current?.addRow({}, { index: 3 });                              // at position 3
api.current?.deleteRows([4, 7]);                                    // by id
api.current?.deleteRows();                                          // the selected rows
```

`addRow` returns the new row's id, `deleteRows` returns how many were deleted. Both are undo steps (when `undoRedo` is on), and undoing an add fires `onRowsDelete` with `source: "undo"`. Added and deleted rows play the row animations.

### 6.55 Right-click menu

```tsx
<DataGrid columns={columns} rows={rows} getRowId={(r) => r.id} onRowsChange={setRows}
  contextMenu clipboard undoRedo cellSelection createRow={() => ({ id: nextId() })} />
```

| Where | Items |
| --- | --- |
| A cell | Copy, Cut, Paste (with `clipboard`), Undo, Redo (with `undoRedo`), Insert row above / below (with `createRow`), Delete row (with `createRow`, `onRowsChange` or `onRowsDelete`) |
| A column header | Sort ascending / descending / clear (sortable columns), Fit column to content, Fit all columns, Hide column, Reset layout |

A right click outside the selected block selects that cell first, as spreadsheets do. With rows selected, "Delete row" becomes "Delete 3 rows" and acts on all of them. Keys: Up, Down, Home, End, Enter, Esc. Paste from the menu needs the browser to allow reading the clipboard (it may ask); Ctrl+V always works.

**Change the menu** with `contextMenuItems`. It gets where the click happened and the built-in items, and returns the items to show:

```tsx
<DataGrid
  contextMenu
  contextMenuItems={(ctx, items) => {
    if (ctx.area === "header") return items.filter((i) => i.id !== "hide-column");    // remove one
    return [
      ...items,
      { id: "sep", separator: true },
      { id: "open", label: "Open learner", shortcut: "Enter", onClick: () => open(ctx.row!) },
      { id: "remove", label: "Remove", danger: true, disabled: ctx.row?.locked, onClick: () => api.current?.deleteRows(ctx.targetRowIds) },
    ];
  }}
/>
```

`ctx` is `{ area: "cell" | "header", column, field, row?, rowId?, targetRowIds? }`. Built-in ids: `copy`, `cut`, `paste`, `undo`, `redo`, `insert-above`, `insert-below`, `delete-rows`, `sort-asc`, `sort-desc`, `sort-clear`, `hide-column`, `auto-size`, `auto-size-all`, `reset-state`. Return an empty list to show no menu (the browser's menu opens instead). The menu is drawn in `document.body` so the grid never clips it; it carries the grid's `data-rg-theme` and the classes `rg-grid-menu`, `rg-grid-menu__item`, `rg-grid-menu__item--active`, `--disabled`, `--danger`, `rg-grid-menu__shortcut` and `rg-grid-menu__separator`. Colours: `--rg-menu-bg`, `--rg-hover-bg`, `--rg-danger`.

### 6.56 Remember the layout (`stateKey`, `getState`, `setState`)

```tsx
// Remember in this browser. Give each grid its own key.
<DataGrid columns={columns} rows={rows} stateKey="marks-sheet" reorderableColumns columnMenu />
```

By default it saves the column order, groups, widths, hidden columns, sort, filters and page size, and restores them on the next visit (right after the first render, so server rendering is not affected). Choose the parts:

```tsx
<DataGrid stateKey="marks-sheet" stateParts={["columnOrder", "columnWidths", "sort"]} />
```

All parts: `columnOrder`, `columnGroups`, `columnWidths`, `hiddenColumns`, `sort`, `filters`, `search`, `pageSize`, `page`, `groupsOpen`.

To keep it somewhere else (your server, a "views" list), take the state as data:

```tsx
<DataGrid
  apiRef={api}
  onStateChange={(state) => saveToServer(state)}      // after a short pause, whenever anything changed
/>

const view = api.current!.getState();                  // plain data (JSON safe)
api.current!.setState(view);                           // put it back (parts you leave out stay as they are)
api.current!.setState({ sort: [{ field: "total", direction: "desc" }] });
api.current!.resetState();                             // the columns definition as written
```

Fields that no longer exist in `columns` are ignored when a state is restored.

### 6.57 Fit a column to its content

Double-click the resize edge of a header to make the column as wide as its widest content (header and the cells on screen). From code, and from the header menu:

```tsx
api.current?.autoSizeColumn("learner");
api.current?.autoSizeColumns();          // every visible column
```

The measured width respects `minWidth` and `maxWidth`. It is a normal resize, so it is remembered with `stateKey`.

### 6.58 Group headers in exports

When columns are in groups, CSV, Excel and PDF exports get the group names as an extra header row above the column names. With groups inside groups there is **one extra row per level** (outer first), so three levels give three header lines above the data.

```text
,Marks,
Name,Math,English
Amina,81,64
```

- **CSV:** one extra line. The group name is in its first column, the others are empty.
- **Excel:** an extra first row where each group is one merged cell. The filter and the frozen header rows include both rows.
- **PDF:** a two-line table head; the group name spans its columns.
- **JSON** is not changed (keys are fields or headers).

The groups are the ones on screen (including groups the user rearranged). Turn it off when the file is going to be imported by another program that wants a single header line:

```tsx
<DataGrid exportable={{ formats: ["csv", "xlsx"], groupHeaders: false }} />
api.current?.getCsv({ groupHeaders: false });
```

### 6.59 Accessibility

- The table has `role="grid"` with `aria-rowcount`, `aria-colcount`; rows have `aria-rowindex` and cells `aria-colindex`. So a screen reader knows the position even when `virtualize` draws only some rows.
- Selected rows and cells have `aria-selected`; cells that cannot be edited have `aria-readonly`; the sorted header has `aria-sort`.
- A hidden live region (`role="status"`, `aria-live="polite"`) says what just happened: "3 cells pasted, 1 refused", "Undone: 1 cell", "Row added", "2 rows deleted", "Maths moved to position 3 of 6", "Row moved from position 2 to 5", "Group Sciences collapsed".
- Everything done with the mouse has a key: Alt+Shift+Arrow moves headers and rows, Shift+Arrow selects, Ctrl+C / X / V / Z / Y, and on most browsers the menu key or Shift+F10 on a focused cell opens the context menu (the browser sends the same right-click event).
- The context menu uses `role="menu"` and `role="menuitem"`.

Touch: a finger can drag a column header, a group header or a row handle (they have `touch-action: none`, so a touch that starts on them does not scroll the page; scroll from a cell).

### 6.60 Fill down and the fill handle

Both are **off** until you add `fill`. Without it, Ctrl+D does nothing (the browser keeps its own meaning for it) and no handle is drawn.

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  onRowsChange={setRows}
  getRowId={(r) => r.id}
  cellSelection        // lets you select a block to fill; fill also works on one focused cell without it
  undoRedo             // the whole fill is one undo step
  fill
  onFill={(e) => console.log(`${e.filled} cells filled by ${e.source}`, e.rowIds, e.fields)}
/>
```

| Do this | To get |
| --- | --- |
| Focus a cell, press **Ctrl+D** (Cmd+D) | The cell above is copied into it |
| Select a block, press **Ctrl+D** | The first row of the block is copied down through the block |
| Drag the small square at the bottom right of the selection down | The block is copied into the rows you pass. A block of several rows repeats |

An example of the repeat: select the marks `70` and `20` (two rows), drag the handle over three more rows, and you get `70, 20, 70, 20, 70`.

Rules:

- Fill goes through the same steps as paste: the column's `type` parses the text, `validate` can refuse a value, and cells that are not `editable` are skipped.
- Row-number (`sequence`) columns are not filled. A checkbox column copies its true / false.
- Each filled cell fires `onCellEdit` with `source: "fill"`, so your saving code does not change:

```tsx
onCellEdit={(e) => {
  if (e.source === "fill") queueSave(e.rowId, e.field, e.newValue);
}}
```

- `onFill` gives `{ source: "drag" | "shortcut", rowIds, fields, rows, filled }`. `rowIds`, `fields` and `rows` are the cells that were filled, not the ones copied from. `filled` counts only the cells that really changed.
- The handle follows the selection. It is hidden while a cell is being edited or a block is being dragged. Colour: `--rg-fill-handle`.
- Fill goes down only. To copy up, copy and paste (6.50).

Turn it on and off at run time like any prop: `fill={isTeacher}`.

### 6.61 Footer row (totals and averages)

A summary row under the last row. It is **off** until you add `footerRow`, and each column chooses its summary with `footer`.

```tsx
const columns = [
  { field: "learner", headerName: "Learner", footer: "count" },                  // how many rows
  { field: "maths", headerName: "Maths", type: "number", footer: "avg" },       // average of the numbers
  { field: "fees", headerName: "Fees", type: "number", footer: "sum" },
  { field: "best", headerName: "Best", type: "number", footer: "max" },
  { field: "worst", headerName: "Worst", type: "number", footer: "min" },
];

<DataGrid columns={columns} rows={rows} footerRow />
```

`footer` is one of `"sum"`, `"avg"`, `"min"`, `"max"` (numbers in the column; a number typed as text like `"75"` counts, empty cells are left out) or `"count"` (cells that have a value). A column without `footer` has an empty footer cell.

**A label, and which rows are summarised:**

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  footerRow={{ label: "Class average", scope: "filtered" }}
/>
```

| `scope` | Summarises |
| --- | --- |
| `"filtered"` (default) | Every row that matches the search and filters, on all pages |
| `"page"` | Only the rows on the page shown |
| `"selected"` | The selected rows (all rows while none is selected) |

The `label` goes in the first column that has no `footer` of its own. With `rowSelection`, the checkbox column is empty.

**Format the number** with `footerFormatter` (default: up to 2 decimals with thousands separators):

```tsx
{ field: "maths", type: "number", footer: "avg", footerFormatter: (n) => n.toFixed(1) }
{ field: "fees", type: "number", footer: "sum", footerFormatter: (n) => `UGX ${n.toLocaleString()}` }
```

**Your own summary** with a function. It gets `{ values, rows, column }` (the values of that column in the summarised rows, those rows, and the column) and returns anything React can draw:

```tsx
{
  field: "maths",
  type: "number",
  footer: ({ values }) => {
    const marks = values.filter((v): v is number => typeof v === "number");
    const failed = marks.filter((m) => m < 50).length;
    return `${failed} of ${marks.length} below 50`;
  },
}
```

- The footer follows sorting, search, filters, edits and row changes at once.
- With `maxHeight` or `virtualize` the footer stays at the bottom edge of the scrolling grid. In a pinned column it stays pinned.
- Style it with `classNames.summaryRow`, `classNames.summaryCell` (and `styles.*`), or the variables `--rg-footer-bg` and `--rg-footer-text`.
- Footers are not included in CSV, Excel, JSON or PDF exports (those hold data rows).

### 6.62 `valueFormatter` gets the same props as `cellRenderer`

`valueFormatter` receives **one object**, the same one `cellRenderer` gets, except `formattedValue` (the formatter makes it) and `updateValue`:

| Prop | What it is |
| --- | --- |
| `value` | The raw value of the cell |
| `row` | The whole row object |
| `rowIndex` | The row's position in your `rows` array (`-1` where there is no row, for example a list of filter options) |
| `field` | The column's `field` |
| `column` | The column definition |

```tsx
const money = new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", maximumFractionDigits: 0 });

const columns: ColumnDef<Fee>[] = [
  // Only the value
  { field: "amount", valueFormatter: ({ value }) => money.format(value) },

  // The value and another field of the row: "70 / 100", "45 / 50"
  { field: "score", valueFormatter: ({ value, row }) => `${value} / ${row.outOf}` },

  // The position, and which column this is (one function shared by several columns)
  { field: "maths", valueFormatter: pct },
  { field: "english", valueFormatter: pct },
];

function pct({ value, field, rowIndex }: ValueFormatterParams<Fee>) {
  return value == null ? "" : `${value}%`;
}
```

The same text is used everywhere: the cell, global search, text filters, sorting of text, the filter list of a `"select"` filter, exports and the clipboard.

> **Changed:** `valueFormatter` used to be `(value, row) => string`. Move the two arguments into one object: `(v, row) => ...` becomes `({ value: v, row }) => ...`.

### 6.63 Settings for every column (`defaultColumn`)

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  defaultColumn={{ sortable: true, resizable: true, filterable: true, minWidth: 80, align: "center" }}
/>
```

Every column starts from `defaultColumn`, and a column's own setting wins:

```tsx
const columns = [
  { field: "name", align: "left" },       // left: its own setting wins over the default "center"
  { field: "maths" },                       // sortable, resizable, filterable, centred
  { field: "notes", sortable: false },     // not sortable
];
```

`defaultColumn` accepts anything a column definition accepts: `cellRules`, `valueFormatter`, `editable`, `tooltip`, `customFilter`... Order of strength: **the column**, then the `defaults` of its groups (nearest group first, see [6.66](#666-styling-and-configuring-master-headers)), then `defaultColumn`. It does not apply to master headers.

Keep the object stable (a constant, or `useMemo`), so the columns are not rebuilt on every render.

### 6.64 Header names made from fields

A column without a `headerName` shows its `field`, made readable:

| `field` | Header |
| --- | --- |
| `name` | Name |
| `firstName` | First Name |
| `first_name` | First Name |
| `marks.paper_1` | Marks Paper 1 |
| `userID` | User ID |
| `HTMLParser` | HTML Parser |
| `contact-phone` | Contact Phone |

Camel case, underscores, dashes and dots are word breaks, each word starts with a capital, and acronyms stay together. A `headerName` always wins (`headerName: "Mobile"`; `headerName: ""` for an empty header). Boolean columns still default to an empty header and `type: "sequence"` to `#`. The same text is used in the Columns menu, exports, tooltips and screen readers. To use the function yourself: `import { humanize } from "react-gridix"`.

### 6.65 A custom filter you can reuse (`customFilter`)

A `customFilter` is **an object** made of the popup component and the rule. Define it once and give it to as many columns as you like.

```tsx
import type { CustomFilter } from "react-gridix";

// The band of a mark
const band = (n: number) => (n < 50 ? "Below 50" : n < 75 ? "50 to 74" : "75 and above");

const bandFilter: CustomFilter<Result, string[]> = {
  // 1. The popup. `value` is what the filter holds, `onChange` sets it (undefined clears it)
  component: ({ column, value = [], onChange }) => (
    <div style={{ display: "grid", gap: 6, padding: 4 }}>
      <strong>{column.headerName}</strong>
      {["Below 50", "50 to 74", "75 and above"].map((b) => (
        <label key={b}>
          <input
            type="checkbox"
            checked={value.includes(b)}
            onChange={(e) => onChange(e.target.checked ? [...value, b] : value.filter((x) => x !== b))}
          />{" "}
          {b}
        </label>
      ))}
    </div>
  ),
  // 2. The rule: true when the row passes. Only called while the filter is active
  matches: ({ filterValue, value }) => filterValue.includes(band(value as number)),
  // 3. When does it filter anything? (default: not undefined, null, "" or an empty list)
  isActive: (v) => v.length > 0,
};

const columns: ColumnDef<Result>[] = [
  { field: "maths", customFilter: bandFilter },      // the same object...
  { field: "english", customFilter: bandFilter },    // ...on several columns
  { field: "science", customFilter: bandFilter },
];
```

A `customFilter` switches the column's filter on (you do not need `filterable: true`; set `filterable: false` to switch it off). The filter popup, the indicator dot, "Clear filter", `onFilterChange`, controlled `filters` and `getState` all work with it. The value can be anything: a string, a number, a list, an object.

**The component gets** `{ column, value, onChange, close, values }`:

- `column`: the column it is on, so one component can adapt (`column.headerName`, `column.type`, `column.field`).
- `values`: the raw value of that column in **every** row, for building lists and ranges:

```tsx
// A "pick from the values" filter that works on any column
const pickFilter: CustomFilter<Row, string[]> = {
  component: ({ values, value = [], onChange, close }) => {
    const options = [...new Set(values.filter((v) => v != null).map(String))].sort();
    return (
      <div>
        {options.map((o) => (
          <label key={o} style={{ display: "block" }}>
            <input type="checkbox" checked={value.includes(o)} onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))} /> {o}
          </label>
        ))}
        <button onClick={close}>Done</button>
      </div>
    );
  },
  matches: ({ filterValue, formattedValue }) => filterValue.includes(formattedValue),
};
```

**`matches` gets** `{ filterValue, value, formattedValue, row, column }`: what the filter holds, the raw value, the shown text, the row and the column. Return `true` to keep the row.

Another example, a range with two number boxes:

```tsx
type Range = { min?: number; max?: number };
const rangeFilter: CustomFilter<Row, Range> = {
  component: ({ value = {}, onChange }) => (
    <div style={{ display: "flex", gap: 6 }}>
      <input type="number" placeholder="min" value={value.min ?? ""} onChange={(e) => onChange({ ...value, min: e.target.value === "" ? undefined : +e.target.value })} />
      <input type="number" placeholder="max" value={value.max ?? ""} onChange={(e) => onChange({ ...value, max: e.target.value === "" ? undefined : +e.target.value })} />
    </div>
  ),
  matches: ({ filterValue: { min = -Infinity, max = Infinity }, value }) => Number(value) >= min && Number(value) <= max,
  isActive: (v) => v.min !== undefined || v.max !== undefined,
};
```

`filterRenderer` (text only) still works. Use `customFilter` when the filter is more than a piece of text.

### 6.66 Styling and configuring master headers

A group takes these options (see also [6.44](#644-column-groups-a-master-header-above-columns)):

| Option | Description |
| --- | --- |
| `align` | `"left"`, `"center"` (default) or `"right"`: the master header text |
| `className`, `style` | Class and inline style of the master header cell |
| `headerRenderer` | `({ groupId, headerName, fields, collapsed }) => ReactNode`: your own content |
| `tooltip` | `(group) => ReactNode`: a tooltip ([6.68](#668-tooltips-that-return-jsx)) |
| `reorderable` | `false`: the group cannot be dragged |
| `collapsible`, `defaultCollapsed` | Collapsing ([6.67](#667-collapsing-a-group-hidewhencollapsed-and-the-chevron)) |
| `defaults` | **Any column option**, given to every column inside the group (and the groups in it) |
| `pinned`, `resizable`, `filterable`, `sortable`, `editable`, `hidden` | Shortcuts for the most used `defaults` |

```tsx
{
  headerName: "Marks",
  groupId: "marks",
  align: "left",
  className: "marks-head",
  style: { background: "#eef2ff", fontWeight: 700 },
  headerRenderer: ({ headerName, fields }) => <span>{headerName} <small>({fields.length})</small></span>,
  // These are given to every child (a child's own setting wins)
  pinned: "left",
  resizable: false,
  defaults: { type: "number", align: "center", filterable: true, width: 90, cellRules: [{ when: { lt: 50 }, style: { color: "crimson" } }] },
  children: [
    { field: "maths" },                           // number, centred, filterable, 90 wide, pinned left, not resizable
    { field: "english", width: 120 },             // 120 wide: its own setting wins
  ],
}
```

**A group inside a group.** `children` can contain groups, to any depth. The header gets one row per level, and a column that is less deep spans down to the column row:

```tsx
const columns = [
  { field: "learner" },                                       // spans all three rows
  {
    headerName: "Results",
    children: [
      { field: "average" },                                   // spans two rows
      {
        headerName: "Sciences",
        children: [{ field: "maths" }, { field: "physics" }],  // third row
      },
      {
        headerName: "Languages",
        children: [{ field: "english" }, { field: "kiswahili" }],
      },
    ],
  },
];
```

A `groupId` must be unique in the whole tree (default: the `headerName`). `defaults` of an outer group reach the inner groups' columns, and an inner group's `defaults` win over the outer's. Dragging works: a column or a whole group can move within, out of and into groups at any level. In exports the header rows are repeated (one per level, see [6.58](#658-group-headers-in-exports)).

### 6.67 Collapsing a group (`hideWhenCollapsed`) and the chevron

Put `hideWhenCollapsed: true` on the columns that should go away when the group is collapsed:

```tsx
{
  headerName: "Marks",
  groupId: "marks",
  children: [
    { field: "total", headerName: "Total" },                       // always shown
    { field: "maths", headerName: "Maths", hideWhenCollapsed: true },
    { field: "english", headerName: "English", hideWhenCollapsed: true },
  ],
}
```

The master header now shows a **chevron** by its name. Clicking the name collapses or expands the group: the chevron turns, the columns slide away or fade back, and the neighbours move to close the gap. A group with no `hideWhenCollapsed` column has no chevron.

> **Keep one column that stays.** A master header exists only while at least one of its columns is shown. Always keep a column without `hideWhenCollapsed` in the group (like `total` above), otherwise there is nothing left to click to open it again.

Start collapsed, or control it from outside:

```tsx
{ headerName: "Marks", defaultCollapsed: true, children: [...] }        // in the definition

<DataGrid columns={columns} defaultCollapsedGroups={["marks"]} />          // uncontrolled
<DataGrid columns={columns} collapsedGroups={closed} onGroupCollapse={(e) => setClosed(e.collapsedGroups)} />   // controlled

onGroupCollapse={(e) => console.log(e.groupId, e.collapsed, e.collapsedGroups)}
```

From code: `api.current?.collapseColumnGroup("marks")`, `expandColumnGroup("marks")`, `getCollapsedColumnGroups()`. A collapsed group is also in `getState()` (`collapsedGroups`) and is remembered by `stateKey`. With `collapsible: true` on the group the chevron shows even when no child has `hideWhenCollapsed`. Right-click the master header for "Collapse group" / "Expand group". Colour of the hover: `--rg-hover-bg`.

### 6.68 Tooltips that return JSX

Tooltips are **functions that return anything React can draw**, for cells, column headers and master headers. Nothing shows unless you write one.

```tsx
const columns: Array<ColumnDef<Row> | ColumnGroupDef<Row>> = [
  {
    field: "name",
    // Each cell: gets the same params as cellRenderer. Return null for no tooltip on that cell
    tooltip: ({ row, value }) => (
      <div>
        <strong>{String(value)}</strong>
        <div>{row.email}</div>
      </div>
    ),
    // The header
    headerTooltip: ({ headerName }) => `Click ${headerName} to sort`,
  },
  {
    field: "status",
    tooltip: ({ value }) => (value === "Absent" ? <b style={{ color: "#fca5a5" }}>Absent: ask the class teacher</b> : null),
  },
  {
    headerName: "Marks",
    // The master header
    tooltip: ({ fields, collapsed }) => <span>{fields.length} columns. {collapsed ? "Click to open" : "Click to close"}</span>,
    children: [...],
  },
];

<DataGrid
  columns={columns}
  rows={rows}
  tooltipAnimation="pop"     // how it appears
  tooltipDelay={300}          // ms the pointer rests before it shows (default 400)
  tooltipPlacement="auto"    // "auto" (default), "top" or "bottom"
/>
```

| Where | Option | Receives |
| --- | --- | --- |
| Cells of a column | `tooltip` | `{ value, formattedValue, row, rowIndex, field, column }` |
| A column header | `headerTooltip` | `{ column, field, headerName }` |
| A master header | `tooltip` (in the group) | `{ groupId, headerName, fields, collapsed }` |

**Animations.** `tooltipAnimation` accepts the row animation names (`fade`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `zoom`, `flip-x`, `flip-y`, `rotate`, `skew`, `blur`, `bounce`) and two made for tooltips: `"pop"` (springs in) and `"grow"` (opens downward). `"none"` turns the animation off. Tooltips fade out when you leave. They respect `prefers-reduced-motion`.

How it behaves: the tooltip opens under the cell (or above it when there is no room) and stays inside the window; it moves smoothly from one cell to the next; it closes when you scroll, click, type, drag, or leave the grid; it never covers the pointer (`pointer-events: none`) and is not shown for a cell that is being edited. The function runs only when a tooltip is about to show, so it can be as detailed as you like.

Style it with CSS: `.rg-grid-tip { ... }` or the variables `--rg-tooltip-bg`, `--rg-tooltip-text`, `--rg-tooltip-radius`. It carries the grid's theme (`data-rg-theme`) so themes apply.

### 6.69 The header and master-header menus

Switch on `contextMenu`. Right click a **column header** or a **master header**:

| Item | Column header | Master header | Needs |
| --- | --- | --- | --- |
| Copy | the column's values | all columns under it | `clipboard` |
| Cut | copy, then clear | copy, then clear | `clipboard` and editable cells |
| Paste | from the top of the column | from the top row and first column | `clipboard` and editable cells |
| Clear content | empties the cells | empties all of them | editable cells |
| Hide column(s) | hides it | hides all under it | |
| Show "Name" ... / Show all hidden columns | brings hidden columns back | same | at least one hidden column |
| Delete column(s) | removes it from the grid | removes all under it | |
| Sort ascending / descending / clear | yes | | sortable column |
| Fit column to content | yes | fits all under it | |
| Collapse / Expand group | | yes | a collapsible group |
| Reset layout | yes | yes | `stateKey` or `reorderableColumns` |

- **Copy, cut, paste and clear** work on the rows shown (the page you are on, every row when there is no paging), treating the columns like a selected block. So paste follows every rule of [6.50](#650-copy-cut-and-paste): `validate`, `type`, `editable`, one undo step, and one pasted value fills the whole column. Clear and cut are undone with Ctrl+Z (the focus returns to the grid when the menu closes).
- **Show hidden columns.** A hidden column has no header to right click, so every header menu lists the hidden columns (up to 8, then "Show all hidden columns").
- **Delete column** takes the column out of the grid, **not** out of your data: the rows are untouched, sort and filter on it are dropped and `onColumnsDelete(fields)` is called. Remove it from your `columns` if it should stay gone; `resetState()` brings deleted columns back. From code: `api.current?.deleteColumns(["maths"])`, `hideColumns([...])`, `showColumns([...])`.
- **Your own items.** `contextMenuItems(ctx, defaults)` ([6.55](#655-right-click-menu)) also gets the header menus. `ctx.area` is `"cell"`, `"header"` or `"group"`; for a master header `ctx.groupId` and `ctx.fields` say which one:

```tsx
contextMenuItems={(ctx, items) => {
  if (ctx.area === "group") return [...items, { id: "totals", label: `Totals of ${ctx.groupId}`, onClick: () => showTotals(ctx.fields!) }];
  if (ctx.area === "header") return items.filter((i) => i.id !== "delete-column");   // users cannot delete columns
  return items;
}}
```

Header menu ids: `copy`, `cut`, `paste`, `clear-content`, `hide-column`, `unhide:<field>`, `unhide-all`, `delete-column`, `sort-asc`, `sort-desc`, `sort-clear`, `auto-size`, `auto-size-all`, `toggle-collapse`, `expand:<groupId>`, `reset-state`.

### 6.70 The fill handle position

The fill handle ([6.60](#660-fill-down-and-the-fill-handle)) is a 9px square centred **exactly on the bottom right corner** of the selected cell or block, half inside and half outside. It is drawn by the grid on top of the cells (so a cell's clipping, ellipsis or pinned column never cuts it off) and follows the corner when the grid scrolls, columns resize or the selection changes. Change its colour with `--rg-fill-handle`.

### 6.71 Header actions on more than one page (`headerActionScope`) and filling a block

**`headerActionScope`** chooses which rows Copy, Cut, Paste and Clear content in the header and master-header menu ([6.69](#669-the-header-and-master-header-menus)) work on. Without it they work on the rows shown (the current page), exactly as before.

| Value | Rows used |
| --- | --- |
| `"page"` (default, same as leaving it out) | The rows shown: the current page, or every row with no pagination |
| `"filtered"` | Every row matching the search and filters, on all pages |
| `"all"` | Every row in your data, ignoring the search and filters |

```tsx
<DataGrid columns={columns} rows={rows} pagination pageSize={10} contextMenu clipboard undoRedo
  headerActionScope="filtered"   // "Clear content" on the Maths header empties Maths in every matching row
/>
```

- Paste from a header goes down from the first row of that scope; one pasted value fills all of those rows.
- Rows on other pages are changed too, so `onRowsChange`, `onCellEdit` (`source: "paste"` or `"clear"`) and undo (one step) cover them.
- With `serverSide` only the rows loaded are known, so `"filtered"` and `"all"` mean those rows.
- It does not change Ctrl+C / X / V on a selected block, which always works on the cells you selected.
- Use `"all"` carefully: a user can empty a whole column with two clicks. Ctrl+Z undoes it when `undoRedo` is on.

**Filling a block across rows and columns.** With `cellSelection` and `fill`, select any block (several rows and columns), then drag the fill handle at its bottom right corner down. The whole block repeats down, column by column, like copying it and pasting it again and again. Ctrl+D fills the first row of the block down through it.

```tsx
<DataGrid columns={columns} rows={rows} onRowsChange={setRows} getRowId={(r) => r.id} cellSelection fill undoRedo
  onFill={(e) => console.log(`${e.filled} cells filled in ${e.fields.join(", ")}`)} />
```

Example: select Maths and English for rows 1 and 2 (`10 5` and `20 10`), drag the handle to row 4. Rows 3 and 4 become `10 5` and `20 10`. It is one undo step, locked or invalid cells are skipped, and the handle only drags downward.

### 6.72 Several PDF layouts (`pdf` as an array) and the checkbox character

**`pdf` is an object or an array of objects.** One object is one PDF layout (everything before this section). An array gives several layouts, and each gets its own button in the Export menu:

```tsx
const libraries = async () => ({
  jsPDF: (await import("jspdf")).jsPDF,
  autoTable: (await import("jspdf-autotable")).default,
  html2canvas: (await import("html2canvas")).default,
});

<DataGrid
  rows={rows}
  columns={columns}
  exportable={{
    filename: "marks",
    formats: ["csv", "pdf"],
    pdf: [
      // 1. A plain table report  ->  marks.pdf
      { label: "Report card sheet", libraries, title: "Marks sheet", footer: "Page {page} of {pages}", matchGridStyle: true },

      // 2. One card per learner  ->  marks-2.pdf (or the filename you give)
      { id: "cards", label: "Learner cards", libraries, filename: "learner-cards", body: { component: LearnerCard, columns: 2, rows: 4 } },

      // 3. A landscape summary with coloured rows  ->  marks-3.pdf
      { label: "Summary (landscape)", libraries, orientation: "landscape", rowStyle: (r) => (r.average < 50 ? { backgroundColor: "#fee2e2" } : undefined) },
    ],
  }}
/>
```

The menu then lists "Report card sheet", "Learner cards" and "Summary (landscape)" under *Download as*, next to the CSV button. Each button uses its own layout and the rows chosen under *Rows to export*.

Options that only exist inside an array item (they also work on a single object):

| Option | Meaning |
| --- | --- |
| `label` | The button's name in the menu. Default "PDF", then "PDF 2", "PDF 3"... |
| `id` | A name to pick the layout from code |
| `filename` | The file name without `.pdf`. Default: the export's `filename`, with `-2`, `-3` added for the later layouts so downloads do not overwrite each other |

Everything else (`title`, `header`, `footer`, `style`, `body`, `rowStyle`...) is as in [6.19](#619-export-and-the-api), [6.36](#636-pdf-row-and-cell-colors-from-your-data) and [6.37](#637-pdf-custom-body-header-footer-and-title). Share common settings with a constant: `const base = { libraries, matchGridStyle: true }` and `[{ ...base, label: "A" }, { ...base, label: "B", orientation: "landscape" }]`.

**Download them one by one, or all at once.** With two or more layouts the Export menu lists:

- one button per layout ("Report card sheet", "Learner cards"...): that PDF only;
- **All 3 PDFs**: every layout, each as its own file, one after the other (the browser may ask once to allow several downloads);
- **All 3 PDFs in one ZIP**: one `marks-pdfs.zip` holding every PDF, which avoids that prompt.

The rows exported are the ones chosen under *Rows to export*, for every layout. File names never clash: if two layouts end up with the same name, `-2`, `-3`... is added.

```tsx
await api.current?.exportAllPdfs();                                  // separate files
await api.current?.exportAllPdfs({ scope: "selected" }, "zip");      // one ZIP of PDFs made from the selected rows
await api.current?.exportAllPdfs({ filename: "term-2" }, "zip");     // term-2-pdfs.zip (files inside: term-2.pdf, term-2-2.pdf...)
```

With a single layout (an object), `exportAllPdfs()` just downloads that PDF.

**From code.** `pdfPreset` chooses the layout by position (0 is the first) or by `id`:

```tsx
await api.current?.exportPdf({ pdfPreset: "cards", scope: "selected" });     // by id
await api.current?.exportPdf({ pdfPreset: 2 });                               // by position
const blob = await api.current!.getPdf({ pdfPreset: 1 });                     // without downloading
await api.current?.exportPdf({ pdf: { title: "Term 2" }, pdfPreset: 0 });     // an object is merged onto the chosen layout
await api.current?.exportPdf({ pdf: [{ libraries, title: "One-off" }] });     // an array here replaces the layouts for this call
```

Without `pdfPreset` the first layout is used, so a single object behaves exactly as before. With one object (not an array) and `formats: ["pdf"]` you still get the plain "Export PDF" button.

**Checkbox characters are centred.** A typed character in a checkbox (`indicator="★"` or `"✓"`) used to look a little high, low or to the side, because fonts draw a glyph off the middle of its line. The checkbox now measures where the glyph's ink really is and shifts it onto the exact centre of the box, for the `"button"` and `"tick"` variants. The built-in ticks, dashes and squares were already exact, and your own elements (`indicator={<MyIcon />}`) are left as you wrote them.

### 6.73 Charts: in cells and in popup windows

Two kinds of chart, both **off until you ask for them**.

#### Charts in cells (`cellChart`)

A column draws a small chart instead of text. Add `cellChart` to the column.

```tsx
const columns: ColumnDef<Learner>[] = [
  { field: "name" },

  // 1. The cell holds a list of numbers: [55, 62, 70, 68]  (or the text "55, 62, 70, 68")
  { field: "terms", headerName: "Trend", width: 150, cellChart: { type: "line", showLast: true, showValue: true } },

  // 2. One number from each of several fields of the row (a column with no data of its own: its field starts with #)
  { field: "#bars", headerName: "Terms", width: 130, cellChart: { type: "bar", fields: ["term1", "term2", "term3"], min: 0, max: 100 } },

  // 3. A progress bar for one number out of 100 (set `max` for another total)
  { field: "attendance", headerName: "Attendance", width: 150, cellChart: { type: "progress", showValue: true } },

  // 4. Your own numbers, from a function
  { field: "name", headerName: "Change", cellChart: { type: "winloss", value: ({ row }) => [row.term2 - row.term1, row.term3 - row.term2] } },

  // 5. Colours
  { field: "terms", headerName: "Area", cellChart: { type: "area", color: "#0ea5e9" } },
  { field: "terms", headerName: "Bars", cellChart: { type: "bar", color: "#16a34a", negativeColor: "#dc2626" } },
];
```

| `cellChart` option | Meaning |
| --- | --- |
| `type` | `"line"` (default), `"area"`, `"bar"`, `"winloss"` (a square up or down per value), `"progress"`, `"pie"` |
| `fields` | Take one number from each of these fields of the row |
| `value` | `({ value, row, rowIndex }) => number[] \| number`: work the numbers out yourself |
| `color`, `negativeColor` | Colours (CSS: `--rg-spark-color`, `--rg-spark-negative`) |
| `min`, `max` | Scale limits (progress: 0 and 100) |
| `showLast`, `showValue` | A dot on the last point, the last value as text |
| `height`, `decimals` | Pixel height (default 22), digits in the hover text |

The chart stretches to the cell's width and tells screen readers and the hover its values. Copy, export and search still use the cell's text. The same chart can be used outside the grid: `import { Sparkline } from "react-gridix"` and `<Sparkline values={[3, 5, 4, 9]} type="area" />`.

#### The chart window (`chart`)

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  cellSelection contextMenu clipboard undoRedo      // select cells, right-click, undo
  chart={{ toolbarButton: true }}                   // or just  chart
  onChartChange={(charts) => localStorage.setItem("charts", JSON.stringify(charts))}
/>
```

Open a chart by any of these:
- Select cells (drag), right-click, **Chart selected cells…**. The number columns are the series; the first text column (or the grid's first text column, like a name) labels the rows.
- Right-click a column header (**Chart column…**) or a master header (**Chart columns…**).
- The **Chart** toolbar button (`toolbarButton: true`): the selected cells, else the number columns of the rows on screen.
- From code: `api.current?.openChart()`.

```tsx
const api = useRef<DataGridApi<Learner> | null>(null);

api.current?.openChart({ type: "line", fields: ["term1", "term2", "term3"], labelField: "name", rows: "all", title: "Marks by term" });
api.current?.openChart({ type: "pie", fields: ["term3"], labelField: "name", rows: "selected" });
api.current?.openChart({ type: "scatter", fields: ["maths", "english"] });       // first field is the X axis
const charts = api.current!.getCharts();                                         // plain data: save it...
api.current?.setCharts(charts);                                                  // ...and give it back later
api.current?.closeChart(id);   api.current?.closeChart();                        // one, or all
```

`rows` is `"selected"`, `"page"`, `"filtered"` (every matching row, all pages), `"all"`, or a list of row ids. The default is the selected cells' rows, else the page.

**Nine types:** column, bar (horizontal), line, area, stacked, pie, donut, scatter (first series is X) and radar. Switch with the buttons at the top. Scatter needs two number columns and radar at least 3 rows; those buttons are disabled otherwise.

**In the window**

| You want to | Do this |
| --- | --- |
| Move it | Drag the title bar |
| Resize it | Drag any edge or corner |
| Maximise it | Press ▢, or double-click the title bar. The chart fills the browser window and redraws to fit; ❐, the same double-click or Esc restores it. A docked chart can be maximised too |
| Dock it under the grid | Press ⬓ (⧉ floats it again) |
| Edit the title or an axis title | Click it and type. Enter saves, Esc cancels |
| Rename a series or a label | Double-click its legend entry or its label on the axis |
| Hide or show a series | Click its legend entry |
| Move the legend | Drag it to another side (or Options > Legend) |
| Select something | Click a bar, point, slice, legend entry, chip or label |
| Recolour a series | Select it, then Colour |
| Delete a series or a row from the chart | Select it and press Delete (or the buttons that appear). Your data is **not** changed. "Restore removed" brings back hidden series and removed rows |
| Add a column | Drag its header onto the chart (left third: use as labels, the rest: add as a series), or "+ Add column" |
| Remove a column | The × on its chip |
| Undo and redo | Ctrl+Z, Ctrl+Shift+Z, or the arrows. Covers every edit made on the chart |
| Axis, values, colours | Options: grid lines, values on the chart, legend position, colour set, min, max, decimals |
| Take it away | **Copy** (a picture to paste into Word, Docs, email...), **PNG**, **SVG**, **Print** and **PDF** (see below) |

The chart follows the grid: edit a cell, filter or sort and the open chart changes. Several charts can be open at once; the one you click comes to the front. Close with ✕ or Esc.

**Options** (`chart={{ ... }}`)

| Option | Meaning |
| --- | --- |
| `types` | The type buttons to offer, for example `["column", "line", "pie"]`. Default: all nine |
| `defaultType` | The type a new chart starts as. Default `"column"` |
| `download` | The buttons to show, any of `"copy"`, `"png"`, `"svg"`, `"print"`, `"pdf"`. Default: `["copy", "png", "svg", "print"]`, plus `"pdf"` when the grid has PDF libraries |
| `pdf` | The layout of the PDF button: `libraries` (only `jsPDF` is needed), and optionally `pageSize`, `orientation`, `filename`. Default: the first layout of `exportable.pdf` |
| `palette` | `"default"`, `"pastel"`, `"vivid"`, `"mono"` |
| `legend` | Where the legend starts: `"top"`, `"bottom"` (default), `"left"`, `"right"`, `"none"` |
| `docked` | Open new charts docked under the grid |
| `width`, `height` | Size of a new floating chart (560 x 400) |
| `toolbarButton` | A **Chart** button in the toolbar |
| `menu` | Set `false` to leave "Chart…" out of the right-click menus |
| `filename` | File name of images (default `"chart"`) |

```tsx
chart={{ types: ["column", "line", "pie"], defaultType: "line", palette: "pastel", legend: "right", docked: true, toolbarButton: true }}
```

**Print and PDF.** **Print** opens the browser's print dialog with the chart alone on the page (nothing else of your app), scaled to the page, and from there the user can also choose "Save as PDF". It needs nothing installed. **PDF** downloads the chart as a one-page PDF (a sharp picture, centred inside half-inch margins; landscape for a wide chart, portrait for a tall one). The PDF button needs the `jspdf` library, the same one the grid's PDF export uses, so it appears by itself when `exportable.pdf` has `libraries`; the chart takes `libraries`, `pageSize`, `orientation`, `filename` and also `title`, `header`, `footer`, `headerAlign`, `footerAlign`, `pageNumbers`, `margin`, `style`, `maxImageHeight` and `beforeRender` from the first layout, with the same rules as the table PDF (a string with `{date}`, `{page}`, `{pages}`; a React element; or a function). A function receives `{ page, pages, date, rows, chartTitle }` (`rows` is empty and `chartTitle` is the title typed on the chart). The table-only options (`body`, `rowStyle`, `cellStyle`, `tableTheme`, `autoTableOptions`) are ignored. When one layout is shared by the table PDF and the chart, a header written for the table appears on the chart too, which is usually what you want; give `chart.pdf` its own layout to make them differ.

```tsx
// 1. The grid already exports PDF: the chart gets a PDF button with the same libraries, nothing else to write
<DataGrid
  chart
  exportable={{
    formats: ["csv", "pdf"],
    pdf: { libraries: async () => ({ jsPDF: (await import("jspdf")).jsPDF, autoTable: (await import("jspdf-autotable")).default }) },
  }}
  ...
/>

// 2. Only charts need PDF (install just jspdf): give the libraries to the chart
<DataGrid
  chart={{
    pdf: { libraries: async () => ({ jsPDF: (await import("jspdf")).jsPDF }), pageSize: "a4", orientation: "landscape", filename: "marks-chart" },
  }}
  ...
/>

// 3. A title, header and footer on the chart's PDF: the same options as the table PDF
<DataGrid
  chart={{
    pdf: {
      libraries: async () => ({ jsPDF: (await import("jspdf")).jsPDF }),
      title: ({ chartTitle }) => `Report: ${chartTitle}`,   // above the chart; the chart's own title is in the picture
      header: "Greenfield Primary School - {date}",          // {date}, {page} and {pages} are filled in
      footer: "Confidential",
      headerAlign: "center",
      footerAlign: "right",
      pageNumbers: true,                                       // adds "Page 1 of 1" (off by default for a chart)
    },
  }}
  ...
/>

// 4. A header with a logo: a React element (needs html2canvas in libraries, as in the table PDF)
chart={{
  pdf: {
    libraries: async () => ({ jsPDF: (await import("jspdf")).jsPDF, html2canvas: (await import("html2canvas")).default }),
    header: <div style={{ display: "flex", alignItems: "center", gap: 8 }}><img src="/logo.png" height={32} /> <b>Greenfield Primary</b></div>,
  },
}}

// 5. Each of title, header and footer can be a string, an element, a function, or a component
const Letterhead = ({ chartTitle, date }: { chartTitle?: string; date: string }) => (
  <div style={{ display: "flex", justifyContent: "space-between" }}><b>Greenfield Primary</b><span>{chartTitle} · {date}</span></div>
);
chart={{ pdf: { libraries, header: Letterhead, footer: "Confidential", title: ({ chartTitle }) => chartTitle || "Chart" } }}

// 6. Choose the buttons yourself, in your wording of what to offer
<DataGrid chart={{ download: ["png", "pdf", "print"], pdf: { libraries } }} ... />
<DataGrid chart={{ download: ["copy", "png", "svg"] }} ... />     // no Print, no PDF (the old set)
```

**Remembering charts.** Add `"charts"` to `stateParts` with a `stateKey` and the open charts (type, series, titles, colours, position) are restored on the next visit: `stateParts={["columnOrder", "sort", "charts"]}`. Or save them yourself with `onChartChange` and `api.setCharts`.

**Good to know**
- Titles and labels typed on a chart belong to the chart only. They do not change the grid's data or headers.
- **Copy** puts a PNG on the clipboard. Browsers allow that only on https pages (or localhost). PNG, SVG, Print and PDF work everywhere.
- Without `jspdf` the PDF button is simply not shown (unless you ask for it in `download`, and then a click tells the user what to install).
- Colours and the font come from the grid's theme, so dark themes work, and the saved picture keeps them.
- Charts are drawn with the library's own SVG code: no chart library is needed. Animation respects `prefers-reduced-motion`.
- Dropping a column that is not numeric as a series is refused (it can still be the labels).
- A chart holds up to 2000 rows.

Demo: **Charts** (`#charts`).

### 6.74 Animated opening and closing of groups

**Master headers (columns).** Collapsing or expanding a master header ([6.67](#667-collapsing-a-group-hidewhencollapsed-and-the-chevron)) now animates: the columns narrow to nothing while they fade, and the columns next to them follow, then the reverse when the group opens. It takes 0.3 seconds. No option is needed.

**Hide and show columns.** The same slide happens when a column is hidden or shown: from the header right-click menu (Hide column, Show "Name", Show all hidden columns), from the Columns menu, and with `api.current?.hideColumns([...])` / `showColumns([...])`. Delete column slides shut the same way (see below); only `resetState()` is immediate.

**Grouped rows (`groupBy`).** Opening a group plays the row **enter** animation on its rows, one after another; closing a group keeps its rows on screen while they play the **exit** animation, then removes them. It uses the same settings as every other row animation, so you can change it:

```tsx
<DataGrid
  rows={rows}
  columns={columns}
  groupBy="class"
  rowAnimation={{ enter: "slide-down", exit: "fade" }}    // how group rows open and close
  rowAnimationDuration={300}
  rowAnimationStagger={20}
/>

<DataGrid groupBy="class" animateRows={false} ... />      // no animation (also for the rows of everything else)
<DataGrid groupBy="class" rowAnimation="none" ... />       // none, when only the group rows should not move
```

Opening and closing all groups at once (`api.current?.expandAllGroups()` and `collapseAllGroups()`) animates every group. With "reduce motion" switched on in the operating system, or with `virtualize`, groups open and close at once without animation.

**Delete column.** "Delete column" (header right-click menu, or `api.current?.deleteColumns(["maths"])`) slides the column shut in 0.3 seconds while it fades, then removes it. The neighbouring columns follow. A column that is already hidden is removed at once.

```tsx
// Right-click a header → "Delete column" (needs contextMenu)
<DataGrid contextMenu rows={rows} columns={columns} onColumnsDelete={(fields) => console.log(fields)} />

// From code: two columns slide shut together
api.current?.deleteColumns(["maths", "english"]);
```

**Delete rows.** A deleted row (`deleteRows`, the Delete row menu item, or undoing an add) fades out as before and now also **closes its gap**: the cells shrink to nothing while the row fades, so the rows below glide up instead of jumping. Undoing the delete brings the row back with the enter animation.

```tsx
<DataGrid contextMenu onRowsChange={setRows} rows={rows} columns={columns} />   // right-click a row → Delete row

api.current?.deleteRows([3, 4]);       // both rows fade and close together, one after the other

<DataGrid animateRows={false} ... />   // rows (and group rows) disappear at once
<DataGrid rowAnimation="none" ... />   // the same for rows only
```

The gap closing applies to the built-in exit animation. If you give your own `rowExitAnimationClassName`, your class is used alone. With "reduce motion" on, or with `virtualize`, rows and columns are removed at once.

## 7. Demos

The repository contains a playground with one page per feature:

| Demo (`#id`) | Shows |
| --- | --- |
| Basic (`#basic`) | Opt-in sorting, global search, per-column filter dots with popups, pagination, controlled `SortModel[]` |
| Editing (`#editing`) | Enter-moves-down editing, Tab, validation with popup messages (`validate` returning text, `validationMessage`, an amber popup through `validationStyle`), locked cells, one-click selection, `onCellEdit`, `onValidationError` |
| Groups & drag (`#groups`) | Column groups with master headers, `flex` widths, dragging columns / groups / rows with a live gap and a faint copy, columns in and out of groups, the drag events and a reset button |
| Charts (`#charts`) | Charts inside cells (line, bars, progress) and the chart window opened from selected cells, with the toolbar button, docking, `openChart` from code, and Print and PDF with a choice of title, header and footer written as a component, elements, functions or plain text |
| Headers & tooltips (`#headers`) | Field names as headers, `defaultColumn`, groups inside groups with `defaults`, collapsing with the chevron, one `customFilter` on three columns, tooltips with a choice of animation, and the header and master-header menus |
| Spreadsheet tools (`#sheet`) | Fill down and the fill handle and a footer row (both switchable), block selection, copy and paste with Excel (with `validate` refusing 150), undo and redo, `cellRules` colours, openable rows, `groupBy`, add and delete rows, the right-click menu with an extra item, fit to content, `stateKey`, and a CSV with the group header |
| Marks sheet (`#marks`) | A school marks sheet with nested `marks.paper_1` fields: popup validation (0 to 80, 0 to 20), one-click cell selection, columns that collapse to width 0 with a `||` marker, and the `[{ marks_id, mark }]` list of changes |
| Custom components (`#custom`) | `cellRenderer`, `cellEditor`, `headerRenderer`, a custom funnel `filterIndicator`, a per-column indicator style, a `filterRenderer` in the popup |
| Checkboxes (`#checkboxes`) | Boolean columns with the three variants, an empty-label header, a custom `★` character, select-all headers, locking, styling from outside, and a standalone `Checkbox` |
| Styling (`#styling`) | Tailwind classes and inline styles, column `className` / `style`, and `stripeColors` |
| Pagination (`#pagination`) | Top, bottom and both, no pagination, the row animation toggle with two **custom animation classes**, a **row-number (sequence) column**, and a **controlled page and search** grid driven by outside buttons |
| Nested fields (`#nested`) | `contact.phone` style dot paths: editing, search, filter, sort, and proof the original data is not mutated |
| Row selection (`#selection`) | Multiple and single modes, controlled ids, `isRowSelectable`, Shift+click ranges, select-all across pages, `apiRef.selectAll()`, a Delete button |
| Server-side (`#server`) | A fake 237-row database with 700 ms latency: server sorting, multi-sort, search debounce, filters, paging, the loading skeleton (default and custom row), and a switch that makes the request fail so you can see the error and Retry |
| Columns (`#columns`) | Moving columns by dragging headers (one column locked, order shown and resettable), resizing, dragging a column to width 0 (and `minWidth` / `collapsible: false` to stop that), pinned columns on both sides, the Columns menu, arrow-key navigation, CSV export with `exportValue`, multi-column sort |
| Large data (`#large`) | 20,000 virtualized rows with search, sorting and a theme |
| Dates and filters (`#dates`) | `type: "date"` with the calendar editor and range-calendar filter, `dateMin` / `dateMax`, a `Date`-object column, from/to, number range, select and exact filters |
| Themes (`#themes`) | A switcher for none and all 8 themes |
| Animations and export (`#features`) | Pick the "in" and "out" animation from 12, add and remove rows (top, end, selected, all) and watch the other rows stay put; the rotating sort arrow, the default arrow and a custom indicator component; the Export menu (CSV, Excel, JSON, PDF) with a visible / selected / all choice and a PDF title, header and footer given as a string, a styled element with a logo, functions, or React components; filter comparison drop-downs (all eight, a short list, and none); a custom empty-state component |

Run it:

```bash
npm install
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`). Link straight to a demo with the `#id` in the table. The source for each demo is in `demo/examples/`, written as small, commented, copy-paste-able files.

The Styling demo loads Tailwind from its CDN, so it needs an internet connection. The rest works offline.

---

## 8. Development and building

### Project layout

```
src/
  index.ts                  Public exports
  components/Checkbox/      Checkbox.tsx, checkbox.css
  components/DataGrid/
    DataGrid.tsx            The grid (state, rendering, keyboard, selection, server mode, virtualization)
    types.ts                All public types, with doc comments
    ColumnFilter.tsx        The filter indicator and its popup (text, number, date, select)
    ColumnMenu.tsx          The "Columns" show / hide menu
    Popup.tsx               Portal popup used by the two above
    filters.ts              Filter kinds, matching and select options
    dates.ts                Date parsing and formatting helpers
    csv.ts                  CSV building and download
    hooks.ts                useControlled and a layout-effect helper
    paths.ts                Dot notation: FieldPath, getByPath, setByPath
    utils.ts                Small helpers
    datagrid.css            Layout and component styles (zero specificity)
    themes.css              The 8 themes
demo/                       Playground (not part of the package)
  examples/                 One file per demo page
vite.config.ts              Library build
vite.demo.config.ts         Playground dev server
```

### Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Starts the demo playground using the library source |
| `npm run typecheck` | Runs the TypeScript compiler without emitting files |
| `npm run build` | Builds `dist/`: ES module, CommonJS, bundled type definitions and `style.css` |

### Testing the built package in another app

```bash
npm run build
npm pack                                  # creates react-gridix-0.1.0.tgz
# in another project:
npm install /path/to/react-gridix-0.1.0.tgz
```

---

## 9. Troubleshooting

| Problem | Cause and fix |
| --- | --- |
| Everything looks unstyled | Import `react-gridix/style.css` once in your app |
| `theme="ocean"` does nothing | The theme CSS ships in `style.css`: make sure it is imported. The attribute `data-rg-theme` should appear on the grid root |
| Headers don't sort | Sorting is per column: add `sortable: true` to the column definition. There is no grid-level `sortable` prop any more |
| There is no search box | Pass `searchable` |
| There is no page info or page buttons | Pass `pagination`. Without it every row is shown and there is no footer |
| I can't find the filter input | Filters are per column: set `filterable: true`, then click the dot in the header |
| A date column shows `2026-11-05` instead of `Nov 5, 2026` | The column needs `type: "date"` |
| The date calendar never opens | The cell must be editable (`editable` on the grid or the column), then double-click it or press Enter / F2 |
| A sequence column shows nothing or a type error | Give it `type: "sequence"` and a `field` that starts with `#`, for example `{ field: "#", type: "sequence" }` |
| My custom row animation does nothing | `animateRows` is `false`, `virtualize` is on, or your class does not set `animation`. Check that the keyframes exist and that the class name is spelled the same in CSS |
| PDF export fails with `needs the jspdf and jspdf-autotable libraries` | Install `jspdf jspdf-autotable` (and `html2canvas` for a header / footer element) and pass them in `exportable.pdf.libraries`. Handle the error with `onExportError` |
| The PDF header / footer element has no image | The image must be loadable by the browser without being blocked: a bundled asset, a data URL, or a server that sends CORS headers |
| The comparison drop-down does not show in the filter popup | Add `filterOperators: true` (or a list) to that column. It applies to text columns only, and not with a custom `filterRenderer` |
| The wrong row animates out when I delete one | Give the grid `getRowId={(row) => row.id}`. Without it rows are identified by position |
| Removed rows do not animate | `animateRows` is off, `virtualize` is on, the exit animation is `"none"`, or the system asks for reduced motion. Rows are also replaced at once when the page changes |
| "Selected rows" is greyed out in the export menu | Nothing is selected yet, or `rowSelection` is off |
| The number filter popup asks for Min and Max, but I wanted text | Number columns default to a range filter. Set `filterType: "text"` |
| A typed filter feels slow, or fires on every key | Change the wait with `filterDebounce` on the grid (default 300 ms) or on one column. Use `0` for no waiting |
| Select filter lists the wrong labels | Pass `filterOptions` with `{ value, label }` pairs. `value` must equal what is stored in the row |
| Selecting rows does nothing | Add `rowSelection`. Give the grid `getRowId` so selection survives sorting and paging |
| The server grid asks for data twice on mount | In React StrictMode (development) effects run twice. The production build calls it once. Your handler should be safe to call repeatedly |
| The server grid shows no skeleton | `onQueryChange` must **return** the promise (`return fetch(...)` or an `async` function). A function that starts a request and returns nothing cannot be tracked. Alternatively pass `loading` |
| The server grid shows old rows after I changed a filter | You stored an older response last. Cancel the previous request with `AbortController` or compare a request counter |
| Page 1 is shown after every search | By design: the page resets when search, filters, sort or page size change |
| Resize handles do nothing | The column needs `resizable: true` |
| Pinned columns scroll away | The columns must be wider than the container (give them `width`s), otherwise there is nothing to scroll. Give pinned columns an explicit `width` |
| Virtualized rows look cut off or overlap | `rowHeight` is smaller than your content. Increase it, or shorten the content |
| Virtualized grid is tiny | It scrolls inside `maxHeight` (400 if unset). Set `maxHeight` |
| Arrow keys do nothing | Add `keyboardNavigation` and click or Tab into a cell first |
| CSV opens with strange characters in Excel | The file has a BOM and is UTF-8. Use Excel's Data > From Text if your version ignores it |
| CSV shows `$52,000` where I wanted `52000` | Add `exportValue: (v) => v` to the column |
| Type error on `field: "contact.phone"` | The path must exist in your row type (optional objects are fine). If `rows` is typed loosely (`any`), type the columns as `ColumnDef<Person>[]` |
| My checkbox column header is empty | By design: boolean columns default to no label. Set `headerName` to show one |
| No row animation | `animateRows` is off, `virtualize` is on, or the system has "reduce motion" turned on |
| My Tailwind class doesn't change the grid | Put it in the right slot (`classNames.headerCell`, and so on). The library CSS has zero specificity, so a class in the right place wins |
| Edits disappear on the next render | `rows` gets a new identity every render. Keep it in `useState` or `useMemo` |
| A custom editor, renderer or skeleton loses focus or resets while typing | The component is defined inline inside render. Move it to module level |
| Typing in a custom editor column doesn't start editing | By design: custom editors open with double-click, Enter or F2 |
| Enter doesn't move to the next row | The cell below is locked, you are on the last row of the page, or `enterMovesDown` is `false` |
| Changing `pageSize` or `defaultSort` after mount does nothing | They are initial values only. Control `page` / `sort` instead |
| A checkbox in a boolean column is greyed out and won't toggle | The cell isn't editable. Set `editable` on the grid, or `editable: true` on that column |
| Type error: `field` not assignable | `field` must be a key of your row type. Check the spelling, and that `ColumnDef<T>` uses the same `T` as `rows` |

---

## 10. Migrating from the earlier version

### `valueFormatter` takes one object

`valueFormatter(value, row)` is now `valueFormatter({ value, row, rowIndex, field, column })`, the same props as `cellRenderer` ([6.62](#662-valueformatter-gets-the-same-props-as-cellrenderer)). Change `valueFormatter: (v) => ...` to `valueFormatter: ({ value: v }) => ...`, and `(v, row) => ...` to `({ value: v, row }) => ...`.

### Renamed: react-gridix

The library is now **`react-gridix`**, and every CSS prefix changed from `rk` to `rg`.

| Before | Now |
| --- | --- |
| `npm install react-ui-kit` | `npm install react-gridix` |
| `import ... from "react-ui-kit"` | `import ... from "react-gridix"` |
| `import "react-ui-kit/style.css"` | `import "react-gridix/style.css"` |
| CSS variables `--rk-header-bg`, `--rk-primary`, ... | `--rg-header-bg`, `--rg-primary`, ... |
| Classes `.rk-grid__row`, `.rk-checkbox`, ... | `.rg-grid__row`, `.rg-checkbox`, ... |
| Theme selector `[data-rk-theme="brand"]` | `[data-rg-theme="brand"]` |

Search your project's CSS for `rk-` and replace it with `rg-`. A one-line fix in a Unix shell: `sed -i 's/\brk-/rg-/g' src/**/*.css`.

### Other changes

**Behaviour changes in the animation and export release**

- Rows are matched by `getRowId`, so sorting, searching and filtering no longer replay the entrance animation on every row: rows that stay are left alone, new rows animate in and removed rows animate out. A new page still animates all its rows in. Set `animateRows={false}` for the old look of none at all.
- The built-in entrance is now made of two classes: `rg-grid__row--enter` (timing) and `rg-row-in--slide-up` (the animation). If you restyled `.rg-grid__row--enter` it still works. The keyframes are named `rg-in-slide-up` etc. (`rg-row-in` is kept as an alias).
- `exportable` still gives a single "Export CSV" button unless you add `formats`. `ExportOptions.scope` gained `"visible"`.
- `FilterValue` gained `TextFilter` (`{ operator, value }`), used only by columns with `filterOperators`. If you read `filters` yourself, handle both a string and that object for such columns.
- PDF export uses `jspdf`, `jspdf-autotable` and `html2canvas`, which you install and pass in `exportable.pdf.libraries`. The package itself depends on none of them, so nothing changes if you do not use PDF.

Also new in the earlier release: `filterDebounce`, a smaller default checkbox (17px instead of 20px, with a tighter gap and a narrower selection column), a calendar for date cells and date filters, the `sequence` column type, `rowAnimationClassName`, and re-tuned theme colours (stronger header contrast, clearer inputs in the dark themes).

### Changed defaults

Three defaults changed so that every feature is opt-in.

| Before | Now | What to do |
| --- | --- | --- |
| Grid prop `sortable` (default `true`), column `sortable` override | **Column** `sortable` only, default `false`. The grid-level prop is gone | Add `sortable: true` to each column that should sort. Remove `sortable` / `sortable={false}` from the grid |
| `defaultSort` / `onSortChange` used one `SortModel` or `null` | `defaultSort` takes one `SortModel` **or an array**. `onSortChange` receives an **array** (empty when unsorted) | Change `(sort) => sort?.field` to `(sort) => sort[0]?.field` |
| `searchable` default `true` | Default `false` | Add `searchable` to grids that should show the search box |
| `pagination` default `true` | Default `false`. With it off there is no footer and no row count | Add `pagination` to grids that should page |
| Filters were text only | Filter kinds: text, exact, number, date, select | Nothing to change. Number columns now get a Min / Max popup, boolean columns a checkbox list |
| `FilterRendererProps` | Unchanged (`value: string`) | |

A quick way to get the old behaviour everywhere:

```tsx
// before: <DataGrid columns={columns} rows={rows} />
const withSorting = (cols: ColumnDef<Row>[]) => cols.map((c) => ({ sortable: true, ...c }));

<DataGrid columns={withSorting(columns)} rows={rows} searchable pagination />
```

Everything else in this document is new and optional.
