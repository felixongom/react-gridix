import { useMemo, useRef, useState } from "react";
import { DataGrid, type ChartType, type ColumnDef, type DataGridApi, type PdfExportOptions, type PdfPageContext, type PdfTitleContext } from "../../src";

// A marks sheet with three terms per learner. Shows both kinds of chart:
//  1. charts INSIDE cells (column `cellChart`): a line, bars, a progress bar
//  2. the chart POPUP (`chart` prop): select cells and right-click, or use the Chart button
interface Row {
  id: number;
  name: string;
  term1: number;
  term2: number;
  term3: number;
  attendance: number;
  trend: number[];
}

const names = ["Amina", "Brian", "Cynthia", "Daniel", "Esther", "Fred", "Grace", "Henry"];
const data: Row[] = names.map((name, i) => {
  const term1 = 40 + ((i * 17) % 45);
  const term2 = 45 + ((i * 11) % 45);
  const term3 = 50 + ((i * 7) % 45);
  return { id: i + 1, name, term1, term2, term3, attendance: 70 + ((i * 9) % 30), trend: [term1, term2, term3, Math.min(100, term3 + (i % 3) * 5 - 4)] };
});

const columns: ColumnDef<Row>[] = [
  { field: "name", width: 130 },
  { field: "term1", type: "number", editable: true },
  { field: "term2", type: "number", editable: true },
  { field: "term3", type: "number", editable: true },
  // A chart in the cell, made from several fields of the row (one number from each)
  { field: "#terms", headerName: "Terms", width: 130, cellChart: { type: "bar", fields: ["term1", "term2", "term3"], min: 0, max: 100 } },
  // A line from an array stored in the cell, with a dot on the last point and the last value written
  { field: "trend", headerName: "Trend", width: 150, cellChart: { type: "line", showLast: true, showValue: true } },
  // A progress bar for one number out of 100
  { field: "attendance", headerName: "Attendance %", width: 150, cellChart: { type: "progress", showValue: true } },
];

// A header written as a React component: it receives { page, pages, date, rows, chartTitle } as props.
// (It is drawn to a picture for the PDF, so it needs html2canvas; the demo's pdfLibraries has it.)
function Letterhead({ chartTitle, date }: PdfPageContext) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "3px solid #4f46e5", padding: "4px 0" }}>
      <b style={{ color: "#312e81", fontSize: 18 }}>Greenfield Primary School</b>
      <span style={{ color: "#6b7280", fontSize: 12 }}>{chartTitle || "Chart"} · {date}</span>
    </div>
  );
}

// What goes above, at the top and at the bottom of the chart's PDF. Each of title / header / footer may be
// a string, a React element, a function of the page, or a component; the selector below switches between them.
type PdfMode = "string" | "element" | "function" | "component" | "none";
function chartPdf(mode: PdfMode): PdfExportOptions {
  // Loaded only when a PDF is made (the chart needs only jsPDF; html2canvas is for elements and components)
  const libraries = async () => (await import("../pdfLibraries")).pdfLibraries;
  switch (mode) {
    case "string": // {date}, {page} and {pages} are filled in
      return { libraries, title: "Marks report", header: "Greenfield Primary School - {date}", footer: "Confidential, page {page} of {pages}", pageNumbers: false };
    case "element": // anything you can style; drawn to a picture
      return {
        libraries,
        title: <h2 style={{ margin: 0, color: "#4f46e5", fontFamily: "Georgia, serif" }}>Marks <em>report</em></h2>,
        header: <div style={{ borderBottom: "3px solid #4f46e5", fontWeight: 700, color: "#312e81" }}>Greenfield Primary School</div>,
        footer: <div style={{ textAlign: "center", fontSize: 11, color: "#6b7280" }}>Confidential. Do not share.</div>,
      };
    case "function": // called with { page, pages, date, rows, chartTitle }; returns a string or an element
      return {
        libraries,
        title: ({ chartTitle }: PdfTitleContext) => <h1>Report: {chartTitle || "Chart"}</h1>,
        header: ({ date }: PdfPageContext) => `Greenfield Primary School DATA (${date})`,
        footer: ({ page, pages }: PdfPageContext) => `Page ${page} of ${pages}`,
        pageNumbers: false,
      };
    case "component": // a React component gets the same values as props
      return { libraries, title: ({ chartTitle }: PdfTitleContext) => chartTitle || "Chart", header: Letterhead, footer: "Confidential" };
    default: // no title, header or footer: just the chart
      return { libraries };
  }
}

export function ChartsDemo() {
  const api = useRef<DataGridApi<Row> | null>(null);
  const [type, setType] = useState<ChartType>("column");
  const [docked, setDocked] = useState(false);
  const [pdfMode, setPdfMode] = useState<PdfMode>("component");
  const pdf = useMemo(() => chartPdf(pdfMode), [pdfMode]);
  return (
    <div>
      <p>
        Drag across the term cells, right-click and choose <b>Chart selected cells…</b> (or press the Chart button). In the window: drag the title bar, resize
        from any edge, click the title or an axis to type, double-click a legend entry or a label to rename it, click a bar and press Delete,
        drag a column header onto the chart to add it, and use Copy, PNG, SVG or Print to take the picture away and PDF.
        The PDF takes the title, header and footer chosen below (needs <code>npm install jspdf html2canvas</code>; see the docs, 6.73).
      </p>
      <div style={{ display: "flex", gap: 12, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label>
          New charts start as{" "}
          <select value={type} onChange={(e) => setType(e.target.value as ChartType)}>
            {(["column", "bar", "line", "area", "stacked", "pie", "donut", "scatter", "radar"] as const).map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label>
          PDF title, header and footer{" "}
          <select aria-label="PDF title, header and footer" value={pdfMode} onChange={(e) => setPdfMode(e.target.value as PdfMode)}>
            <option value="component">a component (Letterhead)</option>
            <option value="element">React elements</option>
            <option value="function">functions</option>
            <option value="string">plain text</option>
            <option value="none">none</option>
          </select>
        </label>
        <label><input type="checkbox" checked={docked} onChange={(e) => setDocked(e.target.checked)} /> Dock under the grid</label>
        {/* From code: a line chart of the three terms for every learner */}
        <button type="button" onClick={() => api.current?.openChart({ type: "line", fields: ["term1", "term2", "term3"], labelField: "name", rows: "all", title: "Marks by term" })}>
          Open “Marks by term”
        </button>
        <button type="button" onClick={() => api.current?.closeChart()}>Close all charts</button>
      </div>
      <DataGrid
        apiRef={api}
        rows={data}
        columns={columns}
        getRowId={(r) => r.id}
        cellSelection
        clipboard
        undoRedo
        contextMenu
        reorderableColumns
        // key: charts start over when these options change
        key={`${type}-${docked}`}
        chart={{ toolbarButton: true, defaultType: type, docked, filename: "marks-chart", pdf }}
        onChartChange={(charts) => console.log("charts:", charts.length)}
      />
    </div>
  );
}
