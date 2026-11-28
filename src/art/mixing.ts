import { palette } from '../core/palette';
import { rr } from '../core/canvas';
import { clamp } from '../core/math';
import { shape, face, inkStroke, label, type Mood } from './style';

/** Silicone spatula, origin = end of handle, head pointing up (like drawWhisk). */
export function drawSpatula(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => rr(ctx, -6, -66, 12, 66, 6), palette.purpleDeep, { hi: [-3, -60, 3, 50] });
  shape(ctx, () => rr(ctx, -9, -74, 18, 12, 4), palette.white, { line: 2.4 });
  const head = () => {
    ctx.beginPath();
    ctx.moveTo(-8, -72);
    ctx.quadraticCurveTo(-24, -80, -22, -104);
    ctx.quadraticCurveTo(-20, -124, 0, -124);
    ctx.quadraticCurveTo(22, -124, 22, -104);
    ctx.quadraticCurveTo(24, -80, 8, -72);
    ctx.closePath();
  };
  shape(ctx, head, palette.mint, { shadeX: 8, hi: [-16, -116, 5, 26] });
  face(ctx, 0, -98, 0.55, 'happy', 0);
}

/** Bowl top-down geometry helpers. R = rim radius (x), k = y squash. */
export interface TopBowl { cx: number; cy: number; R: number; k: number }

export function drawTopBowlBack(ctx: CanvasRenderingContext2D, b: TopBowl, mood: Mood, blink: number, glow: number) {
  const { cx, cy, R, k } = b;
  // shadow on counter
  ctx.fillStyle = 'rgba(90,58,46,0.16)';
  ctx.beginPath(); ctx.ellipse(cx + 10, cy + R * k * 0.25 + 30, R * 1.12, R * k * 1.05, 0, 0, Math.PI * 2); ctx.fill();
  // outer wall (visible below the rim because we look down at an angle)
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(cx, cy + 26, R * 1.05, R * k * 1.05, 0, 0, Math.PI * 2); }, palette.pinkDeep, { line: 3.5 });
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(cx, cy + 14, R * 1.05, R * k * 1.05, 0, 0, Math.PI * 2); }, palette.pink, { line: 3.5 });
  face(ctx, cx, cy + R * k * 1.05 + 6, 1.35, mood, blink);
  if (glow > 0.01) {
    ctx.save(); ctx.globalAlpha = glow * 0.55;
    ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.1, R * k * 1.1, 0, 0, Math.PI * 2);
    inkStroke(ctx, 16, palette.green);
    ctx.restore();
  }
  // interior
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F6D3DD'; ctx.fill();
}

/** The batter surface clip — call ctx.clip() after this path. */
export function batterPath(ctx: CanvasRenderingContext2D, b: TopBowl, rise: number) {
  const r = b.R * (0.86 + rise * 0.06);
  ctx.beginPath(); ctx.ellipse(b.cx, b.cy + b.R * b.k * (0.08 - rise * 0.05), r, r * b.k, 0, 0, Math.PI * 2);
}

export function drawTopBowlRim(ctx: CanvasRenderingContext2D, b: TopBowl) {
  const { cx, cy, R, k } = b;
  // inner wall shadow at the back
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, 0, Math.PI * 2); ctx.clip();
  const g = ctx.createLinearGradient(0, cy - R * k, 0, cy - R * k * 0.4);
  g.addColorStop(0, 'rgba(90,58,46,0.18)'); g.addColorStop(1, 'rgba(90,58,46,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R * k, R * 2, R * k);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, 0, Math.PI * 2); inkStroke(ctx, 18, palette.ink);
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, 0, Math.PI * 2); inkStroke(ctx, 12, palette.pinkLight);
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, Math.PI * 1.08, Math.PI * 1.4); inkStroke(ctx, 3, palette.white);
}

/** Progress arc hugging the rim. */
export function drawRimProgress(ctx: CanvasRenderingContext2D, b: TopBowl, p: number, color: string) {
  const { cx, cy, R, k } = b;
  const rr2 = R * 1.17;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(cx, cy + 6, rr2, rr2 * k, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90,58,46,0.12)'; ctx.lineWidth = 10; ctx.stroke();
  if (p > 0.002) {
    ctx.beginPath(); ctx.ellipse(cx, cy + 6, rr2, rr2 * k, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p));
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 12; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.stroke();
  }
  ctx.restore();
}

export interface TempoZones { lo: number; hi: number; danger: number; max: number }

/** Semicircular stir-speed dial with slow / good / too-fast zones. */
export function drawTempo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, speed: number, z: TempoZones, title: string, hint: string, hintColor: string) {
  const a = (v: number) => Math.PI + clamp(v / z.max) * Math.PI;
  ctx.save();
  ctx.translate(x, y);
  rr(ctx, -r - 22, -r - 22, (r + 22) * 2, r + 78, 26);
  ctx.fillStyle = palette.white; ctx.fill(); inkStroke(ctx, 3);
  ctx.lineCap = 'butt';
  const band = (from: number, to: number, c: string) => { ctx.beginPath(); ctx.arc(0, 0, r, a(from), a(to)); ctx.strokeStyle = c; ctx.lineWidth = 18; ctx.stroke(); };
  band(0, z.lo, palette.creamDeep);
  band(z.lo, z.hi, palette.green);
  band(z.hi, z.danger, palette.yellow);
  band(z.danger, z.max, palette.coral);
  ctx.beginPath(); ctx.arc(0, 0, r + 9, Math.PI, 0); inkStroke(ctx, 2.4);
  ctx.beginPath(); ctx.arc(0, 0, r - 9, Math.PI, 0); inkStroke(ctx, 2.4);
  // needle
  const na = a(speed);
  ctx.save(); ctx.rotate(na);
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(r - 4, 0);
  inkStroke(ctx, 6, palette.ink);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fillStyle = palette.pinkDeep; ctx.fill(); inkStroke(ctx, 2.6);
  label(ctx, title, 0, 22, 13, palette.inkSoft, 700);
  label(ctx, hint, 0, 44, 18, hintColor);
  ctx.restore();
}

/** Little horizontal meter (used for "toughness"). */
export function drawMeter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, v: number, title: string, color: string) {
  label(ctx, title, x + w / 2, y - 12, 13, palette.inkSoft, 700);
  rr(ctx, x, y, w, 14, 7); ctx.fillStyle = palette.creamDeep; ctx.fill();
  if (v > 0.01) { rr(ctx, x, y, Math.max(14, w * clamp(v)), 14, 7); ctx.fillStyle = color; ctx.fill(); }
  rr(ctx, x, y, w, 14, 7); inkStroke(ctx, 2.4);
}

/** Top-down counter: wooden planks + a strip of tiled backsplash. */
export function drawTopCounter(ctx: CanvasRenderingContext2D, W: number, H: number, s: number, par: number) {
  ctx.fillStyle = '#FBE7CF'; ctx.fillRect(0, 0, W, H);
  const pw = 150 * s;
  for (let i = -1, x = -((par * 20) % pw) - pw; x < W + pw; x += pw, i++) {
    ctx.fillStyle = i % 2 ? 'rgba(233,185,122,0.14)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, 0, pw, H);
    ctx.strokeStyle = 'rgba(201,139,76,0.3)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  const bh = H * 0.13;
  ctx.fillStyle = palette.mint; ctx.fillRect(0, 0, W, bh);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
  const th = 30 * s, tw = 60 * s;
  for (let y = 0, r = 0; y < bh; y += th, r++) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    for (let x = (r % 2) * tw / 2 - tw + par * 6; x < W; x += tw) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + th); ctx.stroke(); }
  }
  ctx.fillStyle = palette.white; ctx.fillRect(0, bh, W, 12 * s);
  ctx.beginPath(); ctx.moveTo(0, bh); ctx.lineTo(W, bh); ctx.moveTo(0, bh + 12 * s); ctx.lineTo(W, bh + 12 * s); inkStroke(ctx, 3);
  const g = ctx.createLinearGradient(0, bh + 12 * s, 0, bh + 60 * s);
  g.addColorStop(0, 'rgba(90,58,46,0.14)'); g.addColorStop(1, 'rgba(90,58,46,0)');
  ctx.fillStyle = g; ctx.fillRect(0, bh + 12 * s, W, 50 * s);
}

/** Small bowl-of-batter icon for result cards. Origin: bottom-centre. */
export function drawBatterIcon(ctx: CanvasRenderingContext2D) {
  const b: TopBowl = { cx: 0, cy: -48, R: 50, k: 0.62 };
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -36, 52, 34, 0, 0, Math.PI); ctx.lineTo(-52, -48); ctx.ellipse(0, -48, 52, 31, 0, Math.PI, 0); ctx.closePath(); }, palette.pink, { line: 3 });
  ctx.beginPath(); ctx.ellipse(b.cx, b.cy, 46, 27, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FBEBC4'; ctx.fill(); inkStroke(ctx, 3);
  ctx.strokeStyle = 'rgba(233,185,122,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(0, -48, 26, 14, 0, 0.3, Math.PI * 1.6); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -48, 12, 7, 0, 2, Math.PI * 2.6); ctx.stroke();
  face(ctx, 0, -20, 0.8, 'cheer', 0);
}
