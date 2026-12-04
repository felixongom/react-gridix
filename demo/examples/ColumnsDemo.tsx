import { useRef, useState } from "react";
import { DataGrid, type ColumnDef, type DataGridApi } from "../../src";
import { makeEmployees, money, type Employee } from "../data";

// A wide grid: more column width than the page has, so it scrolls sideways.
const columns: ColumnDef<Employee>[] = [
  // pinned columns stay in view while the rest scrolls
  { field: "id", headerName: "ID", type: "number", width: 70, pinned: "left", sortable: true, hideable: false },
  { field: "name", headerName: "Name", width: 200, pinned: "left", resizable: true, sortable: true, filterable: true },
  // minWidth above 0: this column can be dragged narrower, but it never closes (stops at 120px)
  // reorderable: false locks this column: it cannot be dragged and no move may push it to another place
  { field: "email", headerName: "Email", width: 280, minWidth: 120, resizable: true, sortable: true, reorderable: false },
  { field: "department", headerName: "Department", width: 170, resizable: true, sortable: true, filterable: true },
  { field: "salary", headerName: "Salary", type: "number", width: 150, align: "right", resizable: true, sortable: true, filterable: true, valueFormatter: ({ value: v }) => money.format(v) },
  // collapsible: false also keeps the column open (stops at 60px)
  { field: "rating", headerName: "Rating", type: "number", width: 110, resizable: true, collapsible: false, sortable: true },
  { field: "progress", headerName: "Progress %", type: "number", width: 140, resizable: true, sortable: true },
  { field: "joined", headerName: "Joined", type: "date", width: 150, resizable: true, sortable: true, filterable: true },
  // exportValue changes what ends up in the CSV for this column
  { field: "status", headerName: "Status", width: 130, pinned: "right", sortable: true, exportValue: (v) => String(v).toUpperCase() },
];

export function ColumnsDemo() {
  const [hiddenNow, setHiddenNow] = useState<string[]>([]);
  // The order the user gave the columns (from onColumnOrderChange). Save it, for example in localStorage, to restore it later.
  const [order, setOrder] = useState<string[]>([]);
  const [widthsNote, setWidthsNote] = useState("drag a header edge");
  const api = useRef<DataGridApi<Employee> | null>(null);
  const [csv, setCsv] = useState("");

  return (
    <>
      <ul className="demo-tips">
        <li><strong>Resize:</strong> drag the right edge of Name, Email, Department, Salary, Rating, Progress or Joined.</li>
        <li><strong>Collapse to 0:</strong> drag the edge of Department, Salary, Progress or Joined all the way left. The column closes and a thin double bar <code>||</code> marks the spot. Drag the bar right, or double-click it, to open the column again. Email (<code>minWidth</code>) and Rating (<code>collapsible: false</code>) never close.</li>
        <li><strong>Move columns:</strong> drag a header to a new place. A bar shows where it will land, and the column stays inside its group (ID and Name, the middle, Status). Email is locked (<code>reorderable: false</code>), so it cannot be dragged and nothing can move across it. With the keyboard, focus a header and press Alt+Shift+Left or Right. The order is shown under the grid.</li>
        <li><strong>Pin:</strong> ID and Name are pinned left, Status is pinned right. Scroll sideways and they stay.</li>
        <li><strong>Hide:</strong> the Columns button shows and hides columns (ID can never be hidden: <code>hideable: false</code>).</li>
        <li><strong>Select and keyboard:</strong> click a cell once to select it (a ring shows because this grid has <code>keyboardNavigation</code>, and nothing opens), then use the arrow keys, Home, End, Page Up and Page Down. Enter, F2, a double-click or just typing edits.</li>
        <li><strong>Export:</strong> the Export CSV button downloads what you see, in the order you gave the columns.</li>
      </ul>
      <DataGrid
        columns={columns}
        rows={makeEmployees(60)}
        getRowId={(r) => r.id}
        editable
        keyboardNavigation
        columnMenu
        reorderableColumns
        onColumnOrderChange={setOrder}
        onColumnVisibilityChange={setHiddenNow}
        exportable={{ filename: "employees", scope: "filtered" }}
        apiRef={api}
        multiSort
        searchable
        pagination
        pageSize={8}
        pageSizeOptions={[8, 16, 32]}
      />
      <p className="demo-note">Hidden columns: {hiddenNow.length ? hiddenNow.join(", ") : "none"} · {widthsNote}</p>
      <p className="demo-note">Column order: {order.length ? order.join(", ") : "not changed yet (drag a header)"}</p>
      <div className="demo-controls">
        <button onClick={() => api.current?.setColumnOrder(null)}>Reset column order</button>
      </div>
      <div className="demo-controls">
        <button
          onClick={() => {
            setCsv(api.current?.getCsv({ scope: "page" }) ?? "");
            setWidthsNote("CSV of the current page built with api.getCsv()");
          }}
        >
          Show CSV of this page
        </button>
      </div>
      {csv && <pre className="demo-json">{csv}</pre>}
    </>
  );
}
