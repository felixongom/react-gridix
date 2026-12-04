import type { CSSProperties, ReactNode } from "react";
import { formatNumber, type CellChartType } from "./model";

export interface SparklineProps {
  values: number[];
  type?: CellChartType;
  /** Line, area and bar colour (default: the grid's primary colour, or `--rg-spark-color`). */
  color?: string;
  /** Colour of bars below zero (default: `--rg-danger`). */
  negativeColor?: string;
  /** Scale limits. Default: the smallest and largest value (progress: 0 and `max` 100). */
  min?: number;
  max?: number;
  /** Mark the last point of a line or area with a dot. */
  showLast?: boolean;
  /** Write the value next to a progress bar, or the last value after a line. */
  showValue?: boolean;
  /** Height in pixels (default 22). */
  height?: number;
  /** Digits after the decimal point in the hover text. */
  decimals?: number;
  /** Text for screen readers and the hover (default: the values). */
  label?: string;
}

const H = 22;

/**
 * A tiny chart for inside a cell: a line, area, bars, win/loss squares, a progress bar or a small pie.
 * It is drawn in a 100 x 22 box that stretches to the cell, with strokes that keep their thickness.
 */
export function Sparkline({ values, type = "line", color, negativeColor, min, max, showLast = false, showValue = false, height = H, decimals, label }: SparklineProps) {
  const style = { "--rg-spark-height": `${height}px`, ...(color ? { "--rg-spark-color": color } : null), ...(negativeColor ? { "--rg-spark-negative": negativeColor } : null) } as CSSProperties;
  const text = label ?? values.map((v) => formatNumber(v, decimals)).join(", ");
  if (values.length === 0) return <span className="rg-spark__text">–</span>;

  /* progress: one number as a share of `max` (default 100) */
  if (type === "progress") {
    const hi = max ?? 100;
    const lo = min ?? 0;
    const v = values[values.length - 1];
    const share = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
    return (
      <div style={{ ...style, display: "flex", alignItems: "center", gap: 6 }} role="img" aria-label={text} title={text}>
        <svg className="rg-spark" viewBox="0 0 100 8" preserveAspectRatio="none" style={{ height: 8, flex: 1 }}>
          <rect className="rg-spark__track" x={0} y={0} width={100} height={8} rx={4} />
          <rect className="rg-spark__bar" x={0} y={0} width={share * 100} height={8} rx={4} />
        </svg>
        {showValue && <span className="rg-spark__text">{formatNumber(v, decimals)}</span>}
      </div>
    );
  }

  /* pie: a small circle, one slice per value. Drawn in pixels because a circle must not stretch. */
  if (type === "pie") {
    const pos = values.map((v) => Math.max(0, v));
    const total = pos.reduce((a, b) => a + b, 0) || 1;
    const r = height / 2;
    let a = 0;
    const set = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
    return (
      <svg className="rg-spark" style={{ ...style, width: height }} viewBox={`0 0 ${height} ${height}`} role="img" aria-label={text}>
        <title>{text}</title>
        {pos.map((v, i) => {
          const a0 = a;
          a += (v / total) * Math.PI * 2;
          const p = (ang: number) => `${r + r * Math.sin(ang)},${r - r * Math.cos(ang)}`;
          if (v === 0) return null;
          if (v / total > 0.999) return <circle key={i} cx={r} cy={r} r={r} fill={set[i % set.length]} />;
          return <path key={i} d={`M${r},${r} L${p(a0)} A${r},${r} 0 ${a - a0 > Math.PI ? 1 : 0} 1 ${p(a)} Z`} fill={set[i % set.length]} />;
        })}
      </svg>
    );
  }

  const lo = min ?? Math.min(...values, type === "bar" || type === "area" ? 0 : Infinity);
  const hi = max ?? Math.max(...values, type === "bar" ? 0 : -Infinity);
  const span = hi - lo || 1;
  const pad = 3;
  const y = (v: number) => H - pad - ((v - lo) / span) * (H - pad * 2);
  const n = values.length;
  const x = (i: number) => (n === 1 ? 50 : 2 + (i / (n - 1)) * 96);
  const zeroY = y(Math.max(lo, Math.min(hi, 0)));

  let shape: ReactNode;
  if (type === "bar" || type === "winloss") {
    const slot = 100 / n;
    shape = (
      <>
        <line className="rg-spark__ref" x1={0} x2={100} y1={zeroY} y2={zeroY} vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => {
          const bw = Math.max(1, slot * 0.7);
          const bx = i * slot + (slot - bw) / 2;
          if (type === "winloss") {
            const up = v >= 0;
            return <rect key={i} className={`rg-spark__bar${up ? "" : " rg-spark__bar--neg"}`} x={bx} y={up ? H / 2 - 7 : H / 2 + 1} width={bw} height={6} rx={1} />;
          }
          const yy = y(v);
          return <rect key={i} className={`rg-spark__bar${v < 0 ? " rg-spark__bar--neg" : ""}`} x={bx} y={Math.min(yy, zeroY)} width={bw} height={Math.max(1, Math.abs(zeroY - yy))} rx={1} />;
        })}
      </>
    );
  } else {
    const d = values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
    shape = (
      <>
        {type === "area" && n > 1 && <path className="rg-spark__area" d={`${d} L${x(n - 1)},${H} L${x(0)},${H} Z`} />}
        {n > 1 ? <path className="rg-spark__line" d={d} vectorEffect="non-scaling-stroke" /> : <line className="rg-spark__line" x1={30} x2={70} y1={y(values[0])} y2={y(values[0])} vectorEffect="non-scaling-stroke" />}
      </>
    );
  }
  const last = values[n - 1];
  return (
    <div style={{ ...style, position: "relative", display: "flex", alignItems: "center", gap: 6 }} role="img" aria-label={text} title={text}>
      <div style={{ position: "relative", flex: 1, height }}>
        <svg className="rg-spark" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none">{shape}</svg>
        {/* The dot is an element of its own: inside the stretched SVG it would turn into an oval */}
        {showLast && (type === "line" || type === "area") && (
          <span className="rg-spark__dot" style={{ position: "absolute", width: 5, height: 5, borderRadius: "50%", left: `calc(${x(n - 1)}% - 2.5px)`, top: (y(last) / H) * height - 2.5 }} />
        )}
      </div>
      {showValue && <span className="rg-spark__text">{formatNumber(last, decimals)}</span>}
    </div>
  );
}
