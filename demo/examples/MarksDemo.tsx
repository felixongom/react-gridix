import { useMemo, useState } from "react";
import { DataGrid, type CellEditEvent, type ColumnDef } from "../../src";

// Sample data in the shape of a school marks sheet: nested marks, with a matching marks_id for every paper
interface Learner {
  learner_id: number;
  learner: string;
  gender: "F" | "M";
  stream: string;
  papers: Record<string, string>;
  marks: Record<string, number | null>;
  marks_id: Record<string, number>;
  aoi_marks: Record<string, number | null>;
  grade_letter: string;
}

const names = ["ACALO EDNA EDITH", "BAGUMA JOHN", "NAKATO MARY", "OKELLO PETER", "NAMUTEBI RUTH", "KATO SAMUEL", "AKELLO GRACE", "SSEMAKULA DAVID"];
const initial: Learner[] = names.map((learner, i) => ({
  learner_id: i + 1,
  learner,
  gender: i % 2 === 0 ? "F" : "M",
  stream: i < 4 ? "A" : "B",
  papers: { paper_1: "LIT 1", paper_2: "LIT 2" },
  marks: { paper_1: i === 0 ? null : 40 + i * 6, paper_2: i === 2 ? null : 35 + i * 5 },
  marks_id: { marks_1_id: 3900 + i * 2 + 1, marks_2_id: 3900 + i * 2 + 2 },
  aoi_marks: { paper_1: 8 + i },
  grade_letter: ["E", "D", "C", "C", "B", "B", "A", "A"][i],
}));

/** One rule for every mark column: blank is fine, otherwise a number from 0 to max. Returns the error text or true. */
const markRule = (max: number) => (value: unknown) => {
  if (value === null || value === undefined || value === "") return true;
  if (Number.isNaN(Number(value))) return "Enter a number";
  if (Number(value) < 0 || Number(value) > max) return `Mark must be between 0 and ${max}`;
  return true;
};

export function MarksDemo() {
  const [rows, setRows] = useState(initial);
  // Edited marks as { marks_id: { marks_id, mark } }, so editing the same cell twice keeps only the latest value
  const [changes, setChanges] = useState<Record<number, { marks_id: number; mark: number | null }>>({});

  const columns = useMemo<ColumnDef<Learner>[]>(
    () => [
      { field: "#", headerName: "#", type: "sequence", width: 44 },
      { field: "learner", headerName: "LEARNER", width: 200, overflow: "ellipsis", sortable: true, resizable: true, reorderable: false },
      { field: "gender", headerName: "SEX", align: "center", resizable: true },
      { field: "stream", headerName: "STREAM", align: "center", sortable: true, resizable: true },
      // AOI marks: 0 to 20
      { field: "aoi_marks.paper_1", headerName: "A1", type: "number", width: 100, align: "center", editable: true, resizable: true, validate: markRule(20) },
      // One column per paper, built from the papers object: 0 to 80
      ...Object.entries(initial[0].papers).map(([paper, title]) => ({
        field: `marks.${paper}` as `marks.${string}`,
        headerName: title,
        type: "number" as const,
        width: 100,
        align: "center" as const,
        editable: true,
        resizable: true,
        validate: markRule(80),
      })),
      { field: "grade_letter", headerName: "GRADE", align: "center", resizable: true },
    ],
    [],
  );

  // After each saved edit, build the [{ marks_id, mark }] list that you would send to your server
  const onCellEdit = (e: CellEditEvent<Learner>) => {
    if (!e.field.startsWith("marks.")) return;
    const n = e.field.split(".")[1].replace("paper_", ""); // "paper_1" -> "1"
    const marksId = e.row.marks_id[`marks_${n}_id`]; // 3901
    setChanges((prev) => ({ ...prev, [marksId]: { marks_id: marksId, mark: e.newValue as number | null } }));
  };

  return (
    <>
      <ul className="demo-tips">
        <li><strong>Select:</strong> click a cell once. It gets a ring (this grid has <code>keyboardNavigation</code>) and nothing opens. Start typing to replace the mark, or press Enter, F2 or double-click to edit.</li>
        <li><strong>Validate:</strong> type 95 in a Paper column (the limit is 80) or 25 in A1 (the limit is 20) and press Enter. The reason pops up above the cell.</li>
        <li><strong>Collapse:</strong> drag the right edge of SEX, STREAM or any mark column to the left until it closes. A double bar <code>||</code> stays there. Drag it right or double-click it to open the column.</li>
        <li><strong>Move:</strong> drag a header to move a column, for example put PAPER 2 before PAPER 1. LEARNER is locked (<code>reorderable: false</code>): it cannot be dragged and nothing can be moved across it.</li>
        <li><strong>Output:</strong> every valid edit appears below as <code>{"{ marks_id, mark }"}</code>. A blank cell is saved as <code>null</code>.</li>
      </ul>
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(r) => r.learner_id}
        editable
        keyboardNavigation
        reorderableColumns
        searchable
        onRowsChange={setRows}
        onCellEdit={onCellEdit}
      />
      <h2 className="demo-heading">Changes to save</h2>
      <pre className="demo-json">{JSON.stringify(Object.values(changes), null, 2)}</pre>
    </>
  );
}
