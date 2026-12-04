import { useState } from "react";
import { DataGrid, type CellEditEvent, type ColumnDef, type ValidationErrorEvent } from "../../src";
import { makeEmployees, money, type Employee } from "../data";

const columns: ColumnDef<Employee>[] = [
  // editable: false locks the whole column
  { field: "id", headerName: "ID", type: "number", width: 70, editable: false },
  // validate returns the error text (shown in a popup above the cell) or true to accept
  { field: "name", headerName: "Name", validate: (v) => (String(v).trim().length > 0 ? true : "Name is required") },
  // Returning plain false uses validationMessage instead
  { field: "email", headerName: "Email", validate: (v) => /^\S+@\S+\.\S+$/.test(String(v)), validationMessage: "Enter an email like name@example.com" },
  {
    field: "salary",
    headerName: "Salary",
    type: "number",
    align: "right",
    valueFormatter: ({ value: v }) => (v === null || v === undefined ? "" : money.format(v)),
    validate: (v) => (v === null || Number(v) >= 0 ? true : "Salary cannot be negative"),
    // Each column can have its own popup look: an amber popup here instead of red
    validationStyle: { background: "#b45309" },
  },
  // editable can also be a function, so it is decided per cell
  { field: "status", headerName: "Status", editable: ({ row }) => row.department !== "Support" },
];

export function EditingDemo() {
  const [rows, setRows] = useState(() => makeEmployees(30));
  const [enterMovesDown, setEnterMovesDown] = useState(true);
  const [log, setLog] = useState<string[]>([]);

  // Fires for every rejected edit (the popup is already shown by the grid)
  const onValidationError = (e: ValidationErrorEvent<Employee>) =>
    setLog((l) => [`#${e.rowId} ${e.field}: ${JSON.stringify(e.value)} rejected (${e.message})`, ...l].slice(0, 5));

  const onCellEdit = (e: CellEditEvent<Employee>) =>
    setLog((l) => [`#${e.row.id} ${e.field}: ${JSON.stringify(e.oldValue)} → ${JSON.stringify(e.newValue)}`, ...l].slice(0, 5));

  return (
    <>
      <ul className="demo-tips">
        <li>Click a cell once to select it (nothing opens; this grid has no <code>keyboardNavigation</code>, so no ring is drawn). Then press Enter or F2, double-click, or just start typing to replace the value.</li>
        <li>Enter saves and starts editing the cell below. Shift+Enter goes up. Tab moves across. Esc cancels.</li>
        <li>Salary only takes numbers of 0 or more and Email needs an @. A bad value leaves the editor open, marked in red, with the reason in a popup above the cell. Typing again hides it, and so does Esc.</li>
        <li>The ID column is locked, and Status is locked for the Support department.</li>
      </ul>
      <div className="demo-controls">
        <label>
          <input type="checkbox" checked={enterMovesDown} onChange={(e) => setEnterMovesDown(e.target.checked)} />
          Enter moves down
        </label>
      </div>
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        editable
        enterMovesDown={enterMovesDown}
        onRowsChange={setRows}
        onCellEdit={onCellEdit}
        onValidationError={onValidationError}
        searchable
        pagination
        pageSize={10}
      />
      <h2 className="demo-heading">Last edits and rejected values (onCellEdit, onValidationError)</h2>
      <ul className="demo-log">
        {log.length === 0 && <li>No edits yet</li>}
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </>
  );
}
