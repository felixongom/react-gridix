import { buildChartPdf } from "../pdf";
import type { PdfExportOptions } from "../types";

/**
 * Saving a chart as an image. The chart is an SVG with every colour written out, so it can be saved as it is (SVG),
 * drawn onto a canvas (PNG), or put on the clipboard as a picture to paste into a document.
 */

/** The SVG as text, without the hints ("Click to add a title") that only make sense while editing. */
export function svgToString(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-export="skip"]').forEach((n) => n.remove());
  clone.querySelectorAll("title").forEach((n) => n.remove()); // the legend's hover hints
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  return new XMLSerializer().serializeToString(clone);
}

/** Draws the SVG onto a canvas at `scale` times its size and returns a PNG. */
export function svgToPng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const w = svg.width.baseVal.value;
  const h = svg.height.baseVal.value;
  const url = URL.createObjectURL(new Blob([svgToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas is not available"));
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not make the PNG"))), "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not draw the chart"));
    };
    img.src = url;
  });
}

/** Saves a blob as a file download. */
export function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Puts the chart on the clipboard as a PNG picture. Needs a secure page (https) and a browser that allows it. */
export async function copyPng(svg: SVGSVGElement): Promise<void> {
  const ClipboardItemCtor = (window as unknown as { ClipboardItem?: new (items: Record<string, Blob | Promise<Blob>>) => unknown }).ClipboardItem;
  if (!ClipboardItemCtor || !navigator.clipboard?.write) throw new Error("This browser cannot copy images. Use Download PNG instead.");
  // The blob is handed over as a promise: Safari only allows the write inside the click if it starts right away
  await navigator.clipboard.write([new ClipboardItemCtor({ "image/png": svgToPng(svg) }) as unknown as ClipboardItem]);
}

/** A blob as a data URL (jsPDF takes pictures in that form). */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the chart picture"));
    reader.readAsDataURL(blob);
  });
}

/** Escapes text for the little HTML page of the print window. */
const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Prints the chart. It is drawn alone on a page (nothing else of the app), scaled to the page width, through a hidden
 * frame, so the browser's own print dialog opens (from there the user can also "Save as PDF").
 */
export function printSvg(svg: SVGSVGElement, title = "Chart"): Promise<void> {
  const w = svg.width.baseVal.value;
  const h = svg.height.baseVal.value;
  // The picture as an <img>: it scales with the page and prints with its colours exactly as on screen
  const url = URL.createObjectURL(new Blob([svgToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      frame.remove();
    };
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) {
        cleanup();
        return reject(new Error("Could not open the print window"));
      }
      const img = win.document.querySelector("img");
      const go = () => {
        try {
          win.focus();
          win.addEventListener("afterprint", cleanup);
          win.print();
          resolve();
          // Some browsers never send "afterprint": the frame is removed a little later anyway
          setTimeout(cleanup, 60000);
        } catch (e) {
          cleanup();
          reject(e instanceof Error ? e : new Error("Printing failed"));
        }
      };
      // Print only when the picture has loaded (else the page would be blank)
      if (img && !img.complete) {
        img.addEventListener("load", go);
        img.addEventListener("error", () => {
          cleanup();
          reject(new Error("Could not draw the chart"));
        });
      } else go();
    };
    // The page: the chart centred, as wide as the page allows but never larger than its own size
    frame.srcdoc =
      `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>` +
      `<style>@page{margin:12mm}html,body{margin:0;background:#fff}` +
      `img{display:block;margin:0 auto;max-width:100%;height:auto;width:${Math.round(w)}px;aspect-ratio:${Math.round(w)}/${Math.round(h)}}</style></head>` +
      `<body><img src="${url}" alt="${escapeHtml(title)}"></body></html>`;
    document.body.appendChild(frame);
  });
}

/**
 * Makes a PDF with the chart as a picture on one page. `options` is the grid's PDF layout (`exportable.pdf` or `chart.pdf`):
 * `libraries` (jsPDF), `pageSize`, `orientation`, and the same `title`, `header`, `footer` and `style` as the table PDF.
 */
export async function svgToPdf(svg: SVGSVGElement, options: PdfExportOptions | undefined, chartTitle = ""): Promise<Blob> {
  const width = svg.width.baseVal.value;
  const height = svg.height.baseVal.value;
  // A sharp picture: 3 times the size on screen
  const dataUrl = await blobToDataUrl(await svgToPng(svg, 3));
  return buildChartPdf({ dataUrl, width, height }, options ?? {}, chartTitle);
}
