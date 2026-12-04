import { useMemo, useRef, useState } from "react";
import { DataGrid, type ColumnDef, type ColumnGroupDef, type DataGridApi } from "../../src";

// A small results table: marks per subject, with the subjects collected into groups
interface Result {
  id: number;
  learner: string;
  maths: number;
  physics: number;
  biology: number;
  english: number;
  kiswahili: number;
  total: number;
}

const names = ["Acalo Edna", "Baguma John", "Nakato Mary", "Okello Peter", "Namutebi Ruth", "Kato Samuel", "Akello Grace", "Ssemakula David"];
const initial: Result[] = names.map((learner, i) => {
  const m = [60 + i * 3, 52 + i * 4, 70 - i * 2, 48 + i * 5, 66 + (i % 3) * 7];
  return { id: i + 1, learner, maths: m[0], physics: m[1], biology: m[2], english: m[3], kiswahili: m[4], total: m.reduce((a, b) => a + b, 0) };
});

export function GroupsDemo() {
  const api = useRef<DataGridApi<Result> | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [layout, setLayout] = useState("");
  const say = (line: string) => setLog((l) => [line, ...l].slice(0, 6)); // newest first, keep six lines

  // A group is written like a column: it has a headerName and `children`. The children are normal column definitions.
  // `flex` shares the free width: the Learner column gets twice as much as one subject column.
  const columns = useMemo<Array<ColumnDef<Result> | ColumnGroupDef<Result>>>(
    () => [
      { field: "learner", headerName: "Learner", flex: 2, minWidth: 140, sortable: true },
      {
        headerName: "Sciences",
        groupId: "sciences",
        children: [
          { field: "maths", headerName: "Maths", flex: 1, align: "center", sortable: true },
          { field: "physics", headerName: "Physics", flex: 1, align: "center" },
          { field: "biology", headerName: "Biology", flex: 1, align: "center" },
        ],
      },
      {
        headerName: "Languages",
        groupId: "languages",
        children: [
          { field: "english", headerName: "English", flex: 1, align: "center" },
          { field: "kiswahili", headerName: "Kiswahili", flex: 1, align: "center" },
        ],
      },
      { field: "total", headerName: "Total", flex: 1, align: "center", sortable: true },
    ],
    [],
  );

  return (
    <>
      <ul className="demo-tips">
        <li><strong>Groups:</strong> <code>Sciences</code> and <code>Languages</code> are column groups. Each has a master header above its columns.</li>
        <li><strong>Move a column:</strong> drag a subject header sideways. The others slide aside to leave a gap, and a faint copy of the whole column follows the pointer.</li>
        <li><strong>Leave a group:</strong> drag a subject up over the master header row (the top row) and drop it outside the group. <strong>Join a group:</strong> drag a column between the columns of a group while the pointer is on the lower header row.</li>
        <li><strong>Move a group:</strong> drag the master header (<code>Sciences</code>) to a new place.</li>
        <li><strong>Move a row:</strong> drag the handle <code>⋮⋮</code> at the start of a row. Rows make room as you pass them. With the keyboard: focus the handle and press Alt+Shift+Up / Down.</li>
        <li><strong>Sizes:</strong> the columns use <code>flex</code>: Learner has <code>flex: 2</code>, every subject <code>flex: 1</code>. Resize the window and they stretch.</li>
        <li>Press Esc while dragging to cancel.</li>
      </ul>
      <DataGrid
        columns={columns}
        rows={initial}
        getRowId={(r) => r.id}
        apiRef={api}
        reorderableColumns
        reorderableRows
        // Column events: a drag starts, a drag ends (dropped or cancelled), and the saved layout changes
        onColumnDragStart={(e) => say(`column drag start: ${e.type} ${e.id}`)}
        onColumnDragEnd={(e) => say(`column drag end: ${e.id} ${e.cancelled ? "cancelled" : `dropped in ${e.toGroup ?? "no group"}`}`)}
        onColumnOrderChange={(order) => setLayout((l) => `${order.join(", ")}\n${l.split("\n")[1] ?? ""}`)}
        onColumnGroupsChange={(groups) =>
          setLayout((l) => `${l.split("\n")[0]}\n${Object.entries(groups).map(([f, g]) => `${f}: ${g ?? "-"}`).join(", ")}`)
        }
        // Row events
        onRowDragStart={(e) => say(`row drag start: ${(e.row as Result).learner}`)}
        onRowMove={(e) => say(`row moved: ${(e.row as Result).learner} from ${e.fromIndex + 1} to ${e.toIndex + 1}`)}
        onRowDragEnd={(e) => e.cancelled && say("row drag cancelled")}
      />
      <p className="demo-note">
        <button onClick={() => api.current?.setColumnOrder(null)}>Reset columns and groups</button>
      </p>
      <h2 className="demo-heading">Events</h2>
      <pre className="demo-json">{log.join("\n") || "Drag a column, a group or a row."}</pre>
      <h2 className="demo-heading">Saved layout (order, then group of each column)</h2>
      <pre className="demo-json">{layout || "Move something first."}</pre>
    </>
  );
}
