import { createElement, isValidElement, type ComponentType, type ReactNode } from "react";
import { contrastText, parseColor, type RGB } from "./color";
import type { PdfBodyOptions, PdfExportOptions, PdfLibraries, PdfPadding, PdfRowStyle, PdfStyle } from "./types";

/*
  PDF export.

  The heavy lifting is done by small, popular libraries that YOUR APP hands to the grid through
  `exportable.pdf.libraries` (usually a function that imports them on demand), so apps that never export a
  PDF do not install, bundle or even resolve them:
    - jspdf            creates the PDF document
    - jspdf-autotable  lays the table out over as many pages as it needs
    - html2canvas      turns a header / footer given as a React element into a picture
  Install them with: npm install jspdf jspdf-autotable html2canvas
*/

/** What the PDF is made of. Everything is already text by now. */
export interface PdfTable {
  headers: string[];
  /** Group names above the headers: each covers `span` columns. Null or missing for a plain header. */
  groupRows?: { label: string; span: number }[][] | null;
  rows: string[][];
  /** Alignment of each column (numbers are usually right-aligned). */
  aligns: ("left" | "center" | "right" | undefined)[];
  /** The `field` of each column, so `style.columns` can address them. */
  fields: string[];
  /** The data row behind each table row (for `rowStyle` / `cellStyle`). */
  sources?: unknown[];
  /** The raw (unformatted) value of every cell. */
  raw?: unknown[][];
}

/** A header or footer, ready to draw. */
type Block =
  | { kind: "text"; text: string }
  | { kind: "image"; dataUrl: string; width: number; height: number };

const PX_TO_PT = 72 / 96; // CSS pixels are 1/96 inch, PDF points 1/72 inch
const INSTALL_HINT =
  "Install them with: npm install jspdf jspdf-autotable (and html2canvas for header / footer elements), then pass them in exportable.pdf.libraries.";

/** Loads a library on demand and turns a failed import into a message that says what to install. */
async function load<M>(name: string, importer: () => Promise<M>): Promise<M> {
  try {
    return await importer();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`PDF export needs the package "${name}", which could not be loaded (${reason}). ${INSTALL_HINT}`);
  }
}

/** Replaces {page}, {pages} and {date} in a header / footer string. */
function fillTokens(text: string, page: number, pages: number): string {
  return text.replace(/\{page\}/g, String(page)).replace(/\{pages\}/g, String(pages)).replace(/\{date\}/g, new Date().toLocaleDateString());
}

/** Waits until every <img> inside `host` has loaded (or failed, or 5 seconds passed) so the picture is not taken too early. */
async function imagesReady(host: HTMLElement): Promise<void> {
  const waits = Array.from(host.querySelectorAll("img")).map(
    (img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          })
  );
  await Promise.race([Promise.all(waits), new Promise((resolve) => setTimeout(resolve, 5000))]);
}

/**
 * Draws a React element off-screen and returns it as a PNG picture, `widthPt` points wide when laid out.
 * The element is rendered into a temporary container that is removed again, so nothing is left in the page.
 */
async function renderNode(node: ReactNode, widthPt: number, libs: PdfLibraries, bg: string, fg: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const html2canvas: any = libs.html2canvas;
  if (typeof html2canvas !== "function") {
    throw new Error(`A PDF header / footer element needs html2canvas. Add it to exportable.pdf.libraries. ${INSTALL_HINT}`);
  }
  const [client, dom] = await Promise.all([
    load("react-dom/client", () => import("react-dom/client")),
    load("react-dom", () => import("react-dom")),
  ]);

  const SCALE = 2; // render at twice the size so the picture stays sharp in the PDF
  const host = document.createElement("div");
  // Off-screen but still laid out and painted, which html2canvas needs
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.round(widthPt / PX_TO_PT)}px;background:${bg};color:${fg};font-family:system-ui,sans-serif;font-size:14px;`;
  document.body.appendChild(host);
  const root = client.createRoot(host);
  try {
    dom.flushSync(() => root.render(node as any));
    await imagesReady(host);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    const canvas: HTMLCanvasElement = await html2canvas(host, { scale: SCALE, backgroundColor: bg, useCORS: true, logging: false });
    return { dataUrl: canvas.toDataURL("image/png"), width: (canvas.width / SCALE) * PX_TO_PT, height: (canvas.height / SCALE) * PX_TO_PT };
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * What a title, header or footer can be: a string, a React element, a function that returns either, or a React component
 * (a function component, a class, `memo(...)` or `forwardRef(...)`) that receives the context as its props.
 * A function is first called as a plain function (the usual case: `({ page }) => "Page " + page`); when that throws, which is
 * what a component that uses hooks or a class does, it is rendered as a component instead.
 */
function evalSpec(spec: unknown, ctx: object): ReactNode {
  if (typeof spec === "function") {
    try {
      return (spec as (c: object) => ReactNode)(ctx);
    } catch {
      return createElement(spec as ComponentType<any>, ctx);
    }
  }
  // memo() and forwardRef() make objects, not functions; an element is also an object, but a ready one
  if (spec && typeof spec === "object" && !isValidElement(spec) && "$$typeof" in spec) return createElement(spec as unknown as ComponentType<any>, ctx);
  return spec as ReactNode;
}
/** Does this title / header / footer depend on the page (a function or a component)? Then it is drawn again for every page. */
const isDynamicSpec = (spec: unknown) => typeof spec === "function" || (!!spec && typeof spec === "object" && !isValidElement(spec) && "$$typeof" in spec);

/** A string (or number) becomes a text block, an element becomes a picture, empty values become nothing. */
async function toBlock(node: ReactNode, widthPt: number, maxHeight: number, libs: PdfLibraries, bg: string, fg: string): Promise<Block | null> {
  if (node === null || node === undefined || node === false || node === true || node === "") return null;
  if (typeof node === "string" || typeof node === "number") return { kind: "text", text: String(node) };
  const picture = await renderNode(node, widthPt, libs, bg, fg);
  // Shrink (never enlarge) so it fits the page width and the maximum height, keeping its proportions
  const k = Math.min(1, widthPt / picture.width, maxHeight / picture.height);
  return { kind: "image", dataUrl: picture.dataUrl, width: picture.width * k, height: picture.height * k };
}

const rgbCss = (c: RGB) => `rgb(${c[0]},${c[1]},${c[2]})`;
const FONT_STYLES = ["normal", "bold", "italic", "bolditalic"];

/** One number for all sides, or per side, as the four numbers autotable wants. */
function sides(value: PdfPadding | undefined, fallback: number): { top: number; right: number; bottom: number; left: number } {
  if (typeof value === "number") return { top: value, right: value, bottom: value, left: value };
  return { top: value?.top ?? fallback, right: value?.right ?? fallback, bottom: value?.bottom ?? fallback, left: value?.left ?? fallback };
}

/** Removes the keys that are undefined, so they never overwrite a value from a weaker source. */
function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Turns the three shapes `body` can have (string, function, object) into one object. */
function normalizeBody(body: PdfExportOptions["body"]): PdfBodyOptions | null {
  if (body === undefined || body === null) return null;
  if (typeof body === "string" || typeof body === "function") return { render: body };
  return body;
}

/**
 * Builds a PDF with the table, plus an optional header and footer on every page.
 *
 * Style sources, weakest to strongest: built-in defaults, the grid's own look (`gridStyle`, only when
 * `matchGridStyle` is on), the flat options (`headColor`, `fontSize`, `margin` ...), then `options.style`.
 * @returns the PDF as a Blob, ready to download.
 */
export async function buildPdf(table: PdfTable, options: PdfExportOptions = {}, gridStyle: PdfStyle = {}): Promise<Blob> {
  // The libraries come from the app: as an object, or from a function that imports them on demand
  let libs: PdfLibraries | undefined;
  try {
    libs = typeof options.libraries === "function" ? await options.libraries() : options.libraries;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`PDF export could not load jspdf / jspdf-autotable (${reason}). ${INSTALL_HINT}`);
  }
  if (!libs) throw new Error(`PDF export needs the jspdf and jspdf-autotable libraries. ${INSTALL_HINT}`);
  const JsPDF: any = libs.jsPDF;
  const autoTable: any = libs.autoTable;
  // A custom `body` is laid out by this file itself, so only the table needs autoTable
  if (typeof JsPDF !== "function" || (!options.body && typeof autoTable !== "function")) {
    throw new Error(`exportable.pdf.libraries must contain jsPDF (a class) and autoTable (a function). ${INSTALL_HINT}`);
  }

  const {
    title,
    header,
    footer,
    headerAlign = "left",
    footerAlign = "center",
    orientation = "auto",
    pageSize = "a4",
    tableTheme = "striped",
    pageNumbers = true,
    maxImageHeight = 90,
    beforeRender,
    autoTableOptions,
    rowStyle,
    cellStyle,
  } = options;

  // ---- the look: defaults < the grid (if asked) < flat options < style ----
  const st: PdfStyle = {
    ...gridStyle,
    ...defined({
      headColor: options.headColor,
      headTextColor: options.headTextColor,
      fontSize: options.fontSize,
      fontName: options.fontName,
      margin: options.margin,
    }),
    ...defined(options.style ?? {}),
  };
  const m = sides(st.margin, 36);
  const fontName = st.fontName ?? "helvetica";
  const fontSize = st.fontSize ?? 9;
  const pageBg = parseColor(st.pageBackground);
  // On a dark page the default text colours turn light, so nothing is unreadable
  const baseText: RGB = pageBg ? contrastText(pageBg) : [75, 85, 99];
  const textColor = parseColor(st.textColor) ?? baseText;
  const titleColor = parseColor(st.titleColor) ?? (pageBg ? contrastText(pageBg) : [17, 24, 39]);
  const headFill = parseColor(st.headColor) ?? [79, 70, 229];
  const headText = parseColor(st.headTextColor) ?? [255, 255, 255];
  const bodyText = parseColor(st.bodyTextColor);
  const stripeA = parseColor(st.stripeColors?.[0]);
  const stripeB = parseColor(st.stripeColors?.[1]);
  const bodyFill = parseColor(st.bodyColor) ?? stripeA ?? pageBg ?? undefined;
  const lineColor = parseColor(st.borderColor);

  const doc = new JsPDF({
    orientation: orientation === "auto" ? (!options.body && table.headers.length > 6 ? "landscape" : "portrait") : orientation,
    unit: "pt",
    format: pageSize,
  });
  if (beforeRender) await beforeRender(doc);

  const pageW: number = doc.internal.pageSize.getWidth();
  const pageH: number = doc.internal.pageSize.getHeight();
  const contentW = pageW - m.left - m.right;
  const TEXT_SIZE = 10;
  const LINE = 12;

  /** Paints the page background (once per page), under everything drawn later. */
  const painted = new Set<number>();
  const paintPage = (page: number) => {
    if (!pageBg || painted.has(page)) return;
    painted.add(page);
    doc.setFillColor(...pageBg);
    doc.rect(0, 0, pageW, pageH, "F");
  };
  paintPage(1);

  // ---- header and footer: measure them first, so the table leaves room for them on every page ----
  const elementBg = pageBg ? rgbCss(pageBg) : "#ffffff";
  const elementFg = rgbCss(textColor);
  const today = new Date().toLocaleDateString();
  const exportedRows = table.sources ?? [];
  // A header / footer may be a function of the page: it is measured once here and called again for every page below
  const resolveFor = (spec: unknown, page: number, pages: number): ReactNode => evalSpec(spec, { page, pages, date: today, rows: exportedRows });
  const headerBlock = await toBlock(resolveFor(header, 1, 99), contentW, maxImageHeight, libs, elementBg, elementFg);
  const footerBlock = await toBlock(resolveFor(footer, 1, 99), contentW, maxImageHeight, libs, elementBg, elementFg);

  doc.setFont(fontName, "normal");
  doc.setFontSize(TEXT_SIZE);
  /** Height of a block in points. Text is measured with the longest likely page numbers filled in. */
  const heightOf = (b: Block | null): number => {
    if (!b) return 0;
    if (b.kind === "image") return b.height;
    return (doc.splitTextToSize(fillTokens(b.text, 99, 99), contentW) as string[]).length * LINE;
  };
  const headerH = heightOf(headerBlock);
  const footerH = heightOf(footerBlock);

  const HEADER_TOP = Math.min(18, m.top); // distance of the header from the top edge
  const PAGE_NO_Y = pageH - 14; // baseline of "Page x of y"
  const footerBottom = pageH - (pageNumbers ? 26 : 18); // bottom edge of the footer
  const topMargin = headerBlock ? Math.max(m.top, HEADER_TOP + headerH + 12) : m.top;
  const bottomMargin = Math.max(m.bottom, footerBlock ? pageH - footerBottom + footerH + 10 : pageNumbers ? 34 : 0);

  // ---- the title and the table ----
  let startY = topMargin;
  // The title may be a function too (it is told the exported rows)
  const titleNode: ReactNode = evalSpec(title, { date: today, rows: exportedRows });
  if (titleNode && typeof titleNode !== "string" && typeof titleNode !== "number" && typeof titleNode !== "boolean") {
    // A React element: drawn to a picture, shrunk to fit the page width, at the left edge
    const picture = await toBlock(titleNode, contentW, maxImageHeight, libs, elementBg, elementFg);
    if (picture && picture.kind === "image") {
      doc.addImage(picture.dataUrl, "PNG", m.left, startY, picture.width, picture.height);
      startY += picture.height + 12;
    }
  } else if (titleNode) {
    doc.setFont(fontName, "bold");
    doc.setFontSize(st.titleSize ?? 14);
    doc.setTextColor(...titleColor);
    doc.text(String(titleNode), m.left, startY + (st.titleSize ?? 14));
    startY += (st.titleSize ?? 14) + 12;
  }

  const bodySpec = normalizeBody(options.body);
  if (bodySpec) {
    // ---- a custom body: one block per exported row, flowing over as many pages as needed ----
    const cols = Math.max(1, Math.floor(bodySpec.columns ?? 1));
    const gap = bodySpec.gap ?? 8;
    // `columns` x `rows` blocks go on a page (both default to 1); `rows: "auto"` means "as many as fit"; `perPage` can lower it
    const rowLimit = bodySpec.rows === "auto" ? undefined : Math.max(1, Math.floor(bodySpec.rows ?? 1));
    const gridCap = rowLimit ? cols * rowLimit : undefined;
    const pageCap = gridCap && bodySpec.perPage ? Math.min(gridCap, bodySpec.perPage) : gridCap ?? bodySpec.perPage;
    const itemW = (contentW - gap * (cols - 1)) / cols;
    const pageBottom = pageH - bottomMargin;
    const usableH = Math.max(40, pageBottom - topMargin);
    const count = table.rows.length;
    const lineH = fontSize * 1.3;
    const ink = bodyText ?? textColor;

    // The text of every column of a row, by field, for `{field}` templates
    const fill = (template: string, i: number) =>
      template.replace(/\{([^{}]+)\}/g, (whole, key: string) => {
        if (key === "index") return String(i + 1);
        const k = table.fields.indexOf(key);
        return k >= 0 ? table.rows[i]?.[k] ?? "" : whole;
      });

    type Item = { block: Block; lines?: string[]; h: number };
    const makeItem = async (i: number): Promise<Item | null> => {
      const row = exportedRows[i];
      let node: ReactNode;
      if (bodySpec.component) node = createElement(bodySpec.component, { row, index: i, count });
      else if (typeof bodySpec.render === "string") node = fill(bodySpec.render, i);
      else node = bodySpec.render ? bodySpec.render(row, i) : "";
      const block = await toBlock(node, itemW, usableH, libs, elementBg, elementFg);
      if (!block) return null;
      if (block.kind === "image") return { block, h: block.height };
      doc.setFont(fontName, "normal");
      doc.setFontSize(fontSize);
      const lines = doc.splitTextToSize(block.text, itemW) as string[];
      return { block, lines, h: lines.length * lineH };
    };

    let y = startY;
    let onPage = 0; // blocks already on this page
    let line: Item[] = [];
    const newPage = () => {
      doc.addPage();
      paintPage(typeof doc.getNumberOfPages === "function" ? doc.getNumberOfPages() : doc.internal.getNumberOfPages());
      y = topMargin;
      onPage = 0;
    };
    /** Draws the blocks collected for one line (one block, or `columns` of them side by side). */
    const flush = () => {
      if (line.length === 0) return;
      const h = Math.max(...line.map((it) => it.h));
      const tooMany = !!pageCap && onPage + line.length > pageCap;
      const tooTall = y + h > pageBottom;
      // A full page (too many blocks, or no room left) sends the line to a new page
      if ((onPage > 0 || y > topMargin + 0.5) && (tooMany || tooTall)) newPage();
      line.forEach((it, k) => {
        const x = m.left + k * (itemW + gap);
        if (it.block.kind === "image") doc.addImage(it.block.dataUrl, "PNG", x, y, it.block.width, it.block.height);
        else {
          doc.setFont(fontName, "normal");
          doc.setFontSize(fontSize);
          doc.setTextColor(...ink);
          doc.text(it.lines ?? [], x, y + fontSize);
        }
      });
      y += h + gap;
      onPage += line.length;
      line = [];
    };
    for (let i = 0; i < count; i++) {
      const item = await makeItem(i);
      if (!item) continue;
      line.push(item);
      if (line.length === cols) flush();
    }
    flush();
  } else {
    // Per column: alignment from the column, then whatever `style.columns` says for that field
    const columnStyles: Record<number, Record<string, unknown>> = {};
    table.fields.forEach((field, i) => {
      const cs = st.columns?.[field];
      const style: Record<string, unknown> = {};
      const align = cs?.align ?? table.aligns[i];
      if (align) style.halign = align;
      if (cs?.width !== undefined) style.cellWidth = cs.width;
      const color = parseColor(cs?.textColor);
      if (color) style.textColor = color;
      const fill = parseColor(cs?.backgroundColor);
      if (fill) style.fillColor = fill;
      if (cs?.fontStyle && FONT_STYLES.includes(cs.fontStyle)) style.fontStyle = cs.fontStyle;
      if (cs?.fontSize) style.fontSize = cs.fontSize;
      if (Object.keys(style).length > 0) columnStyles[i] = style;
    });

    const styles: Record<string, unknown> = {
      font: fontName,
      fontSize,
      cellPadding: sides(st.cellPadding, 4),
      overflow: "linebreak",
      valign: "middle",
    };
    if (bodyText) styles.textColor = bodyText;
    else if (pageBg) styles.textColor = contrastText(pageBg); // dark page, light text
    if (lineColor) styles.lineColor = lineColor;
    if (st.borderWidth !== undefined) styles.lineWidth = st.borderWidth;
    else if (lineColor) styles.lineWidth = 0.5; // a border colour without a width would draw nothing in "striped"
    if (st.minRowHeight) styles.minCellHeight = st.minRowHeight;

    const tableOptions: Record<string, unknown> = {
      // With groups, the head has two lines: the group names (spanning their columns), then the column names
      head: table.groupRows?.length
        ? [...table.groupRows.map((row) => row.map((g) => ({ content: g.label, colSpan: g.span, styles: { halign: "center" } }))), table.headers]
        : [table.headers],
      body: table.rows,
      startY,
      margin: { top: topMargin, right: m.right, bottom: bottomMargin, left: m.left },
      theme: tableTheme,
      showHead: "everyPage",
      styles,
      headStyles: {
        fillColor: headFill,
        textColor: headText,
        fontStyle: st.headFontStyle && FONT_STYLES.includes(st.headFontStyle) ? st.headFontStyle : "bold",
        ...(st.headFontSize ? { fontSize: st.headFontSize } : null),
      },
      columnStyles,
      // A new page starts blank: paint its background before the table draws on it
      willDrawPage: () => {
        const info = typeof doc.getCurrentPageInfo === "function" ? doc.getCurrentPageInfo() : doc.internal.getCurrentPageInfo?.();
        if (info?.pageNumber) paintPage(info.pageNumber);
      },
    };
    // Rows: with two stripe colours they alternate; with one body colour every row gets it
    if (bodyFill) tableOptions.bodyStyles = { fillColor: bodyFill };
    if (stripeA && stripeB) {
      tableOptions.bodyStyles = { fillColor: stripeA };
      tableOptions.alternateRowStyles = { fillColor: stripeB };
    } else if (stripeA || bodyFill) {
      // One colour only: no alternate shading
      tableOptions.alternateRowStyles = { fillColor: bodyFill };
    }

    // Colours chosen from the data: the row's look first, then the cell's own look on top
    if (rowStyle || cellStyle) {
      const apply = (cell: any, s: PdfRowStyle | null | undefined | void) => {
        if (!s) return;
        const fill = parseColor(s.backgroundColor);
        const color = parseColor(s.textColor);
        if (fill) cell.styles.fillColor = fill;
        if (color) cell.styles.textColor = color;
        if (s.fontStyle && FONT_STYLES.includes(s.fontStyle)) cell.styles.fontStyle = s.fontStyle;
        if (s.fontSize) cell.styles.fontSize = s.fontSize;
      };
      const userHook = autoTableOptions?.didParseCell as ((data: any) => void) | undefined;
      tableOptions.didParseCell = (data: any) => {
        if (data.section === "body") {
          const r: number = data.row.index;
          const k: number = data.column.index;
          const source = table.sources?.[r];
          if (rowStyle) apply(data.cell, typeof rowStyle === "function" ? rowStyle(source, r) : rowStyle);
          if (cellStyle) apply(data.cell, typeof cellStyle === "function" ? cellStyle({ row: source, value: table.raw?.[r]?.[k], field: table.fields[k], rowIndex: r }) : cellStyle);
        }
        userHook?.(data); // your own autoTableOptions.didParseCell still runs, after ours
      };
    }

    // Anything in `autoTableOptions` has the last word (its own nested styles replace ours key by key)
    const merged: Record<string, unknown> = { ...tableOptions, ...autoTableOptions };
    if (tableOptions.didParseCell) merged.didParseCell = tableOptions.didParseCell; // ours already calls yours
    for (const key of ["styles", "headStyles", "bodyStyles", "alternateRowStyles", "margin"]) {
      const mine = tableOptions[key];
      const theirs = autoTableOptions?.[key];
      if (mine && theirs && typeof theirs === "object") merged[key] = { ...(mine as object), ...theirs };
    }
    autoTable(doc, merged);
  }

  // ---- draw header, footer and page numbers on every page (now that the page count is known) ----
  const pages: number = typeof doc.getNumberOfPages === "function" ? doc.getNumberOfPages() : doc.internal.getNumberOfPages();
  const xFor = (align: "left" | "center" | "right", width: number) =>
    align === "center" ? (pageW - width) / 2 : align === "right" ? pageW - m.right - width : m.left;

  const drawBlock = (b: Block | null, top: number, align: "left" | "center" | "right", page: number) => {
    if (!b) return;
    if (b.kind === "image") {
      doc.addImage(b.dataUrl, "PNG", xFor(align, b.width), top, b.width, b.height);
      return;
    }
    doc.setFont(fontName, "normal");
    doc.setFontSize(TEXT_SIZE);
    doc.setTextColor(...textColor);
    const lines = doc.splitTextToSize(fillTokens(b.text, page, pages), contentW) as string[];
    const x = align === "center" ? pageW / 2 : align === "right" ? pageW - m.right : m.left;
    // The first baseline sits one font size below the top of the block
    doc.text(lines, x, top + TEXT_SIZE, { align });
  };

  /** A header / footer that is a function is called for this page; a picture is shrunk to the space measured for it. */
  const blockFor = async (spec: unknown, fixed: Block | null, page: number, maxH: number): Promise<Block | null> => {
    if (!isDynamicSpec(spec)) return fixed;
    const b = await toBlock(resolveFor(spec, page, pages), contentW, maxImageHeight, libs, elementBg, elementFg);
    if (b && b.kind === "image" && maxH > 0 && b.height > maxH) {
      const k = maxH / b.height;
      return { ...b, width: b.width * k, height: maxH };
    }
    return b;
  };

  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    drawBlock(await blockFor(header, headerBlock, page, headerH), HEADER_TOP, headerAlign, page);
    drawBlock(await blockFor(footer, footerBlock, page, footerH), footerBottom - footerH, footerAlign, page);
    if (pageNumbers) {
      doc.setFont(fontName, "normal");
      doc.setFontSize(8);
      doc.setTextColor(...textColor);
      doc.text(`Page ${page} of ${pages}`, pageW - m.right, PAGE_NO_Y, { align: "right" });
    }
  }

  return doc.output("blob") as Blob;
}

/**
 * A one-page PDF for a chart: the chart picture with the same `title`, `header`, `footer`, `headerAlign`, `footerAlign`,
 * `margin` and `style` options as the table PDF (a string, a React element or a function of the page, as there). Only jsPDF
 * is needed; html2canvas is needed only when the title, header or footer is a React element.
 * @param image the chart as a PNG data URL, with its size in CSS pixels
 * @param chartTitle the chart's own title (given to a function title / header / footer as `chartTitle`)
 */
export async function buildChartPdf(image: { dataUrl: string; width: number; height: number }, options: PdfExportOptions = {}, chartTitle = ""): Promise<Blob> {
  let libs: PdfLibraries | undefined;
  try {
    libs = typeof options.libraries === "function" ? await options.libraries() : options.libraries;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`The PDF library could not be loaded (${reason}). Install it with: npm install jspdf`);
  }
  const JsPDF: any = libs?.jsPDF;
  if (typeof JsPDF !== "function") {
    throw new Error("A chart PDF needs jsPDF. Install it with: npm install jspdf, then pass it in exportable.pdf.libraries (or chart.pdf.libraries).");
  }
  const { title, header, footer, headerAlign = "left", footerAlign = "center", orientation = "auto", pageSize = "a4", maxImageHeight = 90, beforeRender } = options;
  // A one-page chart does not need "Page 1 of 1" unless it is asked for
  const pageNumbers = options.pageNumbers === true;

  // The look: the flat options, then `style` on top (the same order as the table PDF)
  const st: PdfStyle = { ...defined({ fontName: options.fontName, margin: options.margin, fontSize: options.fontSize }), ...defined(options.style ?? {}) };
  const m = sides(st.margin, 36);
  const fontName = st.fontName ?? "helvetica";
  const pageBg = parseColor(st.pageBackground);
  const textColor = parseColor(st.textColor) ?? (pageBg ? contrastText(pageBg) : [75, 85, 99]);
  const titleColor = parseColor(st.titleColor) ?? (pageBg ? contrastText(pageBg) : [17, 24, 39]);

  const aspectLandscape = image.width >= image.height;
  const doc = new JsPDF({ orientation: orientation === "auto" ? (aspectLandscape ? "landscape" : "portrait") : orientation, unit: "pt", format: pageSize });
  if (beforeRender) await beforeRender(doc);
  const pageW: number = doc.internal.pageSize.getWidth();
  const pageH: number = doc.internal.pageSize.getHeight();
  const contentW = pageW - m.left - m.right;
  if (pageBg) {
    doc.setFillColor(...pageBg);
    doc.rect(0, 0, pageW, pageH, "F");
  }

  const TEXT_SIZE = 10;
  const LINE = 12;
  const elementBg = pageBg ? rgbCss(pageBg) : "#ffffff";
  const elementFg = rgbCss(textColor);
  const today = new Date().toLocaleDateString();
  // Functions get the page, the page count, the date and the chart's title (`rows` is empty: a chart is not a table)
  const resolveFor = (spec: unknown): ReactNode => evalSpec(spec, { page: 1, pages: 1, date: today, rows: [], chartTitle });

  const headerBlock = await toBlock(resolveFor(header), contentW, maxImageHeight, libs as PdfLibraries, elementBg, elementFg);
  const footerBlock = await toBlock(resolveFor(footer), contentW, maxImageHeight, libs as PdfLibraries, elementBg, elementFg);
  doc.setFont(fontName, "normal");
  doc.setFontSize(TEXT_SIZE);
  const heightOf = (b: Block | null): number => (!b ? 0 : b.kind === "image" ? b.height : (doc.splitTextToSize(fillTokens(b.text, 1, 1), contentW) as string[]).length * LINE);
  const headerH = heightOf(headerBlock);
  const footerH = heightOf(footerBlock);

  const HEADER_TOP = Math.min(18, m.top);
  const footerBottom = pageH - (pageNumbers ? 26 : 18);
  const topMargin = headerBlock ? Math.max(m.top, HEADER_TOP + headerH + 12) : m.top;
  const bottomMargin = Math.max(m.bottom, footerBlock ? pageH - footerBottom + footerH + 10 : pageNumbers ? 34 : 0);

  // The document title above the chart (the chart has its own title inside the picture)
  let y = topMargin;
  const titleNode: ReactNode = evalSpec(title, { date: today, rows: [], chartTitle });
  if (titleNode && typeof titleNode !== "string" && typeof titleNode !== "number" && typeof titleNode !== "boolean") {
    const picture = await toBlock(titleNode, contentW, maxImageHeight, libs as PdfLibraries, elementBg, elementFg);
    if (picture && picture.kind === "image") {
      doc.addImage(picture.dataUrl, "PNG", m.left, y, picture.width, picture.height);
      y += picture.height + 12;
    }
  } else if (titleNode) {
    const size = st.titleSize ?? 14;
    doc.setFont(fontName, "bold");
    doc.setFontSize(size);
    doc.setTextColor(...titleColor);
    doc.text(String(titleNode), m.left, y + size);
    y += size + 12;
  }

  // The chart: as large as the space left allows, centred, never enlarged beyond twice its size on screen
  const availH = Math.max(40, pageH - bottomMargin - y);
  const k = Math.min(contentW / image.width, availH / image.height, 2);
  const dw = image.width * k;
  const dh = image.height * k;
  doc.addImage(image.dataUrl, "PNG", m.left + (contentW - dw) / 2, y, dw, dh);

  const xFor = (align: "left" | "center" | "right", width: number) => (align === "center" ? (pageW - width) / 2 : align === "right" ? pageW - m.right - width : m.left);
  const drawBlock = (b: Block | null, top: number, align: "left" | "center" | "right") => {
    if (!b) return;
    if (b.kind === "image") return void doc.addImage(b.dataUrl, "PNG", xFor(align, b.width), top, b.width, b.height);
    doc.setFont(fontName, "normal");
    doc.setFontSize(TEXT_SIZE);
    doc.setTextColor(...textColor);
    const lines = doc.splitTextToSize(fillTokens(b.text, 1, 1), contentW) as string[];
    doc.text(lines, align === "center" ? pageW / 2 : align === "right" ? pageW - m.right : m.left, top + TEXT_SIZE, { align });
  };
  drawBlock(headerBlock, HEADER_TOP, headerAlign);
  drawBlock(footerBlock, footerBottom - footerH, footerAlign);
  if (pageNumbers) {
    doc.setFont(fontName, "normal");
    doc.setFontSize(8);
    doc.setTextColor(...textColor);
    doc.text("Page 1 of 1", pageW - m.right, pageH - 14, { align: "right" });
  }
  return doc.output("blob") as Blob;
}
