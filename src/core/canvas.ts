/** Canvas helpers shared by every scene. */

export interface FitCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** CSS pixel size */
  w: number;
  h: number;
  dpr: number;
  /** Re-measure and resize backing store. Returns true if the size changed. */
  resize(): boolean;
  /** Reset transform to CSS-pixel space and clear. */
  begin(): CanvasRenderingContext2D;
}

export function createFitCanvas(className = '', maxDpr = 2): FitCanvas {
  const canvas = document.createElement('canvas');
  canvas.className = className;
  const ctx = canvas.getContext('2d')!;
  const fc: FitCanvas = {
    canvas, ctx, w: 0, h: 0, dpr: 1,
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const r = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width || window.innerWidth));
      const h = Math.max(1, Math.round(r.height || window.innerHeight));
      if (w === fc.w && h === fc.h && dpr === fc.dpr) return false;
      fc.w = w; fc.h = h; fc.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      return true;
    },
    begin() {
      ctx.setTransform(fc.dpr, 0, 0, fc.dpr, 0, 0);
      ctx.clearRect(0, 0, fc.w, fc.h);
      return ctx;
    },
  };
  return fc;
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function poly(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

/** Renders a drawing function into an offscreen canvas (for sprites / DOM images). */
export function renderToCanvas(
  w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, scale = 2,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  draw(ctx);
  return c;
}
