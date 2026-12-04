import { useMemo, useState } from "react";
import { DataGrid, type CellEditableParams, type ColumnDef, type ColumnGroupDef, type ColumnGroupHeaderParams, type CustomFilter, type TooltipAnimation } from "../../src";

// A marks sheet written with field names only (no headerName): "first_name" shows as "First Name", "mathsScore" as "Maths Score".
interface Row {
  id: number;
  first_name: string;
  lastName: string;
  mathsScore: number;
  englishScore: number;
  scienceScore: number;
  attendance_days: number;
  remarks: string;
}

const names = ["Amina", "Brian", "Cynthia", "Daniel", "Esther", "Fred", "Grace", "Henry"];
const data: Row[] = names.map((n, i) => ({
  id: i + 1,
  first_name: n,
  lastName: ["Okello", "Nabirye", "Kato", "Akello", "Mugisha", "Namutebi", "Ssemakula", "Auma"][i],
  mathsScore: 30 + ((i * 17) % 65),
  englishScore: 40 + ((i * 13) % 55),
  scienceScore: 25 + ((i * 29) % 70),
  attendance_days: 60 + ((i * 7) % 30),
  remarks: i % 3 === 0 ? "Needs support in revision" : "On track",
}));

/** A grade of a mark. */
const band = (n: number) => (n < 50 ? "Below 50" : n < 75 ? "50 to 74" : "75 and above");

/**
 * ONE custom filter, defined once and given to three columns. The popup lists the bands as check boxes; `matches` keeps the rows whose
 * mark is in a ticked band. It reads `column` so the same component can say which column it is filtering.
 */
const bandFilter: CustomFilter<Row, string[]> = {
  component: ({ column, value = [], onChange }) => (
    <div style={{ display: "grid", gap: 6, padding: 4 }}>
      <strong>{column.headerName ?? column.field}</strong>
      {["Below 50", "50 to 74", "75 and above"].map((b) => (
        <label key={b}>
          <input type="checkbox" checked={value.includes(b)} onChange={(e) => onChange(e.target.checked ? [...value, b] : value.filter((x) => x !== b))} /> {b}
        </label>
      ))}
    </div>
  ),
  matches: ({ filterValue, value }) => filterValue.includes(band(value as number)),
  isActive: (v) => v.length > 0,
};

const animations: TooltipAnimation[] = ["fade", "pop", "grow", "zoom", "slide-up", "slide-down", "flip-x", "bounce", "blur", "rotate"];

export function HeadersDemo() {
  const [animation, setAnimation] = useState<TooltipAnimation>("pop");
  const [log, setLog] = useState<string[]>([]);
  const say = (line: string) => setLog((l) => [line, ...l].slice(0, 5));

  const columns = useMemo<Array<ColumnDef<Row> | ColumnGroupDef<Row>>>(
    () => [
      {
        headerName: "Learner",
        // Everything in `defaults` is given to the columns inside (here and in the groups below it); a column's own setting wins
        defaults: { pinned: "left" },
        children: [
          // No headerName: shown as "First Name" and "Last Name"
          { field: "first_name", width: 120, headerTooltip: () => "Click to sort. Drag to move.", tooltip: ({ row }: CellEditableParams<Row>) => <b>{row.first_name} {row.lastName}</b> },
          { field: "lastName", width: 120 },
        ],
      },
      {
        // A master header with a master header inside it (three header rows in all)
        headerName: "Results",
        groupId: "results",
        align: "left", // alignment of the master header text
        defaults: { type: "number", filterable: true, customFilter: bandFilter, width: 120, editable: true },
        tooltip: ({ fields, collapsed }: ColumnGroupHeaderParams) => (
          <div>
            Results: {fields.length} columns
            <br />
            {collapsed ? "Click to show the subjects" : "Click to hide the subjects"}
          </div>
        ),
        children: [
          // These columns hide while "Results" is collapsed; "Maths Score" stays (a group needs one column that stays)
          { field: "mathsScore", footer: "avg" },
          {
            headerName: "Languages",
            groupId: "languages",
            style: { fontStyle: "italic" },
            children: [
              { field: "englishScore", hideWhenCollapsed: true, tooltip: ({ value }: CellEditableParams<Row>) => <span>{band(value as number)}</span> },
              { field: "scienceScore", hideWhenCollapsed: true },
            ],
          },
        ],
      },
      {
        headerName: "Attendance and notes",
        defaults: { filterable: false },
        children: [
          { field: "attendance_days", type: "number", valueFormatter: ({ value, row }) => `${value} days (${row.first_name})` },
          { field: "remarks", width: 220, tooltip: ({ value }: CellEditableParams<Row>) => <div style={{ maxWidth: 220 }}>{String(value)}</div> },
        ],
      },
    ],
    []
  );

  return (
    <>
      <ul className="demo-tips">
        <li><strong>Header names:</strong> no column has a <code>headerName</code>. <code>first_name</code>, <code>lastName</code> and <code>mathsScore</code> become First Name, Last Name and Maths Score.</li>
        <li><strong>Default column:</strong> <code>defaultColumn</code> makes every column sortable, centred and at least 80px wide. Groups add their own <code>defaults</code> (the Learner columns are pinned, the Results columns are numbers with the same filter).</li>
        <li><strong>One filter, many columns:</strong> open the filter on any mark. It is the same <code>customFilter</code> object on all three.</li>
        <li><strong>Collapse:</strong> click <em>Results</em> or <em>Languages</em> (see the chevron turn). Columns with <code>hideWhenCollapsed</code> slide shut and fade, and the columns beside them follow. Hide and Show from the right-click menu slide the same way.</li>
        <li><strong>Tooltips:</strong> rest the pointer on a name, a header, the master headers or a remark. Pick the animation below.</li>
        <li><strong>Right-click</strong> a column header or a master header: Copy, Cut, Paste, Clear content, Hide, Show hidden columns, Delete column(s), Sort, Fit. Select some cells and press Ctrl+D (or drag the corner square) to fill down.</li>
      </ul>
      <p className="demo-note">
        Tooltip animation:{" "}
        <select value={animation} onChange={(e) => setAnimation(e.target.value as TooltipAnimation)}>
          {animations.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>{" "}
        <button onClick={() => data.length && setLog([])}>Clear log</button>
      </p>
      <DataGrid
        columns={columns}
        rows={data}
        getRowId={(r) => r.id}
        // Settings every column starts with
        defaultColumn={{ sortable: true, align: "center", minWidth: 80, resizable: true }}
        tooltipAnimation={animation}
        tooltipDelay={250}
        reorderableColumns
        // Header and master header menu, and the clipboard / fill it uses
        contextMenu
        clipboard
        cellSelection
        undoRedo
        fill
        footerRow={{ label: "Class average" }}
        onGroupCollapse={(e) => say(`${e.groupId} ${e.collapsed ? "collapsed" : "expanded"}`)}
        onColumnsDelete={(fields) => say(`deleted: ${fields.join(", ")}`)}
        stateKey="demo-headers"
      />
      <h2 className="demo-heading">Events</h2>
      <pre className="demo-json">{log.join("\n") || "Collapse a group or delete a column."}</pre>
    </>
  );
}
