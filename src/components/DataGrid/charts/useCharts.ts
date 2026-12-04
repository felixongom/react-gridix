import { useCallback, useRef, useState } from "react";
import { newSpec, type ChartSpec } from "./model";

/**
 * The charts that are open, with undo and redo for each (edits made on the chart: titles, names, colours,
 * removed series and rows, type changes...). Window moves and resizes are not undoable steps.
 */
export function useCharts(initial: ChartSpec[] = []) {
  const [charts, setCharts] = useState<ChartSpec[]>(initial);
  const history = useRef(new Map<string, { past: ChartSpec[]; future: ChartSpec[] }>());
  const counter = useRef(initial.length);
  const [order, setOrder] = useState<string[]>(initial.map((c) => c.id)); // last one is on top

  const hist = (id: string) => {
    let h = history.current.get(id);
    if (!h) history.current.set(id, (h = { past: [], future: [] }));
    return h;
  };

  /** Opens a new chart and returns its id. Each one starts a little lower right than the last so they do not hide each other. */
  const open = useCallback((patch: Partial<ChartSpec>) => {
    const id = `chart-${++counter.current}-${Date.now().toString(36)}`;
    setCharts((list) => [...list, newSpec(id, { x: 80 + (list.length % 6) * 28, y: 80 + (list.length % 6) * 28, ...patch })]);
    setOrder((o) => [...o, id]);
    return id;
  }, []);

  /** Changes a chart. `undoable` (default) records the step for Ctrl+Z; moving and resizing pass false. */
  const update = useCallback((id: string, patch: Partial<ChartSpec> | ((c: ChartSpec) => Partial<ChartSpec>), undoable = true) => {
    setCharts((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...(typeof patch === "function" ? patch(c) : patch) };
        if (undoable) {
          const h = hist(id);
          h.past.push(c);
          if (h.past.length > 100) h.past.shift();
          h.future = [];
        }
        return next;
      })
    );
  }, []);

  const undo = useCallback((id: string) => {
    setCharts((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        const h = hist(id);
        const prev = h.past.pop();
        if (!prev) return c;
        h.future.push(c);
        // The window keeps its place: only what was edited goes back
        return { ...prev, x: c.x, y: c.y, w: c.w, h: c.h, docked: c.docked };
      })
    );
  }, []);
  const redo = useCallback((id: string) => {
    setCharts((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        const h = hist(id);
        const next = h.future.pop();
        if (!next) return c;
        h.past.push(c);
        return { ...next, x: c.x, y: c.y, w: c.w, h: c.h, docked: c.docked };
      })
    );
  }, []);
  const canUndo = (id: string) => (history.current.get(id)?.past.length ?? 0) > 0;
  const canRedo = (id: string) => (history.current.get(id)?.future.length ?? 0) > 0;

  const close = useCallback((id: string) => {
    setCharts((list) => list.filter((c) => c.id !== id));
    setOrder((o) => o.filter((x) => x !== id));
    history.current.delete(id);
  }, []);
  /** Brings a chart in front of the others. */
  const raise = useCallback((id: string) => setOrder((o) => (o[o.length - 1] === id ? o : [...o.filter((x) => x !== id), id])), []);
  const replaceAll = useCallback((list: ChartSpec[]) => {
    history.current.clear();
    setCharts(list);
    setOrder(list.map((c) => c.id));
  }, []);

  return { charts, order, open, update, undo, redo, canUndo, canRedo, close, raise, replaceAll };
}
