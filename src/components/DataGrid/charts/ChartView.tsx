import { useMemo, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { categoryColor, formatNumber, niceScale, valueRange, type ChartData, type ChartSpec } from "./model";

/** Colours the renderer needs as real values (not CSS variables), so a copy or a PNG of the chart looks the same as on screen. */
export interface ChartTheme {
  text: string;
  muted: string;
  grid: string;
  bg: string;
  font: string;
}

/** What is selected on the chart: a series (optionally with one of its points), or a category. */
export type ChartSelection = { kind: "series"; field: string; id?: string | number } | { kind: "cat"; id: string | number };

/** What can be typed on the chart. */
export type EditKind = "title" | "xTitle" | "yTitle" | "series" | "cat";

export interface ChartViewProps {
  spec: ChartSpec;
  data: ChartData;
  width: number;
  height: number;
  theme: ChartTheme;
  /** Where the chart's <svg> element is kept (for PNG / SVG export and copy). Any `useRef<SVGSVGElement | null>(null)` fits. */
  svgRef: { current: SVGSVGElement | null };
  selected: ChartSelection | null;
  onSelect: (s: ChartSelection | null) => void;
  /** Ask the window to open an input over `rect` for typing a new text. */
  onEdit: (kind: EditKind, key: string, rect: DOMRect, current: string) => void;
  /** A legend entry was clicked: hide or show it. */
  onLegendToggle: (key: string) => void;
  /** The legend was dragged: where did it land? */
  onLegendPointerDown?: (e: ReactPointerEvent) => void;
  onContext?: (e: ReactMouseEvent, sel: ChartSelection | null) => void;
  /** False while a PNG is being made: the "click to add a title" hints are left out. */
  hints?: boolean;
}

const FONT = 12;
const charW = (s: string, size = FONT) => s.length * size * 0.56;
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, Math.max(1, max - 1)) + "…" : s);

/** An arc (pie slice) as an SVG path. Angles in radians, 0 at the top, clockwise. */
function arcPath(cx: number, cy: number, r: number, r0: number, a0: number, a1: number): string {
  const full = a1 - a0 >= Math.PI * 2 - 1e-6;
  if (full) a1 = a0 + Math.PI * 2 - 1e-4;
  const p = (rad: number, a: number) => [cx + rad * Math.sin(a), cy - rad * Math.cos(a)];
  const [x0, y0] = p(r, a0);
  const [x1, y1] = p(r, a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  if (r0 <= 0) return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} Z`;
  const [x2, y2] = p(r0, a1);
  const [x3, y3] = p(r0, a0);
  return `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
}

interface Tip {
  x: number;
  y: number;
  lines: string[];
}

/**
 * Draws one chart as an SVG. The nine types share the title, the legend and the selection; the axes are
 * specific to the type. Every colour is passed as a value, so the SVG can be saved or copied as it is.
 */
export function ChartView({ spec, data, width, height, theme, svgRef, selected, onSelect, onEdit, onLegendToggle, onLegendPointerDown, onContext, hints = true }: ChartViewProps) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const type = spec.type;
  const radial = type === "pie" || type === "donut" || type === "radar";
  const stacked = type === "stacked";
  const horizontal = type === "bar";
  const fmt = (n: number) => formatNumber(n, spec.decimals);
  const vis = data.series.filter((s) => !s.hidden);

  // Pie: the first visible series; its categories are what the legend lists
  const pieSeries = vis[0];
  const catHidden = (id: string | number) => spec.hidden.includes(`c:${id}`);
  const legendItems: { key: string; label: string; color: string; hidden: boolean; edit?: { kind: EditKind; key: string } }[] =
    type === "pie" || type === "donut"
      ? data.ids.map((id, i) => ({ key: `c:${id}`, label: data.labels[i], color: categoryColor(spec, i), hidden: catHidden(id), edit: { kind: "cat" as const, key: String(id) } }))
      : data.series.map((s, i) => ({ key: s.field, label: s.name, color: s.color, hidden: s.hidden, edit: { kind: "series" as const, key: s.field } }));

  /* ---------------------------- layout ---------------------------- */
  const layout = useMemo(() => {
    const titleH = spec.title || hints ? 30 : 8;
    let top = titleH;
    let bottom = 8;
    let left = 8;
    let right = 12;
    const legendW = legendItems.length ? Math.min(180, Math.max(...legendItems.map((l) => charW(l.label))) + 34) : 0;
    if (spec.legend === "top") top += 26;
    if (spec.legend === "bottom") bottom += 26;
    if (spec.legend === "left") left += legendW;
    if (spec.legend === "right") right += legendW;
    const cartesian = !radial;
    let valueTicks: number[] = [];
    let scale = { min: 0, max: 1 };
    let rotate = false;
    if (cartesian) {
      if (type === "scatter") {
        const xs = (data.series[0]?.values ?? []).filter((v): v is number => v !== null);
        const ys = data.series.slice(1).filter((s) => !s.hidden).flatMap((s) => s.values).filter((v): v is number => v !== null);
        const sx = niceScale(Math.min(...xs, Infinity) === Infinity ? 0 : Math.min(...xs), Math.max(...xs, -Infinity) === -Infinity ? 1 : Math.max(...xs));
        const sy = niceScale(ys.length ? Math.min(...ys) : 0, ys.length ? Math.max(...ys) : 1);
        scale = { min: sy.min, max: sy.max };
        valueTicks = sy.ticks;
        return { top, bottom, left, right, legendW, valueTicks, scale, rotate, sx };
      }
      const r = valueRange(data, stacked);
      let lo = type === "line" ? r.min : Math.min(0, r.min);
      let hi = Math.max(0, r.max);
      if (type === "line" && r.min > 0) lo = r.min - (r.max - r.min) * 0.1 > 0 ? r.min - (r.max - r.min) * 0.1 : 0;
      if (spec.min !== undefined) lo = spec.min;
      if (spec.max !== undefined) hi = spec.max;
      const s = niceScale(lo, hi);
      scale = spec.min !== undefined || spec.max !== undefined ? { min: spec.min ?? s.min, max: spec.max ?? s.max } : { min: s.min, max: s.max };
      valueTicks = s.ticks.filter((t) => t >= scale.min - 1e-9 && t <= scale.max + 1e-9);
    }
    return { top, bottom, left, right, legendW, valueTicks, scale, rotate, sx: undefined as ReturnType<typeof niceScale> | undefined };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, data, width, height, hints]);

  /* ------------------------- shared pieces ------------------------- */
  const edit = (kind: EditKind, key: string, current: string) => (e: ReactMouseEvent) => {
    e.stopPropagation();
    onEdit(kind, key, (e.currentTarget as SVGGraphicsElement).getBoundingClientRect(), current);
  };

  const titleEl = (
    <g>
      {(spec.title || hints) && (
        <text
          x={width / 2}
          y={20}
          textAnchor="middle"
          fontSize={15}
          fontWeight={600}
          fill={spec.title ? theme.text : theme.muted}
          opacity={spec.title ? 1 : 0.6}
          className="rg-chart__editable"
          data-export={spec.title ? undefined : "skip"}
          onClick={edit("title", "title", spec.title)}
        >
          {spec.title || "Click to add a title"}
        </text>
      )}
    </g>
  );

  // Legend: one row at the top or bottom, one column at the left or right
  const legendEl = (() => {
    if (spec.legend === "none" || legendItems.length === 0) return null;
    const horiz = spec.legend === "top" || spec.legend === "bottom";
    let x = 0;
    let y = 0;
    const items: ReactNode[] = [];
    const maxRowW = width - 24;
    let rowX = 0;
    const entries = legendItems.map((l) => {
      const label = clip(l.label, horiz ? 22 : 24);
      const w = charW(label) + 30;
      let px: number, py: number;
      if (horiz) {
        if (rowX + w > maxRowW && rowX > 0) rowX = 0;
        px = rowX;
        py = 0;
        rowX += w + 8;
      } else {
        px = 0;
        py = items.length * 20;
      }
      items.push(null);
      return { l, label, w, px, py };
    });
    const totalW = horiz ? Math.min(maxRowW, Math.max(...entries.map((e) => e.px + e.w), 0)) : layout.legendW;
    x = horiz ? (width - totalW) / 2 : spec.legend === "left" ? 10 : width - layout.legendW - 4;
    y = spec.legend === "top" ? layout.top - 24 : spec.legend === "bottom" ? height - 24 : layout.top + 6;
    return (
      <g transform={`translate(${x},${y})`} className="rg-chart__legend" onPointerDown={onLegendPointerDown} style={{ cursor: "grab" }}>
        {entries.map(({ l, label, px, py }) => (
          <g key={l.key} transform={`translate(${px},${py})`} opacity={l.hidden ? 0.4 : 1} className="rg-chart__legend-item" onClick={(e) => { e.stopPropagation(); onLegendToggle(l.key); }} onDoubleClick={l.edit ? edit(l.edit.kind, l.edit.key, l.label) : undefined}>
            <title>Click to hide or show. Double-click to rename. Drag to move the legend.</title>
            <rect x={0} y={4} width={12} height={12} rx={2} fill={l.color} />
            <text x={18} y={14} fontSize={FONT} fill={theme.text} textDecoration={l.hidden ? "line-through" : undefined}>{label}</text>
          </g>
        ))}
      </g>
    );
  })();

  const selectSeries = (field: string, id?: string | number) => (e: ReactMouseEvent) => {
    e.stopPropagation();
    onSelect({ kind: "series", field, id });
  };
  const isSel = (field: string) => selected?.kind === "series" && selected.field === field;
  const showTip = (e: ReactMouseEvent, lines: string[]) => {
    const box = (e.currentTarget as SVGElement).ownerSVGElement?.getBoundingClientRect();
    if (box) setTip({ x: e.clientX - box.left, y: e.clientY - box.top, lines });
  };
  const hideTip = () => setTip(null);

  const empty = data.empty || (vis.length === 0 && !radial);

  /* ----------------------------- body ----------------------------- */
  let body: ReactNode = null;
  const px0 = layout.left + (radial ? 0 : 0);
  const plotLeftExtra = !radial ? Math.max(...layout.valueTicks.map((t) => charW(fmt(t))), 10) + (spec.yTitle || hints ? 22 : 6) : 0;
  const catLabelMax = Math.max(0, ...data.labels.map((l) => l.length));
  const xAxisTitleH = !radial ? (spec.xTitle || hints ? 20 : 4) : 0;

  if (!empty) {
    if (type === "pie" || type === "donut") {
      const items = data.ids.map((id, i) => ({ id, i, v: pieSeries?.values[i] ?? 0 })).filter((d) => !catHidden(d.id) && d.v > 0);
      const total = items.reduce((s, d) => s + d.v, 0);
      const cx = layout.left + (width - layout.left - layout.right) / 2;
      const cy = layout.top + (height - layout.top - layout.bottom) / 2;
      const r = Math.max(10, Math.min(width - layout.left - layout.right, height - layout.top - layout.bottom) / 2 - 14);
      let a = 0;
      body = (
        <g>
          {total === 0 && <text x={cx} y={cy} textAnchor="middle" fill={theme.muted}>No positive values</text>}
          {items.map((d) => {
            const a0 = a;
            const a1 = a + (d.v / total) * Math.PI * 2;
            a = a1;
            const mid = (a0 + a1) / 2;
            const rl = type === "donut" ? r * 0.78 : r * 0.62;
            const selectedSlice = selected?.kind === "cat" && selected.id === d.id;
            return (
              <g key={String(d.id)}>
                <path
                  d={arcPath(cx, cy, r, type === "donut" ? r * 0.55 : 0, a0, a1)}
                  fill={categoryColor(spec, d.i)}
                  stroke={theme.bg}
                  strokeWidth={selectedSlice ? 3 : 1.5}
                  className="rg-chart__mark rg-chart__slice"
                  opacity={hover && hover !== String(d.id) ? 0.7 : 1}
                  onMouseEnter={() => setHover(String(d.id))}
                  onMouseMove={(e) => showTip(e, [data.labels[d.i], `${pieSeries.name}: ${fmt(d.v)} (${((d.v / total) * 100).toFixed(1)}%)`])}
                  onMouseLeave={() => { hideTip(); setHover(null); }}
                  onClick={(e) => { e.stopPropagation(); onSelect({ kind: "cat", id: d.id }); }}
                />
                {(spec.dataLabels || (d.v / total) > 0.06) && (
                  <text x={cx + rl * Math.sin(mid)} y={cy - rl * Math.cos(mid) + 4} textAnchor="middle" fontSize={11} fill="#fff" fontWeight={600} pointerEvents="none">
                    {spec.dataLabels ? fmt(d.v) : `${Math.round((d.v / total) * 100)}%`}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      );
    } else if (type === "radar") {
      const n = data.labels.length;
      const cx = layout.left + (width - layout.left - layout.right) / 2;
      const cy = layout.top + (height - layout.top - layout.bottom) / 2;
      const r = Math.max(10, Math.min(width - layout.left - layout.right, height - layout.top - layout.bottom) / 2 - 34);
      if (n < 3) body = <text x={cx} y={cy} textAnchor="middle" fill={theme.muted}>A radar chart needs at least 3 rows</text>;
      else {
        const rr = valueRange(data, false);
        const s = niceScale(Math.min(0, rr.min), Math.max(0, rr.max), 4);
        const lo = spec.min ?? s.min;
        const hi = spec.max ?? s.max;
        const pt = (i: number, v: number): [number, number] => {
          const a = (i / n) * Math.PI * 2;
          const rad = ((v - lo) / (hi - lo || 1)) * r;
          return [cx + rad * Math.sin(a), cy - rad * Math.cos(a)];
        };
        const ticks = s.ticks.filter((t) => t > lo && t <= hi + 1e-9);
        body = (
          <g>
            {spec.gridLines && ticks.map((t) => (
              <polygon key={t} points={data.labels.map((_, i) => pt(i, t).join(",")).join(" ")} fill="none" stroke={theme.grid} />
            ))}
            {data.labels.map((l, i) => {
              const [x, y] = pt(i, hi);
              const [lx, ly] = pt(i, hi + (hi - lo) * 0.12);
              return (
                <g key={String(data.ids[i])}>
                  {spec.gridLines && <line x1={cx} y1={cy} x2={x} y2={y} stroke={theme.grid} />}
                  <text x={lx} y={ly + 4} textAnchor={Math.abs(lx - cx) < 4 ? "middle" : lx > cx ? "start" : "end"} fontSize={11} fill={theme.text} className="rg-chart__editable" onClick={(e) => { e.stopPropagation(); onSelect({ kind: "cat", id: data.ids[i] }); }} onDoubleClick={edit("cat", String(data.ids[i]), l)}>{clip(l, 14)}</text>
                </g>
              );
            })}
            {vis.map((sr) => {
              const pts = sr.values.map((v, i) => pt(i, v ?? lo));
              return (
                <g key={sr.field} onClick={selectSeries(sr.field)} className="rg-chart__mark">
                  <polygon points={pts.map((p) => p.join(",")).join(" ")} fill={sr.color} fillOpacity={isSel(sr.field) ? 0.35 : 0.2} stroke={sr.color} strokeWidth={isSel(sr.field) ? 3 : 2} />
                  {pts.map((p, i) => (
                    <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill={sr.color} onMouseMove={(e) => showTip(e, [data.labels[i], `${sr.name}: ${sr.values[i] === null ? "–" : fmt(sr.values[i] as number)}`])} onMouseLeave={hideTip} />
                  ))}
                </g>
              );
            })}
          </g>
        );
      }
    } else {
      /* ---------------- cartesian: column, bar, line, area, stacked, scatter ---------------- */
      const left = layout.left + plotLeftExtra;
      const right = width - layout.right;
      const topY = layout.top + 6;
      // Long category names are tilted so they do not overlap
      const nCat = data.labels.length;
      const perCat = (right - left) / Math.max(1, nCat);
      const tilt = !horizontal && type !== "scatter" && charW("x".repeat(Math.min(catLabelMax, 12)), 11) > perCat - 4;
      const bottomPad = !horizontal && type !== "scatter" ? (tilt ? 46 : 22) : 22;
      const botY = height - layout.bottom - xAxisTitleH - bottomPad;
      const pw = Math.max(10, right - left);
      const ph = Math.max(10, botY - topY);
      const { min: vmin, max: vmax } = layout.scale;
      const sc = layout.sx;

      // pixel mappers
      const vToPx = (v: number) => (horizontal ? left + ((v - vmin) / (vmax - vmin || 1)) * pw : botY - ((v - vmin) / (vmax - vmin || 1)) * ph);
      const catCenter = (i: number) => (horizontal ? topY + ph * ((i + 0.5) / Math.max(1, nCat)) : left + pw * ((i + 0.5) / Math.max(1, nCat)));
      const band = (horizontal ? ph : pw) / Math.max(1, nCat);
      const zero = vToPx(Math.max(vmin, Math.min(vmax, 0)));

      const grid = (
        <g>
          {layout.valueTicks.map((t) => {
            const p = vToPx(t);
            return horizontal ? (
              <g key={t}>
                {spec.gridLines && <line x1={p} y1={topY} x2={p} y2={botY} stroke={theme.grid} />}
                <text x={p} y={botY + 15} textAnchor="middle" fontSize={11} fill={theme.muted}>{fmt(t)}</text>
              </g>
            ) : (
              <g key={t}>
                {spec.gridLines && <line x1={left} y1={p} x2={right} y2={p} stroke={theme.grid} />}
                <text x={left - 6} y={p + 4} textAnchor="end" fontSize={11} fill={theme.muted}>{fmt(t)}</text>
              </g>
            );
          })}
          <line x1={left} y1={botY} x2={right} y2={botY} stroke={theme.muted} />
          <line x1={left} y1={topY} x2={left} y2={botY} stroke={theme.muted} />
        </g>
      );

      const catLabels = type === "scatter" ? null : (
        <g>
          {data.labels.map((l, i) => {
            const c = catCenter(i);
            const id = data.ids[i];
            const active = selected?.kind === "cat" && selected.id === id;
            const common = { className: "rg-chart__editable", fontSize: 11, fill: active ? theme.text : theme.muted, fontWeight: active ? 700 : 400, onClick: (e: ReactMouseEvent) => { e.stopPropagation(); onSelect({ kind: "cat", id }); }, onDoubleClick: edit("cat", String(id), l) } as const;
            return horizontal ? (
              <text key={String(id)} x={left - 6} y={c + 4} textAnchor="end" {...common}>{clip(l, 16)}</text>
            ) : tilt ? (
              <text key={String(id)} x={c} y={botY + 14} textAnchor="end" transform={`rotate(-35 ${c} ${botY + 14})`} {...common}>{clip(l, 14)}</text>
            ) : (
              <text key={String(id)} x={c} y={botY + 15} textAnchor="middle" {...common}>{clip(l, Math.max(4, Math.floor(band / 6.2)))}</text>
            );
          })}
        </g>
      );

      const axisTitles = (
        <g>
          {(spec.xTitle || hints) && (
            <text x={left + pw / 2} y={height - layout.bottom - 4} textAnchor="middle" fontSize={12} fill={spec.xTitle ? theme.text : theme.muted} opacity={spec.xTitle ? 1 : 0.6} className="rg-chart__editable" data-export={spec.xTitle ? undefined : "skip"} onClick={edit("xTitle", "xTitle", spec.xTitle)}>
              {spec.xTitle || (type === "scatter" && data.series[0] ? data.series[0].name : "Click to add an axis title")}
            </text>
          )}
          {(spec.yTitle || hints) && (
            <text x={layout.left + 10} y={topY + ph / 2} textAnchor="middle" transform={`rotate(-90 ${layout.left + 10} ${topY + ph / 2})`} fontSize={12} fill={spec.yTitle ? theme.text : theme.muted} opacity={spec.yTitle ? 1 : 0.6} className="rg-chart__editable" data-export={spec.yTitle ? undefined : "skip"} onClick={edit("yTitle", "yTitle", spec.yTitle)}>
              {spec.yTitle || "Click to add an axis title"}
            </text>
          )}
        </g>
      );

      let marks: ReactNode = null;
      if (type === "column" || type === "bar" || type === "stacked") {
        const m = vis.length;
        const groupW = band * 0.72;
        const barW = type === "stacked" ? groupW : groupW / Math.max(1, m);
        marks = (
          <g>
            {data.labels.map((_, ci) => {
              let pos = 0;
              let neg = 0;
              return vis.map((s, si) => {
                const v = s.values[ci];
                if (v === null || v === undefined) return null;
                let a: number, b: number;
                if (type === "stacked") {
                  if (v >= 0) { a = vToPx(pos); pos += v; b = vToPx(pos); } else { a = vToPx(neg); neg += v; b = vToPx(neg); }
                } else { a = zero; b = vToPx(v); }
                const off = type === "stacked" ? -groupW / 2 : -groupW / 2 + si * barW;
                const c = catCenter(ci);
                const x = horizontal ? Math.min(a, b) : c + off;
                const y = horizontal ? c + off : Math.min(a, b);
                const w = horizontal ? Math.abs(b - a) : barW - (type === "stacked" ? 0 : 1);
                const h = horizontal ? barW - 1 : Math.abs(b - a);
                const active = isSel(s.field) && (selected?.kind === "series" && (selected.id === undefined || selected.id === data.ids[ci]));
                return (
                  <g key={`${s.field}:${String(data.ids[ci])}`}>
                    <rect
                      x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)}
                      fill={s.color} rx={2}
                      stroke={active ? theme.text : "none"} strokeWidth={active ? 2 : 0}
                      className="rg-chart__mark rg-chart__bar"
                      style={{ transformOrigin: horizontal ? "0% 50%" : "50% 100%", transformBox: "fill-box" }}
                      onMouseMove={(e) => showTip(e, [data.labels[ci], `${s.name}: ${fmt(v)}`])}
                      onMouseLeave={hideTip}
                      onClick={selectSeries(s.field, data.ids[ci])}
                    />
                    {spec.dataLabels && (
                      <text x={horizontal ? x + w + 4 : x + w / 2} y={horizontal ? y + h / 2 + 4 : y - 4} textAnchor={horizontal ? "start" : "middle"} fontSize={10} fill={theme.text} pointerEvents="none">{fmt(v)}</text>
                    )}
                  </g>
                );
              });
            })}
          </g>
        );
      } else if (type === "line" || type === "area") {
        marks = (
          <g>
            {vis.map((s) => {
              const pts = s.values.map((v, i) => (v === null ? null : ([catCenter(i), vToPx(v)] as [number, number])));
              const segs: [number, number][][] = [];
              let cur: [number, number][] = [];
              pts.forEach((p) => { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } });
              if (cur.length) segs.push(cur);
              return (
                <g key={s.field} className="rg-chart__mark" onClick={selectSeries(s.field)}>
                  {segs.map((seg, k) => (
                    <g key={k}>
                      {type === "area" && <path d={`M${seg[0][0]},${zero} ${seg.map((p) => `L${p[0]},${p[1]}`).join(" ")} L${seg[seg.length - 1][0]},${zero} Z`} fill={s.color} fillOpacity={0.25} />}
                      <path d={seg.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ")} fill="none" stroke={s.color} strokeWidth={isSel(s.field) ? 3.5 : 2.2} strokeLinejoin="round" className="rg-chart__line" />
                    </g>
                  ))}
                  {pts.map((p, i) => p && (
                    <g key={i}>
                      <circle cx={p[0]} cy={p[1]} r={isSel(s.field) ? 4.5 : 3.5} fill={s.color} stroke={theme.bg} strokeWidth={1} onMouseMove={(e) => showTip(e, [data.labels[i], `${s.name}: ${fmt(s.values[i] as number)}`])} onMouseLeave={hideTip} />
                      {spec.dataLabels && <text x={p[0]} y={p[1] - 8} textAnchor="middle" fontSize={10} fill={theme.text} pointerEvents="none">{fmt(s.values[i] as number)}</text>}
                    </g>
                  ))}
                </g>
              );
            })}
          </g>
        );
      } else if (type === "scatter") {
        const xs = data.series[0];
        const sx = sc ?? niceScale(0, 1);
        const xToPx = (v: number) => left + ((v - sx.min) / (sx.max - sx.min || 1)) * pw;
        marks = (
          <g>
            {sx.ticks.map((t) => (
              <g key={t}>
                {spec.gridLines && <line x1={xToPx(t)} y1={topY} x2={xToPx(t)} y2={botY} stroke={theme.grid} />}
                <text x={xToPx(t)} y={botY + 15} textAnchor="middle" fontSize={11} fill={theme.muted}>{fmt(t)}</text>
              </g>
            ))}
            {data.series.slice(1).filter((s) => !s.hidden).map((s) => (
              <g key={s.field} className="rg-chart__mark" onClick={selectSeries(s.field)}>
                {s.values.map((v, i) => {
                  const xv = xs?.values[i];
                  if (v === null || xv === null || xv === undefined) return null;
                  return <circle key={i} cx={xToPx(xv)} cy={vToPx(v)} r={isSel(s.field) ? 6 : 5} fill={s.color} fillOpacity={0.8} stroke={theme.bg} onMouseMove={(e) => showTip(e, [data.labels[i], `${xs.name}: ${fmt(xv)}`, `${s.name}: ${fmt(v)}`])} onMouseLeave={hideTip} />;
                })}
              </g>
            ))}
            {data.series.length < 2 && <text x={left + pw / 2} y={topY + ph / 2} textAnchor="middle" fill={theme.muted}>A scatter chart needs two number columns</text>}
          </g>
        );
      }
      body = (
        <g>
          {type !== "scatter" ? grid : (
            <g>
              {layout.valueTicks.map((t) => (
                <g key={t}>
                  {spec.gridLines && <line x1={left} y1={vToPx(t)} x2={right} y2={vToPx(t)} stroke={theme.grid} />}
                  <text x={left - 6} y={vToPx(t) + 4} textAnchor="end" fontSize={11} fill={theme.muted}>{fmt(t)}</text>
                </g>
              ))}
              <line x1={left} y1={botY} x2={right} y2={botY} stroke={theme.muted} />
              <line x1={left} y1={topY} x2={left} y2={botY} stroke={theme.muted} />
            </g>
          )}
          {marks}
          {catLabels}
          {axisTitles}
        </g>
      );
    }
  } else {
    body = <text x={width / 2} y={height / 2} textAnchor="middle" fill={theme.muted}>{data.empty ? "Nothing to chart: pick number columns" : "All series are hidden"}</text>;
  }
  void px0;

  return (
    <div className="rg-chart__canvas" style={{ width, height }}>
      <svg
        ref={(el) => {
          svgRef.current = el; // a callback ref: works with every version of the React types
        }}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        xmlns="http://www.w3.org/2000/svg"
        fontFamily={theme.font}
        role="img"
        aria-label={spec.title || "Chart"}
        onClick={() => onSelect(null)}
        onContextMenu={(e) => onContext?.(e, selected)}
      >
        <rect width={width} height={height} fill={theme.bg} />
        {titleEl}
        {body}
        {legendEl}
      </svg>
      {tip && (
        <div className="rg-chart__tip" style={{ left: Math.min(tip.x + 12, width - 150), top: Math.max(0, tip.y - 8 - tip.lines.length * 16) }}>
          {tip.lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      )}
    </div>
  );
}
