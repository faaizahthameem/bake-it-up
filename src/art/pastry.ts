import { palette } from '../core/palette';
import { rr } from '../core/canvas';
import { clamp, lerp } from '../core/math';
import { shape, face, inkStroke, type Mood } from './style';
import type { PastryShape } from '../data/recipes';

/**
 * Laminated-pastry art: croissants, pains au chocolat and danishes at any bake
 * level, plus the tools used to make them. Origin = centre of the pastry.
 */

const mixRGB = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const pa = p(a), pb = p(b);
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t)))).join(',')})`;
};

/** Raw dough → golden → deep brown → burnt. `bake` 1 = perfect. */
export function pastryColor(bake: number) {
  if (bake < 0.5) return '#F6E3C2';
  if (bake < 1) return mixRGB('#F6E3C2', '#E8A24A', (bake - 0.5) / 0.5);
  if (bake < 1.3) return mixRGB('#E8A24A', '#B0652B', (bake - 1) / 0.3);
  return mixRGB('#B0652B', '#4E2E1F', (bake - 1.3) / 0.25);
}

export interface PastryOpts {
  /** Fill colour (use pastryColor). */
  color: string;
  /** 0 flat raw dough … 1 fully puffed. */
  rise?: number;
  /** 0..1 egg-wash / glaze shine. */
  gloss?: number;
  mood?: Mood;
  blink?: number;
  face?: boolean;
  /** Danish filling colour. */
  filling?: string;
}

/** Crescent of five puffy lobes with flaky layer lines. ~110 × 60 units. */
export function drawCroissant(ctx: CanvasRenderingContext2D, o: PastryOpts) {
  const rise = o.rise ?? 1;
  const puff = 0.72 + rise * 0.28;
  // [angle along the crescent, size]
  const lobes: [number, number][] = [[-1.18, 0.5], [-0.62, 0.8], [0, 1], [0.62, 0.8], [1.18, 0.5]];
  const order = [0, 4, 1, 3, 2];
  for (const i of order) {
    const [a, k] = lobes[i];
    const x = Math.sin(a) * 50, y = -Math.cos(a) * 26 + 14;
    const rx = 23 * k * (0.9 + 0.1 * puff), ry = 19 * k * puff;
    const lobe = () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a * 0.9, 0, Math.PI * 2); };
    shape(ctx, lobe, o.color, { shadeX: x + rx * 0.2, shade: 'rgba(120,60,20,0.16)', line: 2.8 });
    // flaky layer stripes across each lobe
    ctx.save(); lobe(); ctx.clip();
    ctx.strokeStyle = 'rgba(120,60,20,0.28)'; ctx.lineWidth = 1.6;
    for (const d of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * rx * d, y + Math.sin(a) * rx * d, rx * 0.25, ry * 1.1, a * 0.9 + Math.PI / 2, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    if ((o.gloss ?? 0) > 0.05) {
      ctx.globalAlpha = o.gloss! * 0.6;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.ellipse(x - rx * 0.25, y - ry * 0.45, rx * 0.35, ry * 0.18, a * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  if (o.face) face(ctx, 0, -6, 0.62, o.mood ?? 'happy', o.blink ?? 0);
}

/** Rectangular roll with chocolate peeking out of both ends. ~104 × 52 units. */
export function drawPainAuChocolat(ctx: CanvasRenderingContext2D, o: PastryOpts) {
  const rise = o.rise ?? 1;
  const h = 34 + rise * 14, w = 96;
  for (const sx of [-1, 1]) {
    shape(ctx, () => rr(ctx, sx * (w / 2 - 6) - 7, -h * 0.3, 14, h * 0.45, 4), '#5A3A2E', { line: 2.2 });
  }
  const body = () => rr(ctx, -w / 2, -h / 2, w, h, h * 0.42);
  shape(ctx, body, o.color, { shadeX: 20, shade: 'rgba(120,60,20,0.16)', line: 2.8 });
  ctx.save(); body(); ctx.clip();
  ctx.strokeStyle = 'rgba(120,60,20,0.3)'; ctx.lineWidth = 1.8;
  for (const x of [-26, 0, 26]) { ctx.beginPath(); ctx.moveTo(x - 6, -h / 2); ctx.quadraticCurveTo(x + 4, 0, x - 6, h / 2); ctx.stroke(); }
  for (const y of [-h * 0.18, h * 0.12]) { ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y + 2); ctx.stroke(); }
  if ((o.gloss ?? 0) > 0.05) {
    ctx.globalAlpha = o.gloss! * 0.6; ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.ellipse(-18, -h * 0.28, 26, 5, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (o.face) face(ctx, 0, 2, 0.62, o.mood ?? 'happy', o.blink ?? 0);
}

/** Square danish with folded corners and a jammy centre. ~90 × 90 units. */
export function drawDanish(ctx: CanvasRenderingContext2D, o: PastryOpts) {
  const rise = o.rise ?? 1;
  const s = 38 + rise * 5;
  const base = () => { ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); };
  ctx.save(); ctx.scale(1, 0.62);
  shape(ctx, base, o.color, { shadeX: 10, shade: 'rgba(120,60,20,0.16)', line: 3.6 });
  // four corners folded into the middle
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.save(); ctx.rotate(a);
    const flap = () => { ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.32, -s * 0.5, 0, -s * 0.2); ctx.quadraticCurveTo(-s * 0.32, -s * 0.5, 0, -s); ctx.closePath(); };
    flap(); ctx.fillStyle = o.color; ctx.fill();
    flap(); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.restore();
  }
  ctx.restore();
  const fill = o.filling ?? palette.coral;
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 0, s * 0.42, s * 0.28, 0, 0, Math.PI * 2); }, fill, { hi: [-s * 0.25, -s * 0.18, s * 0.18, s * 0.07], line: 2.6 });
  if ((o.gloss ?? 0) > 0.05) {
    ctx.globalAlpha = o.gloss! * 0.5; ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.ellipse(-s * 0.45, -s * 0.22, s * 0.22, s * 0.06, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (o.face) face(ctx, 0, s * 0.42, 0.55, o.mood ?? 'happy', o.blink ?? 0);
}

export function drawPastry(ctx: CanvasRenderingContext2D, kind: PastryShape, o: PastryOpts) {
  if (kind === 'painAuChocolat') drawPainAuChocolat(ctx, o);
  else if (kind === 'danish') drawDanish(ctx, o);
  else drawCroissant(ctx, o);
}

/** Baking tray holding a batch of pastries (oven + icons). Origin = bottom-centre, ~190 wide. */
export function drawPastryTray(ctx: CanvasRenderingContext2D, kind: PastryShape, o: { bake: number; rise: number; mood: Mood; blink: number; gloss?: number }) {
  const top = -16;
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-92, top - 34); ctx.lineTo(92, top - 34); ctx.lineTo(98, 0); ctx.lineTo(-98, 0); ctx.closePath(); },
    '#D9DEE6', { shadeX: 50, line: 3 });
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-98, 0); ctx.lineTo(98, 0); ctx.lineTo(98, 8); ctx.lineTo(-98, 8); ctx.closePath(); }, '#B8C0CC', { line: 3 });
  const color = pastryColor(o.bake);
  const spots: [number, number, number][] = [[-50, top - 30, 0.42], [50, top - 30, 0.42], [-52, top - 8, 0.5], [0, top - 22, 0.46], [52, top - 8, 0.5]];
  spots.forEach(([x, y, sc], i) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    drawPastry(ctx, kind, { color, rise: o.rise, gloss: o.gloss, face: i === 3, mood: o.mood, blink: o.blink });
    ctx.restore();
  });
}

// ================================================================== laminating tools
/** Rolling pin, horizontal, centred. ~200 wide. */
export function drawRollingPin(ctx: CanvasRenderingContext2D) {
  for (const sx of [-1, 1]) shape(ctx, () => rr(ctx, sx * 84 - 14, -9, 28, 18, 9), palette.pinkDeep, { line: 2.6 });
  shape(ctx, () => rr(ctx, -72, -17, 144, 34, 16), '#F4D7A8', { shadeX: 30, shade: 'rgba(160,100,40,0.16)', hi: [-64, -12, 110, 6] });
  ctx.strokeStyle = 'rgba(160,100,40,0.25)'; ctx.lineWidth = 1.6;
  for (const x of [-40, 0, 40]) { ctx.beginPath(); ctx.moveTo(x, -15); ctx.quadraticCurveTo(x + 4, 0, x, 15); ctx.stroke(); }
}

/** Pastry wheel cutter; origin = wheel centre. */
export function drawPastryWheel(ctx: CanvasRenderingContext2D, spin: number) {
  shape(ctx, () => rr(ctx, -5, -78, 10, 60, 5), palette.purpleDeep, { hi: [-3, -72, 3, 40] });
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 0); inkStroke(ctx, 4);
  shape(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); }, '#D9DEE6', { line: 2.6 });
  ctx.save(); ctx.rotate(spin);
  ctx.strokeStyle = 'rgba(90,58,46,0.5)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fillStyle = palette.ink; ctx.fill();
}

/** Pastry brush; origin = bristle tip. */
export function drawPastryBrush(ctx: CanvasRenderingContext2D, wet: boolean) {
  shape(ctx, () => rr(ctx, -5, -86, 10, 52, 5), palette.mintDeep, { hi: [-3, -80, 3, 36] });
  shape(ctx, () => rr(ctx, -9, -38, 18, 10, 3), '#D9DEE6', { line: 2.2 });
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-9, -28); ctx.lineTo(9, -28); ctx.lineTo(7, -2); ctx.quadraticCurveTo(0, 3, -7, -2); ctx.closePath(); },
    wet ? palette.yellowDeep : palette.yellow, { line: 2.2 });
}

/** Cold butter slab, top-down. */
export function drawButterSlab(ctx: CanvasRenderingContext2D, w: number, h: number) {
  shape(ctx, () => rr(ctx, -w / 2, -h / 2, w, h, 8), palette.yellow, { shadeX: w * 0.2, hi: [-w / 2 + 8, -h / 2 + 6, w * 0.6, 5] });
  ctx.strokeStyle = 'rgba(201,139,76,0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.1); ctx.quadraticCurveTo(0, h * 0.1, w * 0.3, -h * 0.05); ctx.stroke();
}

/** Small egg-wash bowl. */
export function drawEggWashBowl(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 0, 40, 14, 0, 0, Math.PI); ctx.lineTo(-40, 0); ctx.ellipse(0, 0, 40, 12, 0, Math.PI, 0); ctx.closePath(); }, palette.mint, { line: 2.6 });
  ctx.beginPath(); ctx.ellipse(0, -1, 34, 9, 0, 0, Math.PI * 2); ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2);
}

