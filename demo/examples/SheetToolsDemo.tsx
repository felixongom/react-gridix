import { useMemo, useRef, useState } from "react";
import { DataGrid, type CellRangeEvent, type ColumnDef, type ColumnGroupDef, type DataGridApi } from "../../src";

// A marks sheet used to show the spreadsheet-style tools: block selection, copy and paste, undo, rules,
// opening a row, grouping rows, adding and deleting rows, the right-click menu and a saved layout.
interface Mark {
  id: number;
  learner: string;
  stream: string;
  maths: number | null;
  english: number | null;
  science: number | null;
  note: string;
}

const names = ["Acalo Edna", "Baguma John", "Nakato Mary", "Okello Peter", "Namutebi Ruth", "Kato Samuel", "Akello Grace", "Ssemakula David", "Nabirye Joan"];
const initial: Mark[] = names.map((learner, i) => ({
  id: i + 1,
  learner,
  stream: ["A", "B", "C"][i % 3], // three streams, used for "group rows by"
  maths: 40 + ((i * 17) % 55),
  english: 45 + ((i * 11) % 50),
  science: i === 4 ? null : 35 + ((i * 23) % 60), // one empty mark, so the "empty" rule has something to show
  note: "",
}));

let nextId = 100; // ids for the rows added in the demo

export function SheetToolsDemo() {
  const api = useRef<DataGridApi<Mark> | null>(null);
  const [rows, setRows] = useState(initial);
  const [block, setBlock] = useState<CellRangeEvent<Mark> | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [grouped, setGrouped] = useState(false);
  const [fillOn, setFillOn] = useState(true); // fill and the footer row are opt-in: these switches show the difference
  const [footerOn, setFooterOn] = useState(true);
  const say = (line: string) => setLog((l) => [line, ...l].slice(0, 6));

  // `cellRules`: styles added to a cell when its value passes a test. First match wins unless you list several.
  const failing = { when: { lt: 50 }, style: { background: "#fee2e2", color: "#991b1b", fontWeight: 600 } };
  const strong = { when: { gte: 80 }, style: { background: "#dcfce7", color: "#166534" } };
  const missing = { when: { empty: true }, style: { background: "#fef9c3" } };

  const columns = useMemo<Array<ColumnDef<Mark> | ColumnGroupDef<Mark>>>(
    () => [
      // "count" shows how many learners are in the list
      { field: "learner", headerName: "Learner", minWidth: 150, sortable: true, footer: "count" as const, footerFormatter: (n: number) => `${n} learners` },
      { field: "stream", headerName: "Stream", width: 90, align: "center" },
      {
        headerName: "Marks (out of 100)",
        groupId: "marks",
        children: ([
          { field: "maths", headerName: "Maths" },
          { field: "english", headerName: "English" },
          { field: "science", headerName: "Science" },
        ] as const).map((c) => ({
          ...c,
          type: "number" as const,
          align: "center" as const,
          editable: true,
          sortable: true,
          width: 100,
          // Marks must be 0 to 100: a pasted value outside that is refused and reported in onPasteCells
          validate: (v: unknown) => (v === null || v === "" || (typeof v === "number" && v >= 0 && v <= 100) ? true : "Enter a mark from 0 to 100"),
          cellRules: [failing, strong, missing],
          // Footer row: the class average of each subject, to one decimal
          footer: "avg" as const,
          footerFormatter: (n: number) => n.toFixed(1),
        })),
      },
      { field: "note", headerName: "Note", editable: true, minWidth: 140 },
    ],
    [],
  );

  return (
    <>
      <ul className="demo-tips">
        <li><strong>Select a block:</strong> drag over cells, or click one and Shift+click another (or Shift+Arrow). Ctrl+A selects everything. Esc clears.</li>
        <li><strong>Copy and paste:</strong> Ctrl+C / Ctrl+X / Ctrl+V. Paste in Excel or Google Sheets, or copy from there into the marks. A value over 100 is refused.</li>
        <li><strong>Undo:</strong> Ctrl+Z and Ctrl+Y. A whole paste is one step. Select marks and press Delete to clear them, then undo.</li>
        <li><strong>Right-click</strong> a cell for Copy, Paste, Undo, Insert row and Delete row. Right-click a header for sort, hide and fit to content. Double-click a column edge to fit it.</li>
        <li><strong>Rules:</strong> marks under 50 are red, 80 and over green, empty yellow (<code>cellRules</code>).</li>
        <li><strong>Fill:</strong> select a mark and press Ctrl+D to copy the cell above, or select a block and Ctrl+D to copy its first row down. Drag the small square at the corner of the selection to copy down further (<code>fill</code>).</li>
        <li><strong>Footer row:</strong> the class average under each subject, and the number of learners under Learner (<code>footerRow</code>). It follows the search and filters.</li>
        <li><strong>Open a row</strong> with the chevron to see more. <strong>Group by stream</strong> with the button below.</li>
        <li>Rearrange and resize columns, hide one, sort, then reload the page: the layout is remembered (<code>stateKey</code>).</li>
      </ul>
      <p className="demo-note">
        <button onClick={() => setGrouped((g) => !g)}>{grouped ? "Stop grouping" : "Group by stream"}</button>{" "}{grouped && <span className="demo-note">Click a group header to open or close it: its rows animate in and out.</span>}{" "}
        <button onClick={() => api.current?.addRow({ learner: "New learner", stream: "A" }, { position: "end" })}>Add row</button>{" "}
        <button onClick={() => api.current?.undo()}>Undo</button> <button onClick={() => api.current?.redo()}>Redo</button>{" "}
        <button onClick={() => api.current?.autoSizeColumns()}>Fit all columns</button>{" "}
        <button onClick={() => api.current?.resetState()}>Reset layout</button>{" "}
        <label><input type="checkbox" checked={fillOn} onChange={(e) => setFillOn(e.target.checked)} /> fill</label>{" "}
        <label><input type="checkbox" checked={footerOn} onChange={(e) => setFooterOn(e.target.checked)} /> footerRow</label>{" "}
        <button onClick={() => void api.current?.exportAs("csv")}>Download CSV (with group header)</button>
      </p>
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        apiRef={api}
        onRowsChange={setRows}
        // Block selection, clipboard and undo
        cellSelection
        clipboard
        undoRedo={50}
        // Fill (Ctrl+D and the fill handle) and the footer row: both only exist while their prop is on
        fill={fillOn}
        onFill={(e) => say(`filled ${e.filled} cells (${e.source})`)}
        footerRow={footerOn ? { label: "Class average", scope: "filtered" } : false}
        onCellSelectionChange={setBlock}
        onCopyCells={(e) => say(`copied ${e.rows.length} x ${e.fields.length} cells${e.cut ? " (cut)" : ""}`)}
        onPasteCells={(e) => say(`pasted ${e.pasted} cells${e.rejected.length ? `, refused ${e.rejected.length}: ${e.rejected[0].message}` : ""}`)}
        // Right-click menu, with one extra item of our own
        contextMenu
        contextMenuItems={(ctx, items) =>
          ctx.area === "cell" ? [...items, { id: "sep-mine", separator: true }, { id: "note", label: "Add a note", onClick: () => say(`note for ${(ctx.row as Mark).learner}`) }] : items
        }
        // Rows can be added and deleted: createRow makes the blank row
        createRow={() => ({ id: nextId++, learner: "", stream: "A", maths: null, english: null, science: null, note: "" })}
        onRowAdd={(e) => say(`row added at ${e.index + 1} (${e.source})`)}
        onRowsDelete={(e) => say(`${e.rows.length} row(s) deleted (${e.source})`)}
        // An openable row, and grouping
        renderDetail={({ row }) => (
          <div style={{ padding: "8px 16px" }}>
            <strong>{row.learner}</strong>: average {average(row)}
          </div>
        )}
        groupBy={grouped ? "stream" : undefined}
        // Remember order, widths, hidden columns and sort in this browser
        stateKey="demo-sheet-tools"
        reorderableColumns
        exportable
      />
      <h2 className="demo-heading">Selected block</h2>
      <pre className="demo-json">{block ? `${block.rows.length} rows x ${block.fields.length} columns: ${block.fields.join(", ")}` : "Nothing selected."}</pre>
      <h2 className="demo-heading">Events</h2>
      <pre className="demo-json">{log.join("\n") || "Copy, paste, add or delete something."}</pre>
    </>
  );
}

/** Average of the marks that are filled in. */
function average(r: Mark): string {
  const m = [r.maths, r.english, r.science].filter((v): v is number => typeof v === "number");
  return m.length ? (m.reduce((a, b) => a + b, 0) / m.length).toFixed(1) : "-";
}
