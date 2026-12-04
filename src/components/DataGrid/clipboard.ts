/**
 * Text that goes to and comes from the clipboard when cells are copied and pasted.
 * Spreadsheets (Excel, Google Sheets) use tab-separated text: a tab between cells, a line break between rows,
 * and quotes around a cell that itself holds a tab, a line break or a quote.
 */

/** One cell as clipboard text. */
function encode(value: string): string {
  return /[\t\r\n"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Rows of cells -> tab-separated text. */
export function toTsv(matrix: string[][]): string {
  return matrix.map((row) => row.map(encode).join("\t")).join("\n");
}

/**
 * Tab-separated text -> rows of cells. Understands quoted cells (with tabs, line breaks and doubled quotes inside),
 * and both \n and \r\n line breaks. A single trailing line break (which Excel always adds) does not make an extra row.
 */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") {
      quoted = true; // a quote only opens a quoted cell at the start of the cell
    } else if (ch === "\t") {
      endCell();
    } else if (ch === "\n") {
      endRow();
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += ch;
    }
    i++;
  }
  // The last line has no line break after it (unless the text ended with one)
  if (cell !== "" || row.length > 0 || text === "") endRow();
  return rows;
}
