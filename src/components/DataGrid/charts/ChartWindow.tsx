import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChartView, type ChartSelection, type ChartTheme, type EditKind } from "./ChartView";
import type { PdfExportOptions } from "../types";
import { copyPng, printSvg, saveBlob, svgToPdf, svgToPng, svgToString } from "./exportImage";
import { ALL_CHART_TYPES, CHART_TYPE_LABEL, PALETTES, type ChartData, type ChartSpec, type ChartType, type LegendPosition } from "./model";
import "./charts.css";

/** A grid column as the chart window needs it (to fill the "add a series" and "labels" lists). */
export interface ChartColumnInfo {
  field: string;
  label: string;
  numeric: boolean;
}

export type ChartDownload = "png" | "svg" | "copy" | "print" | "pdf";

export interface ChartWindowProps {
  spec: ChartSpec;
  data: ChartData;
  /** The chart types offered as buttons. */
  types: ChartType[];
  /** Which image actions are offered. */
  download: ChartDownload[];
  /** The PDF layout used by the PDF button (supplies jsPDF in `libraries`, and optionally `pageSize` and `orientation`). */
  pdf?: PdfExportOptions;
  columns: ChartColumnInfo[];
  /** The grid's theme name, copied onto the window so theme variables apply outside the grid. */
  theme?: string;
  /** File name (without extension) for downloads. */
  filename: string;
  zIndex: number;
  /** A column is being dragged from the grid: show where it can be dropped. */
  dropActive: boolean;
  /** Which drop zone the pointer is over now. */
  dropHint: "series" | "labels" | null;
  update: (patch: Partial<ChartSpec> | ((c: ChartSpec) => Partial<ChartSpec>), undoable?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onClose: () => void;
  onRaise: () => void;
  /** Reports a message (copy failed...) */
  onMessage?: (text: string) => void;
}

const MIN_W = 320;
const MIN_H = 260;

/**
 * The popup that shows one chart. Floating (drag its title bar, resize from any edge or corner, maximise) or docked.
 * Everything on the chart can be edited: click the title or an axis title and type, double-click a legend entry or a
 * category label to rename it, click a bar or a legend entry to select it and press Delete to remove it from the chart.
 */
export function ChartWindow(props: ChartWindowProps) {
  const { spec, data, types, download, pdf, columns, theme, filename, zIndex, dropActive, dropHint, update, undo, redo, canUndo, canRedo, onClose, onRaise, onMessage } = props;
  const frameRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selected, setSelected] = useState<ChartSelection | null>(null);
  // Maximised is part of the chart's spec (not local state), so docking and floating, which move the window to another place
  // in the page, keep it. It is not an undo step.
  const maximised = !!spec.maximised;
  const setMaximised = (fn: boolean | ((m: boolean) => boolean)) => update({ maximised: typeof fn === "function" ? fn(maximised) : fn }, false);
  const [options, setOptions] = useState(false);
  const [edit, setEdit] = useState<{ kind: EditKind; key: string; value: string; rect: { left: number; top: number; width: number; height: number } } | null>(null);
  const [size, setSize] = useState({ w: spec.w, h: spec.h - 40 });
  const [busy, setBusy] = useState<string | null>(null);
  const [theme2, setTheme2] = useState<ChartTheme>({ text: "#0f172a", muted: "#64748b", grid: "#e5e7eb", bg: "#ffffff", font: "system-ui, sans-serif" });
  const legendDrag = useRef(false);

  // Real colours from the theme (an SVG saved or copied cannot use CSS variables)
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    const next: ChartTheme = {
      text: v("--rg-text", "#0f172a"),
      muted: v("--rg-muted", "#64748b"),
      grid: v("--rg-border", "#e5e7eb"),
      bg: v("--rg-popup-bg", v("--rg-surface", "#ffffff")),
      font: v("--rg-font", "system-ui, sans-serif"),
    };
    setTheme2((t) => (JSON.stringify(t) === JSON.stringify(next) ? t : next));
  }, [theme]);

  // The chart fills the body: follow its size
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const measure = () => setSize({ w: Math.max(100, Math.floor(el.clientWidth)), h: Math.max(100, Math.floor(el.clientHeight)) });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maximised, options, spec.docked]);

  // A selected thing that no longer exists is forgotten
  useEffect(() => {
    if (!selected) return;
    if (selected.kind === "series" && !spec.fields.includes(selected.field)) setSelected(null);
    if (selected.kind === "cat" && !data.ids.includes(selected.id)) setSelected(null);
  }, [spec.fields, data.ids, selected]);

  const message = (t: string) => onMessage?.(t);

  /* ----------------------- window: move and resize ----------------------- */
  const startMove = (e: ReactPointerEvent) => {
    if (maximised || spec.docked || e.button !== 0 || (e.target as HTMLElement).closest("button, select, input")) return;
    e.preventDefault();
    onRaise();
    const sx = e.clientX;
    const sy = e.clientY;
    const x0 = spec.x;
    const y0 = spec.y;
    const move = (ev: PointerEvent) => {
      // Stay inside the window of the browser (the title bar always remains reachable)
      const x = Math.max(-spec.w + 80, Math.min(window.innerWidth - 80, x0 + ev.clientX - sx));
      const y = Math.max(0, Math.min(window.innerHeight - 40, y0 + ev.clientY - sy));
      update({ x, y }, false);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const startResize = (dir: string) => (e: ReactPointerEvent) => {
    if (maximised || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onRaise();
    const sx = e.clientX;
    const sy = e.clientY;
    const r0 = { x: spec.x, y: spec.y, w: spec.w, h: spec.h };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      let { x, y, w, h } = r0;
      if (dir.includes("e")) w = Math.max(MIN_W, r0.w + dx);
      if (dir.includes("s")) h = Math.max(MIN_H, r0.h + dy);
      if (dir.includes("w")) { w = Math.max(MIN_W, r0.w - dx); x = r0.x + (r0.w - w); }
      if (dir.includes("n")) { h = Math.max(MIN_H, r0.h - dy); y = r0.y + (r0.h - h); }
      update({ x, y, w, h }, false);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /* ----------------------- editing on the chart ----------------------- */
  const beginEdit = (kind: EditKind, key: string, rect: DOMRect, current: string) => {
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.max(120, rect.width + 24);
    setEdit({
      kind, key, value: current,
      rect: { left: Math.max(2, Math.min(box.width - width - 2, rect.left - box.left - 12)), top: rect.top - box.top - 3, width, height: Math.max(24, rect.height + 6) },
    });
  };
  const commitEdit = () => {
    if (!edit) return;
    const v = edit.value;
    const { kind, key } = edit;
    setEdit(null);
    if (kind === "title" || kind === "xTitle" || kind === "yTitle") update({ [kind]: v } as Partial<ChartSpec>);
    else if (kind === "series") update((c) => ({ names: v.trim() ? { ...c.names, [key]: v } : Object.fromEntries(Object.entries(c.names).filter(([k]) => k !== key)) }));
    else update((c) => ({ labels: v.trim() ? { ...c.labels, [key]: v } : Object.fromEntries(Object.entries(c.labels).filter(([k]) => k !== key)) }));
  };

  /* -------------------------- removing things -------------------------- */
  const removeSeries = (field: string) => update((c) => ({ fields: c.fields.filter((f) => f !== field), hidden: c.hidden.filter((h) => h !== field) }));
  const removeCategory = (id: string | number) => update((c) => ({ removedRows: [...c.removedRows, id] }));
  const removeSelected = () => {
    if (!selected) return;
    if (selected.kind === "series") removeSeries(selected.field);
    else removeCategory(selected.id);
    setSelected(null);
  };
  const restore = () => update({ removedRows: [], hidden: [] });

  const toggleLegend = (key: string) => {
    if (legendDrag.current) return; // that was a drag of the legend, not a click
    update((c) => ({ hidden: c.hidden.includes(key) ? c.hidden.filter((h) => h !== key) : [...c.hidden, key] }));
  };

  // Dragging the legend to another side of the chart
  const legendPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    legendDrag.current = false;
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointerup", up);
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (Math.hypot(dx, dy) < 8) return;
      legendDrag.current = true;
      setTimeout(() => (legendDrag.current = false), 0);
      const box = bodyRef.current?.getBoundingClientRect();
      if (!box) return;
      // The side the pointer ended nearest to
      const nx = (ev.clientX - box.left) / box.width - 0.5;
      const ny = (ev.clientY - box.top) / box.height - 0.5;
      const pos: LegendPosition = Math.abs(nx) > Math.abs(ny) * (box.height / box.width) ? (nx < 0 ? "left" : "right") : ny < 0 ? "top" : "bottom";
      update({ legend: pos });
    };
    window.addEventListener("pointerup", up);
  };

  /* ------------------------------ image ------------------------------ */
  const act = async (name: string, fn: () => Promise<void> | void) => {
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      message(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  const doPng = () => act("png", async () => { if (svgRef.current) saveBlob(await svgToPng(svgRef.current), `${filename}.png`); });
  const doSvg = () => act("svg", () => { if (svgRef.current) saveBlob(new Blob([svgToString(svgRef.current)], { type: "image/svg+xml" }), `${filename}.svg`); });
  // Print opens the browser's print dialog with the chart alone on the page; PDF downloads the chart as a one-page PDF
  const doPrint = () => act("print", async () => { if (svgRef.current) await printSvg(svgRef.current, spec.title || "Chart"); });
  const doPdf = () => act("pdf", async () => { if (svgRef.current) saveBlob(await svgToPdf(svgRef.current, pdf, spec.title), `${pdf?.filename ?? filename}.pdf`); });
  const doCopy = () => act("copy", async () => { if (svgRef.current) { await copyPng(svgRef.current); message("Chart copied. Paste it into your document."); } });

  /* ---------------------------- keyboard ---------------------------- */
  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation(); // the grid must not see these keys (it is this window's React parent)
    if (edit) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
    else if ((e.key === "Delete" || e.key === "Backspace") && selected && !(e.target as HTMLElement).closest("input, select")) { e.preventDefault(); removeSelected(); }
    else if (e.key === "Escape") { if (selected) setSelected(null); else if (maximised) setMaximised(false); else if (!spec.docked) onClose(); }
  };

  /* ------------------------------ render ------------------------------ */
  const numericCols = columns.filter((c) => c.numeric);
  const addable = numericCols.filter((c) => !spec.fields.includes(c.field));
  const typeOk = (t: ChartType) => (t === "scatter" ? spec.fields.length >= 2 : t === "radar" ? data.ids.length >= 3 : true);
  const hasRemoved = spec.removedRows.length > 0 || spec.hidden.length > 0;
  const selName = selected?.kind === "series" ? data.series.find((s) => s.field === selected.field)?.name ?? selected.field : selected?.kind === "cat" ? data.labels[data.ids.indexOf(selected.id)] ?? "" : "";
  const selSeries = selected?.kind === "series" ? data.series.find((s) => s.field === selected.field) : undefined;
  const pointLabel = selected?.kind === "series" && selected.id !== undefined ? data.labels[data.ids.indexOf(selected.id)] : undefined;

  const frameStyle: CSSProperties = maximised
    ? { position: "fixed", inset: 16, zIndex }
    : spec.docked
      ? { height: spec.h }
      : { position: "fixed", left: spec.x, top: spec.y, width: spec.w, height: spec.h, zIndex };

  const frame = (
    <div
      ref={frameRef}
      className={`rg-chartwin${spec.docked && !maximised ? " rg-chartwin--docked" : ""}${maximised ? " rg-chartwin--max" : ""}`}
      style={frameStyle}
      data-rg-theme={theme || undefined}
      data-rg-chart-id={spec.id}
      role="dialog"
      aria-label={spec.title || "Chart"}
      tabIndex={-1}
      onPointerDown={onRaise}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Title bar: drag here */}
      <div className="rg-chartwin__bar" onPointerDown={startMove} onDoubleClick={(e) => !(e.target as HTMLElement).closest("button") && setMaximised((m) => !m)}>
        <span className="rg-chartwin__name">{spec.title || "Chart"}</span>
        <div className="rg-chartwin__actions">
          <button type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}>↶</button>
          <button type="button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={redo}>↷</button>
          {download.includes("copy") && <button type="button" title="Copy the chart as a picture" disabled={busy !== null} onClick={doCopy}>{busy === "copy" ? "…" : "Copy"}</button>}
          {download.includes("png") && <button type="button" title="Download PNG" disabled={busy !== null} onClick={doPng}>PNG</button>}
          {download.includes("svg") && <button type="button" title="Download SVG" disabled={busy !== null} onClick={doSvg}>SVG</button>}
          {download.includes("pdf") && <button type="button" title="Download PDF" disabled={busy !== null} onClick={doPdf}>{busy === "pdf" ? "…" : "PDF"}</button>}
          {download.includes("print") && <button type="button" title="Print the chart" disabled={busy !== null} onClick={doPrint}>{busy === "print" ? "…" : "Print"}</button>}
          <button type="button" title={spec.docked ? "Float" : "Dock under the grid"} aria-label={spec.docked ? "Float" : "Dock"} onClick={() => update({ docked: !spec.docked }, false)}>{spec.docked ? "⧉" : "⬓"}</button>
          <button type="button" title={maximised ? "Restore size (Esc)" : "Maximise (double-click the title bar)"} aria-label={maximised ? "Restore size" : "Maximise"} onClick={() => setMaximised((m) => !m)}>{maximised ? "❐" : "▢"}</button>
          <button type="button" title="Close" aria-label="Close chart" onClick={onClose}>✕</button>
        </div>
      </div>

      {/* Type buttons and the data: which column names the categories, which are the series */}
      <div className="rg-chartwin__tools">
        <div className="rg-chartwin__types" role="radiogroup" aria-label="Chart type">
          {types.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={spec.type === t} data-type={t} disabled={!typeOk(t)} className={spec.type === t ? "is-on" : ""} title={typeOk(t) ? CHART_TYPE_LABEL[t] : t === "scatter" ? "Needs two number columns" : "Needs at least 3 rows"} onClick={() => update({ type: t })}>
              {CHART_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <button type="button" className={`rg-chartwin__opt${options ? " is-on" : ""}`} aria-expanded={options} onClick={() => setOptions((o) => !o)}>Options</button>
      </div>

      <div className="rg-chartwin__chips">
        <label className="rg-chartwin__field">
          <span>Labels</span>
          <select value={spec.labelField ?? ""} onChange={(e) => update({ labelField: e.target.value || undefined })} aria-label="Column used for the labels">
            <option value="">1, 2, 3…</option>
            {columns.filter((c) => !spec.fields.includes(c.field) || c.field === spec.labelField).map((c) => <option key={c.field} value={c.field}>{c.label}</option>)}
          </select>
        </label>
        <span className="rg-chartwin__sep" aria-hidden="true" />
        {data.series.map((s) => (
          <span key={s.field} className={`rg-chartwin__chip${selected?.kind === "series" && selected.field === s.field ? " is-sel" : ""}`} data-field={s.field} onClick={() => setSelected({ kind: "series", field: s.field })}>
            <i style={{ background: s.color }} />
            {s.name}
            <button type="button" aria-label={`Remove ${s.name} from the chart`} title="Remove from the chart" onClick={(e) => { e.stopPropagation(); removeSeries(s.field); }}>×</button>
          </span>
        ))}
        {addable.length > 0 && (
          <select className="rg-chartwin__add" value="" aria-label="Add a column to the chart" onChange={(e) => e.target.value && update((c) => ({ fields: [...c.fields, e.target.value] }))}>
            <option value="">+ Add column</option>
            {addable.map((c) => <option key={c.field} value={c.field}>{c.label}</option>)}
          </select>
        )}
        {hasRemoved && <button type="button" className="rg-chartwin__restore" onClick={restore}>Restore removed</button>}
      </div>

      {/* What is selected */}
      {/* Always present (a fixed height), so selecting something never moves the chart under the pointer */}
      {!selected && (
        <div className="rg-chartwin__sel rg-chartwin__sel--idle"><span className="rg-chartwin__hint" style={{ marginLeft: 0 }}>Click a bar, a legend entry or a label to select it. Double-click text to rename it.</span></div>
      )}
      {selected && (
        <div className="rg-chartwin__sel" role="toolbar" aria-label="Selected on the chart">
          <strong>{selected.kind === "series" ? "Series" : "Category"}: {selName}{pointLabel ? ` · ${pointLabel}` : ""}</strong>
          {selSeries && (
            <label title="Colour">
              Colour <input type="color" value={/^#[0-9a-f]{6}$/i.test(selSeries.color) ? selSeries.color : "#4f46e5"} onChange={(e) => update((c) => ({ colors: { ...c.colors, [selSeries.field]: e.target.value } }))} />
            </label>
          )}
          {selSeries && <button type="button" onClick={() => toggleLegend(selSeries.field)}>{selSeries.hidden ? "Show" : "Hide"}</button>}
          <button type="button" onClick={removeSelected}>{selected.kind === "series" ? "Remove series" : "Remove category"}</button>
          {selected.kind === "series" && selected.id !== undefined && <button type="button" onClick={() => { removeCategory(selected.id as string | number); setSelected(null); }}>Remove “{pointLabel}”</button>}
          <span className="rg-chartwin__hint">Delete key also removes. Your data is not changed.</span>
        </div>
      )}

      {options && (
        <div className="rg-chartwin__options">
          <label><input type="checkbox" checked={spec.gridLines} onChange={(e) => update({ gridLines: e.target.checked })} /> Grid lines</label>
          <label><input type="checkbox" checked={spec.dataLabels} onChange={(e) => update({ dataLabels: e.target.checked })} /> Values on chart</label>
          <label>Legend
            <select value={spec.legend} onChange={(e) => update({ legend: e.target.value as LegendPosition })}>
              {(["top", "bottom", "left", "right", "none"] as const).map((p) => <option key={p} value={p}>{p === "none" ? "Hidden" : p[0].toUpperCase() + p.slice(1)}</option>)}
            </select>
          </label>
          <label>Colours
            <select value={spec.palette} onChange={(e) => update({ palette: e.target.value, colors: {} })}>
              {Object.keys(PALETTES).map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
            </select>
          </label>
          <label>Min <input type="number" value={spec.min ?? ""} placeholder="auto" onChange={(e) => update({ min: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
          <label>Max <input type="number" value={spec.max ?? ""} placeholder="auto" onChange={(e) => update({ max: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
          <label>Decimals <input type="number" min={0} max={6} value={spec.decimals ?? ""} placeholder="auto" onChange={(e) => update({ decimals: e.target.value === "" ? undefined : Math.max(0, Math.min(6, Number(e.target.value))) })} /></label>
        </div>
      )}

      {/* The chart itself */}
      <div className="rg-chartwin__body" ref={bodyRef}>
        <ChartView
          spec={spec}
          data={data}
          width={size.w}
          height={size.h}
          theme={theme2}
          svgRef={svgRef}
          selected={selected}
          onSelect={setSelected}
          onEdit={beginEdit}
          onLegendToggle={toggleLegend}
          onLegendPointerDown={legendPointerDown}
        />
        {edit && (
          <input
            className="rg-chartwin__edit"
            autoFocus
            value={edit.value}
            style={{ left: edit.rect.left, top: edit.rect.top, width: edit.rect.width, height: edit.rect.height }}
            aria-label="Edit text"
            onChange={(e) => setEdit({ ...edit, value: e.target.value })}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commitEdit();
              else if (e.key === "Escape") setEdit(null);
            }}
          />
        )}
        {/* While a column is dragged from the grid: the two places to drop it */}
        {dropActive && (
          <div className="rg-chartwin__drop" aria-hidden="true">
            <div className={`rg-chartwin__zone${dropHint === "labels" ? " is-hot" : ""}`}>Drop here to use as labels</div>
            <div className={`rg-chartwin__zone${dropHint === "series" ? " is-hot" : ""}`}>Drop here to add to the chart</div>
          </div>
        )}
      </div>

      {/* Resize from every edge and corner (a docked chart only from its bottom edge) */}
      {!maximised && (spec.docked && !maximised ? ["s"] : ["n", "s", "e", "w", "ne", "nw", "se", "sw"]).map((d) => (
        <div key={d} className={`rg-chartwin__grip rg-chartwin__grip--${d}`} onPointerDown={startResize(d)} aria-hidden="true" />
      ))}
    </div>
  );

  // A docked chart sits in the grid; a floating one is drawn in the page body so nothing can clip it
  return spec.docked && !maximised ? frame : createPortal(frame, document.body);
}

export { ALL_CHART_TYPES };
