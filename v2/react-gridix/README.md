# react-gridix

A React `DataGrid` and the `Checkbox` it uses. Row selection, server-side mode, typed per-column filters, date columns with a date picker, in-cell editing, resize / pin / hide, keyboard navigation, export to CSV / Excel / JSON / PDF, in and out row animations, filter comparisons, virtualization, loading skeletons, column groups, tooltips, a right-click menu, spreadsheet tools and 8 themes. TypeScript, plain CSS.

```tsx
import { DataGrid, type ColumnDef } from "react-gridix";
import "react-gridix/style.css";
```

**Everything is opt-in.** A bare grid is a plain read-only table. You switch each feature on:

```tsx
interface Task { id: number; title: string; due: string; budget: number; status: string }

const columns: ColumnDef<Task>[] = [
  { field: "id", headerName: "ID", type: "number", width: 70, pinned: "left" },
  { field: "title", headerName: "Task", sortable: true, filterable: true, resizable: true },
  { field: "due", headerName: "Due", type: "date", sortable: true, filterable: true },   // date picker + From/To filter
  { field: "budget", headerName: "Budget", type: "number", sortable: true, filterable: true }, // Min/Max filter
  { field: "status", headerName: "Status", sortable: true, filterable: true, filterType: "select" }, // checkbox list
];

<DataGrid
  columns={columns}
  rows={rows}
  getRowId={(r) => r.id}
  editable
  onRowsChange={setRows}
  searchable          // search box
  pagination          // row count and page controls
  rowSelection        // checkbox column
  multiSort           // Shift+click for more sort columns
  columnMenu          // show / hide columns
  keyboardNavigation  // arrow keys
  exportable={{ filename: "tasks" }}   // Export CSV button
  theme="aurora"
/>
```

## What you switch on, and where

| Feature | Switch | Default |
| --- | --- | --- |
| Sorting | `sortable: true` **per column** | off |
| Multi-column sort | `multiSort` | off |
| Search box | `searchable` | off |
| Page info and controls | `pagination` | off |
| Column filter | `filterable: true` per column | off |
| Row selection | `rowSelection` (`true`, `"multiple"`, `"single"`) | off |
| Server-side mode | `serverSide` + `onQueryChange` | off |
| Resize / pin | `resizable: true` / `pinned: "left" \| "right"` per column | off |
| Show / hide columns | `columnMenu` | off |
| Arrow-key navigation | `keyboardNavigation` | off |
| Export (CSV, Excel, JSON, PDF) | `exportable` (`formats`) | off |
| Virtualization | `virtualize` | off |
| Theme | `theme` | none |

Columns can be moved by dragging a header when you add `reorderableColumns` (section 6.43). Columns can be collected into **groups** with a master header (`{ headerName, children: [...] }`, 6.44), dragged in and out of groups, sized with `flex` (6.48), and rows can be dragged with `reorderableRows` (6.46). The other items slide aside to leave a gap while you drag, and drag events are available (6.47).

## Columns, headers and tooltips

```tsx
import type { ColumnDef, ColumnGroupDef, CustomFilter, ValueFormatterParams } from "react-gridix";

// 1. One filter, many columns (see "Custom filter" below)
const bandFilter: CustomFilter<Result, string[]> = { component: BandPicker, matches: ({ filterValue, value }) => filterValue.includes(band(value as number)) };

const columns: Array<ColumnDef<Result> | ColumnGroupDef<Result>> = [
  { field: "first_name" },                       // header: "First Name" (made from the field)
  { field: "userID", headerName: "Admission no." }, // headerName always wins
  {
    headerName: "Results", groupId: "results", align: "center",
    defaults: { type: "number", width: 90 },     // given to every column inside
    children: [
      { field: "average", hideWhenCollapsed: false },
      {
        headerName: "Sciences", collapsible: true,        // a group inside a group, with a chevron
        children: [
          { field: "maths", customFilter: bandFilter, hideWhenCollapsed: true },
          { field: "physics", customFilter: bandFilter, hideWhenCollapsed: true },
        ],
      },
    ],
  },
];

<DataGrid
  columns={columns}
  rows={rows}
  defaultColumn={{ sortable: true, resizable: true, filterable: true }}   // every column starts with these
  contextMenu                          // right-click headers and master headers: copy, cut, paste, clear, hide, show, delete
  clipboard
  tooltipAnimation="pop" tooltipDelay={300}
/>
```

- **`valueFormatter` takes the same props as `cellRenderer`**: `valueFormatter: ({ value, row, rowIndex, field, column }) => ...` (6.62).
- **`defaultColumn`** gives every column the same starting settings; a column's own setting wins (6.63).
- **Header names** are made from the field: `firstName`, `first_name` become "First Name"; `headerName` wins (6.64).
- **`customFilter`** is an object (`component`, `matches`, `isActive`) you define once and use on many columns (6.65).
- **Master headers** can be styled, aligned, given a renderer, a tooltip and `defaults` for their children, and can hold other groups (6.66).
- **Collapse a group**: `hideWhenCollapsed` on columns, and the master header gets an animated chevron (6.67).
- **Tooltips are functions returning JSX** on cells (`tooltip`), headers (`headerTooltip`) and master headers (`tooltip` in the group), with animations `fade`, `slide-*`, `zoom`, `flip-*`, `rotate`, `skew`, `blur`, `bounce`, `pop`, `grow` (6.68).
- **Header menus**: Copy, Cut, Paste, Clear content, Hide, Show hidden, Delete column (slides shut, as deleted rows close their gap), Sort, Fit, Collapse (6.69).
- The **fill handle** sits exactly on the corner of the selection (6.70).
- **`headerActionScope`**: `"page"` (default), `"filtered"` or `"all"` decides which rows the header menu's Copy, Cut, Paste and Clear content use. Dragging the fill handle on a block of several rows and columns repeats the whole block downward (6.71).

```tsx
<DataGrid pagination contextMenu clipboard undoRedo fill cellSelection headerActionScope="filtered" ... />
```

```tsx
// Tooltips
{ field: "name",
  tooltip: ({ row, value }) => <div><b>{String(value)}</b><div>{row.email}</div></div>,
  headerTooltip: ({ headerName }) => `Click ${headerName} to sort` }
{ headerName: "Marks", tooltip: ({ fields, collapsed }) => `${fields.length} columns${collapsed ? " (closed)" : ""}`, children: [...] }

// valueFormatter with the row
{ field: "score", valueFormatter: ({ value, row }) => `${value} / ${row.outOf}` }

// Your own header-menu item, and removing one
contextMenuItems={(ctx, items) => ctx.area === "group"
  ? [...items, { id: "totals", label: `Totals of ${ctx.groupId}`, onClick: () => showTotals(ctx.fields!) }]
  : items.filter((i) => i.id !== "delete-column")}
```

## Charts

Charts in cells and chart popups, both opt-in. No chart library is needed (they are plain SVG).

```tsx
const columns: ColumnDef<Learner>[] = [
  { field: "name" },
  { field: "term1", type: "number" },
  { field: "term2", type: "number" },
  { field: "terms", headerName: "Trend", cellChart: { type: "line", showLast: true } },                       // [55, 62, 70] in the cell
  { field: "#bars", headerName: "Terms", cellChart: { type: "bar", fields: ["term1", "term2", "term3"] } },   // one number from each field
  { field: "attendance", cellChart: { type: "progress", showValue: true } },                                  // out of 100
];

<DataGrid columns={columns} rows={rows} cellSelection contextMenu undoRedo
  chart={{ toolbarButton: true, types: ["column", "line", "pie", "scatter"], palette: "pastel" }}
  onChartChange={(charts) => save(charts)} />

api.current?.openChart({ type: "line", fields: ["term1", "term2"], labelField: "name", rows: "all", title: "Marks by term" });
```

- **Open** from the right-click menu (selected cells, a column header or a master header), the Chart toolbar button, or `api.openChart()`.
- **Nine types:** column, bar, line, area, stacked, pie, donut, scatter, radar. Switch in the window.
- **In the window:** drag the title bar, resize from any edge, maximise (▢ or double-click the title bar) or dock under the grid; click the title or an axis title to type; double-click a legend entry or label to rename it; click a legend entry to hide a series; drag the legend to another side; select a bar and press Delete to remove it from the chart (your data is unchanged); drag a column header onto the chart to add it; Ctrl+Z undoes; Options for grid lines, values, colours, min, max and decimals.
- **Take it away:** Copy (paste the picture into Word or Docs), PNG, SVG, **Print** (the chart alone on the page) and **PDF** (a one-page PDF; shown when the grid has `exportable.pdf.libraries`, or give `chart={{ pdf: { libraries } }}`; the chart PDF accepts the same `title`, `header` and `footer` as the table PDF). Pick the buttons with `chart={{ download: ["png", "pdf", "print"] }}`.
- Charts follow the grid when you edit, filter or sort. `"charts"` in `stateParts` remembers them. See 6.73 in DOCUMENTATION.md.

## Spreadsheet tools

All of these are off until you switch them on:

```tsx
<DataGrid
  columns={columns}
  rows={rows}
  onRowsChange={setRows}
  getRowId={(r) => r.id}
  cellSelection                       // drag or Shift+click a block of cells (6.49)
  clipboard                           // Ctrl+C / X / V, works with Excel and Google Sheets (6.50)
  undoRedo                            // Ctrl+Z / Ctrl+Y (6.51)
  contextMenu                         // right-click menu on cells and headers (6.55)
  createRow={() => ({ id: crypto.randomUUID() })}   // for "Insert row" and api.addRow() (6.54)
  renderDetail={({ row }) => <Notes row={row} />}   // an openable row (6.53)
  groupBy="stream"                    // group rows under header rows (6.53)
  fill                                // Ctrl+D and a fill handle to copy cells down (6.60)
  footerRow={{ label: "Total" }}      // totals / averages under the rows; set `footer: "sum"` on columns (6.61)
  stateKey="marks-sheet"              // remember order, widths, hidden columns, sort (6.56)
  exportable={{ formats: ["csv", "xlsx", "pdf"] }}  // group names become a header row in the file (6.58)
/>
```

Colour a cell by its value with `cellRules` on a column (6.52):

```tsx
{ field: "maths", type: "number", cellRules: [
  { when: { lt: 50 }, style: { background: "#fee2e2" } },
  { when: { gte: 80 }, style: { background: "#dcfce7" } },
  { when: { empty: true }, style: { background: "#fef9c3" } },
] }
```

Double-click a column's resize edge to fit it to its content (6.57). Screen readers get row and column counts, and a live region that says what changed (6.59). New CSS variables: `--rg-range-bg`, `--rg-detail-bg`, `--rg-group-bg`, `--rg-menu-bg`, `--rg-fill-handle`, `--rg-footer-bg`, `--rg-footer-text`.

## Row selection

```tsx
const [ids, setIds] = useState<(string | number)[]>([]);

<DataGrid
  rowSelection                                   // or "single"
  getRowId={(r) => r.id}
  selectedRowIds={ids}                           // controlled (or defaultSelectedRowIds)
  onSelectionChange={(s) => setIds(s.ids)}       // s = { ids, rows }
  isRowSelectable={(r) => r.status !== "archived"}
  ...
/>
```

Select-all works across all pages, Shift+click selects a range, and the selection survives paging and sorting.

## Server-side mode

```tsx
const load = useCallback(async (q: GridQuery) => {
  // q = { sort, filters, search, page, pageSize }
  const res = await fetch("/api/people?" + new URLSearchParams({ page: String(q.page), pageSize: String(q.pageSize), search: q.search }));
  if (!res.ok) throw new Error("failed");        // shows an error row with Retry
  const body = await res.json();
  setRows(body.rows);
  setTotal(body.total);
}, []);

<DataGrid serverSide columns={columns} rows={rows} rowCount={total} pagination searchable onQueryChange={load} />
```

`onQueryChange` runs on mount and whenever the sort, search (debounced), a filter or the page changes. **Return a promise and the grid shows a loading skeleton until it settles.**

### Skeleton per column

A column can draw its own placeholder while loading, with `skeleton` (a component that draws ONE cell). Columns without one keep the default bar, and the grid's `skeletonRow` is not used when any column has one (6.32).

```tsx
import type { ColumnDef, SkeletonCellProps } from "react-gridix";

// Round avatar plus a text line, for the name column only
const NameSkeleton = ({ rowIndex }: SkeletonCellProps) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 28, height: 28, borderRadius: "50%", background: "#e5e7eb" }} />
    <span style={{ height: 10, borderRadius: 4, background: "#e5e7eb", width: 60 + (rowIndex % 3) * 20 }} />
  </div>
);

const columns: ColumnDef<User>[] = [
  { field: "name", skeleton: NameSkeleton },                                   // custom placeholder
  { field: "email" },                                                          // default bar
  { field: "status", skeleton: () => <span style={{ display: "inline-block", width: 56, height: 20, borderRadius: 10, background: "#e5e7eb" }} /> },
];

<DataGrid rows={rows} columns={columns} loading={loading} loadingRows={8} />
```

### Loading skeleton, and a custom one per row

```tsx
function RowSkeleton({ rowIndex }: SkeletonRowProps<Person>) {
  return <div className="my-skeleton" style={{ width: `${50 + (rowIndex * 13) % 40}%` }} />;
}

<DataGrid serverSide onQueryChange={load} skeletonRow={RowSkeleton} loadingRows={6} ... />
```

Or force it yourself: `loading={isFetching}`.

## Controlled state

Search, filters, sort, page and selection are each controlled when you pass the value and its callback:

```tsx
<DataGrid
  search={search} onSearchChange={setSearch}
  filters={filters} onFiltersChange={setFilters}
  sort={sort} onSortChange={setSort}
  page={page} onPageChange={setPage}
  ...
/>
```

## Typed filters

Typed filters (text, exact, number) wait for the user to stop typing before they apply: 300 ms by default (`filterDebounce` on the grid), or a different wait per column. Enter applies at once.

```tsx
<DataGrid filterDebounce={500} columns={[{ field: "email", filterable: true, filterDebounce: 800 }]} ... />
```

| `filterType` | Popup | Value |
| --- | --- | --- |
| `"text"` (default for text) | text box, contains | `"sales"` |
| `"exact"` | text box, equals | `"active"` |
| `"number"` (default for numbers) | Min / Max | `{ min, max }` |
| `"date"` (default for dates) | From / To pickers | `{ from, to }` |
| `"select"` (default for booleans) | checkbox list from the data or `filterOptions` | `["open", "done"]` |

## Date columns

`type: "date"` formats the value (`dateLocale`, `dateFormat`), edits it with a built-in calendar (type the date or click a day; `dateMin` / `dateMax` limit it; the filter has a From / To range calendar), sorts by day and filters by range. Rows can hold `"2026-11-05"`, a `Date`, or a timestamp, and edits keep that shape.

```tsx
{ field: "due", type: "date", editable: true, sortable: true, dateLocale: "en-GB", dateFormat: { dateStyle: "long" } }
```

## Row numbers

```tsx
{ field: "#", type: "sequence", headerName: "No.", width: 64 }   // 1, 2, 3 ... starts again at 1 after a search or filter
```

Numbers follow the filtered, sorted list and continue across pages (`sequenceRestartEachPage` restarts them on each page, `sequenceStart` changes the first number).

## Row animations (in and out)

Rows are matched by `getRowId`: rows that stay are left alone, a new row adds itself with an "in" animation, and a removed row animates "out" where it was.

```tsx
<DataGrid getRowId={(r) => r.id} rowAnimation="zoom" ... />
<DataGrid rowAnimation={{ enter: "slide-left", exit: "fade" }} rowAnimationDuration={500} rowAnimationStagger={40} ... />
```

12 built-in styles, each with an in and an out: `fade`, `slide-up` (default), `slide-down`, `slide-left`, `slide-right`, `zoom`, `flip-x`, `flip-y`, `rotate`, `skew`, `blur`, `bounce` (and `none`). `animateRows={false}` turns them off.

Your own CSS classes work too, one for arriving rows and one for leaving rows:

```tsx
<DataGrid rowAnimationClassName="row-fade-left" rowExitAnimationClassName="row-fade-right" ... />
```

```css
@keyframes fade-left { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
@keyframes fade-right { to { opacity: 0; transform: translateX(24px); } }
.row-fade-left  { animation: fade-left 0.45s ease-out both; animation-delay: calc(var(--rg-i, 0) * 45ms); }
.row-fade-right { animation: fade-right 0.3s ease-in forwards; }
```

Every row has `--rg-i` for staggering. Pass a function `(row, index) => className` to choose per row.

## Filter comparisons

Text columns can offer a drop-down in the filter popup (contains, does not contain, equals, not equal, starts with, does not start with, ends with, does not end with). It is opt-in per column:

```tsx
{ field: "name", filterable: true, filterOperators: true }                                     // all eight
{ field: "email", filterable: true, filterOperators: ["contains", "startsWith"], filterOperator: "startsWith" }
{ field: "city", filterable: true }                                                            // no drop-down, always "contains"
```

With it on, the filter value is `{ operator, value }`; without it, a plain string.

## Sort indicator

```tsx
<DataGrid sortIndicator="arrow" ... />          // smooth arrow that rotates when the sort changes
<DataGrid sortIndicator={MyIndicator} ... />    // your component: ({ column, direction, priority }) => ...
```

The default stays the small ▲ ▼ ↕ text arrow. `SortArrow` is exported for use inside your own indicator.

## Custom empty state

```tsx
function NothingHere({ reason, clearAll }: EmptyStateProps<User>) {
  return reason === "no-results" ? <button onClick={clearAll}>Clear filters</button> : <p>No users yet</p>;
}
<DataGrid emptyComponent={NothingHere} ... />      // instead of emptyMessage
```

## Resize, pin, hide, keyboard

```tsx
const columns = [
  { field: "id", width: 70, pinned: "left" },
  { field: "name", width: 160, pinned: "left", resizable: true },
  { field: "email", width: 280, resizable: true, minWidth: 120 },
  { field: "notes", hidden: true },                // starts hidden, shown from the Columns menu
  { field: "status", width: 120, pinned: "right", hideable: false },
];
<DataGrid columnMenu keyboardNavigation columns={columns} rows={rows} />
```

Arrow keys, Home / End (Ctrl for first / last cell), Page Up / Down move between cells. Enter or F2 edits.

## Export: CSV, Excel, JSON, PDF

```tsx
<DataGrid rowSelection pagination getRowId={(r) => r.id}
  exportable={{
    filename: "employees",
    formats: ["csv", "xlsx", "json", "pdf"],      // several formats -> an "Export" menu
    pdf: { libraries, title: "Employee list", footer: "Confidential, page {page} of {pages}" },
  }} ... />
```

The menu lets the user choose **Visible rows**, **All matching rows** or **Selected rows**, then a format.

| Format | You get | Needs |
| --- | --- | --- |
| `csv` | Displayed text, opens anywhere. Cells starting with `=`, `+`, `-`, `@` are made safe | nothing |
| `xlsx` | A real workbook: bold header, frozen header rows, auto-filter, sized columns, real numbers, dates and booleans, merged group headers | nothing |
| `json` | Array of objects with real numbers and ISO dates | nothing |
| `pdf` | Paged table with title, header, footer, page numbers, colours, or your own body | `jspdf`, `jspdf-autotable` (and `html2canvas` for elements) |

Master headers are written as extra header rows, one per level, in CSV, Excel (merged cells) and PDF (spanning cells). Switch off with `groupHeaders: false`. `exportValue` on a column sets what is written; `onExportError` handles failures.

### From code

```tsx
const api = useRef<DataGridApi<Task> | null>(null);
<DataGrid apiRef={api} rowSelection ... />

api.current?.exportXlsx({ scope: "selected", filename: "picked", sheetName: "Picked" });
api.current?.exportJson({ scope: "visible", jsonKeys: "header", jsonIndent: 0 });
await api.current?.exportPdf({ scope: "filtered", pdf: { title: "All tasks" } });
await api.current?.exportAs("csv", { scope: "page" });
const csv  = api.current!.getCsv();             // build without downloading
const blob = await api.current!.getPdf();        // e.g. upload to your server
```

`exportXlsx` and `exportPdf` return promises that reject on failure (a missing library, say).

### PDF in detail

**1. Install and pass the libraries.** The package never imports them, so your bundle only has them if you use PDF:

```bash
npm install jspdf jspdf-autotable html2canvas   # html2canvas only for header/footer/title/body elements
```

```tsx
const libraries = async () => ({
  jsPDF: (await import("jspdf")).jsPDF,
  autoTable: (await import("jspdf-autotable")).default,
  html2canvas: (await import("html2canvas")).default,
});
exportable={{ formats: ["pdf"], pdf: { libraries } }}
```

**2. Header, footer and title.** Each is a string, a React element, or a function (called for every page).

```tsx
pdf: {
  libraries,
  title: ({ rows }) => `Staff list (${rows.length} people)`,
  header: "Acme Corporation, People report ({date})",       // {page} {pages} {date} are filled in
  footer: ({ page, pages }) => <div style={{ textAlign: "center", fontSize: 11 }}>Confidential - {page}/{pages}</div>,
  headerAlign: "left", footerAlign: "center",                // for strings
  maxImageHeight: 90,                                        // tallest element, in points
}
```

Elements are drawn to pictures with `html2canvas`: use inline styles, same-origin or CORS-enabled images, and `display: flex` to lay them out across the page width.

**Several PDF layouts.** `pdf` can be an object or an **array of objects**. Each item gets its own button in the Export menu, named by `label`; `id` and `filename` are optional.

```tsx
exportable={{
  filename: "marks",
  formats: ["csv", "pdf"],
  pdf: [
    { label: "Report sheet", libraries, title: "Marks sheet", matchGridStyle: true },                                  // marks.pdf
    { id: "cards", label: "Learner cards", libraries, filename: "learner-cards", body: { component: Card, columns: 2, rows: 4 } },
    { label: "Summary (landscape)", libraries, orientation: "landscape" },                                              // marks-3.pdf
  ],
}}
// From code: choose a layout by position or id
await api.current?.exportPdf({ pdfPreset: "cards", scope: "selected" });
const blob = await api.current!.getPdf({ pdfPreset: 2 });
```

The Export menu then has one button per layout, **All PDFs** (separate files) and **All PDFs in one ZIP**. From code: `await api.current?.exportAllPdfs({ scope: "selected" }, "zip")`.

A single object works exactly as before (see 6.72 in DOCUMENTATION.md).

**3. Page setup.**

| Option | Default | Meaning |
| --- | --- | --- |
| `orientation` | `"auto"` | `"portrait"`, `"landscape"`, or landscape when more than 6 columns |
| `pageSize` | `"a4"` | `"a3"`, `"a4"`, `"a5"`, `"letter"`, `"legal"` |
| `margin` | `36` | Points (72 = 1 inch): a number or `{ top, right, bottom, left }` |
| `fontSize` | `9` | Table text size |
| `tableTheme` | `"striped"` | `"striped"`, `"grid"`, `"plain"` |
| `pageNumbers` | `true` | "Page 1 of 3" bottom right |
| `fontName` + `beforeRender` | | Register another font (Arabic, Chinese...) |

```tsx
pdf: { fontName: "NotoSans", beforeRender: (doc) => { doc.addFileToVFS("NotoSans.ttf", base64); doc.addFont("NotoSans.ttf", "NotoSans", "normal"); } }
```

**4. Colours and style.** `matchGridStyle: true` copies the grid's on-screen colours. `style` sets your own. Order of strength: defaults, grid look, flat options (`headColor`...), then `style`.

```tsx
pdf: {
  libraries,
  matchGridStyle: true,                                // copy the grid...
  style: {                                             // ...then override
    headColor: "#0f766e", headTextColor: "#fff",
    stripeColors: ["#ffffff", "#f1f5f9"], bodyTextColor: "#0f172a",
    pageBackground: "#ffffff", borderColor: "#cbd5e1", borderWidth: 0.4,
    cellPadding: { top: 6, bottom: 6, left: 8, right: 8 },
    columns: { salary: { align: "right", fontStyle: "bold", width: 90 }, notes: { width: "wrap" } },
  },
}
```

**5. Colour rows and cells from your data.**

```tsx
pdf: {
  rowStyle: (row) => row.status === "overdue" ? { backgroundColor: "#fee2e2", textColor: "#991b1b" } : undefined,
  cellStyle: ({ field, value }) => field === "total" && Number(value) > 1000 ? { fontStyle: "bold", textColor: "#b91c1c" } : undefined,
}
// or one look for all: rowStyle: { textColor: "#111827" }
```

**6. A custom body** (cards, labels, certificates) instead of the table:

```tsx
const Card = ({ row, index, count }: PdfBodyItemProps<User>) => (
  <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 8 }}><b>{row.name}</b> <small>{index + 1}/{count}</small><div>{row.email}</div></div>
);
pdf: { libraries, body: { component: Card, columns: 2, rows: 4, gap: 12 } }   // 8 cards per page
pdf: { libraries, body: "{index}. {name} <{email}>" }                          // template string
pdf: { libraries, body: (row) => `${row.name}` }                               // function
```

`rows: "auto"` fits as many as the page holds; `perPage` is a second limit. A PDF holds the rows on screen (or the selected rows); `"filtered"` falls back to `"visible"`.

**7. Anything else**: `autoTableOptions` goes to jspdf-autotable last:

```tsx
pdf: { autoTableOptions: { rowPageBreak: "avoid", didParseCell: (d) => { if (d.column.index === 5) d.cell.styles.textColor = [220, 38, 38]; } } }
```

See DOCUMENTATION.md 6.19, 6.36 and 6.37 for every option.

## Virtualization

```tsx
<DataGrid virtualize rowHeight={40} maxHeight={480} rows={twentyThousandRows} ... />
```

Only the visible rows are rendered. Rows must have a fixed height.

## Themes

`theme` is one of `"ocean"`, `"midnight"`, `"sunset"`, `"forest"`, `"lavender"`, `"coffee"`, `"graphite"`, `"aurora"`, or your own `[data-rg-theme="name"]` block of CSS variables. Nothing changes unless you pass it.

```css
[data-rg-theme="brand"] { --rg-header-bg: #7c3aed; --rg-header-text: #fff; --rg-selected-bg: #ede9fe; }
```

## Editing, nested fields, custom components, checkboxes

- Double-click, Enter / F2, or just type. Enter saves and moves down, Tab moves across, Esc cancels. Dot paths such as `"contact.phone"` work everywhere and never mutate your data.
- `cellRenderer`, `cellEditor`, `headerRenderer`, `filterRenderer`, `filterIndicator` take your own components (define them at module level).
- `type: "boolean"` columns show a `Checkbox` (`variant: "button" | "tick" | "native"`, custom `indicator`, `headerCheckbox` for select-all). The standalone `<Checkbox />` is exported too.

## Styling

Remove the bars with `showToolbar={false}` and `showFooter={false}` (the features keep working). Add classes to parts with `classNames={{ cell: "border border-teal-400 py-2" }}`: that puts those classes on every body cell.

The built-in CSS has zero specificity, so Tailwind classes or any of your own win without `!important`. Use `className` / `style` on the root, `classNames` / `styles` for parts, per-column `className` / `style`, and CSS variables (`--rg-header-bg`, `--rg-row-hover`, `--rg-selected-bg`, `--rg-primary`, ...).

## Upgrading

- **`valueFormatter` takes one object** (breaking). `(v, row) => ...` becomes `({ value: v, row }) => ...`. It also gets `rowIndex`, `field` and `column`.
- The package is `react-gridix` and CSS variables, classes and the theme attribute use the `rg-` prefix (they used `rk-`). Sorting is chosen per column (`sortable: true`), and `searchable` / `pagination` default to `false`. See the migration table in [DOCUMENTATION.md](./DOCUMENTATION.md#10-migrating-from-the-earlier-version).

See [DOCUMENTATION.md](./DOCUMENTATION.md) for the full guide with many more examples.

## Demos

`npm run dev` opens a playground with 19 pages: Basic, Editing, Marks sheet, Groups & drag, Headers & tooltips, Charts, Spreadsheet tools, Custom components, Checkboxes, Styling, Pagination, Nested fields, Row selection, Server-side, Columns, Large data, Dates and filters, Themes, and Animations and export (source in `demo/examples/`). Headers & tooltips (`#headers`) shows `defaultColumn`, groups inside groups, collapsing, one custom filter on three columns, tooltip animations and the header menus.

## Scripts

- `npm run dev` – demo playground
- `npm run build` – build `dist/` (ES + CJS + types + CSS)
- `npm run typecheck` – TypeScript check
