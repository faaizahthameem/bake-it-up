import { palette } from '../../core/palette';
import { rr } from '../../core/canvas';
import { inkStroke } from '../../art/style';

/** Screen-space layout of the aisle, recomputed on resize. */
export interface AisleLayout {
  W: number; H: number;
  vpX: number; vpY: number;
  shelfTop: number;     // top of the crown sign band
  crownH: number;
  floorY: number;       // where shelving meets the floor
  boards: number[];     // y of each shelf board's top edge (items stand here)
  boardThick: number;
  rowH: number;
  itemScale: number;
  slotW: number;
  bayW: number;         // slots between uprights × slotW
  cartX: number; cartY: number; cartScale: number;
}

export const SLOTS_PER_BAY = 4;
const BAY_SIGNS = ['BAKING', 'PANTRY', 'SAUCES', 'DAIRY', 'SWEETS'];
const BAY_COLORS = [palette.mint, palette.pinkLight, palette.purple, palette.yellow, '#DDF1D0'];

export function computeLayout(W: number, H: number): AisleLayout {
  const shelfTop = Math.max(104, H * 0.15);
  const crownH = Math.max(26, H * 0.036);
  const floorY = H * 0.71;
  const kick = 16;
  const boardThick = Math.max(10, H * 0.013);
  const usable = floorY - kick - (shelfTop + crownH);
  const rowH = usable / 3;
  const boards = [0, 1, 2].map((i) => shelfTop + crownH + rowH * (i + 1) - boardThick);
  const itemScale = Math.max(0.5, Math.min(1.25, (rowH * 0.74) / 118));
  const slotW = 128 * itemScale;
  const cartScale = Math.max(0.55, Math.min((H * 0.3) / 260, (W * 0.26) / 300, 1.25));
  return {
    W, H, vpX: W / 2, vpY: H * 0.42, shelfTop, crownH, floorY, boards, boardThick, rowH,
    itemScale, slotW, bayW: slotW * SLOTS_PER_BAY,
    cartX: W / 2, cartY: H - 10, cartScale,
  };
}

let pegPattern: CanvasPattern | null = null;
function pegboard(ctx: CanvasRenderingContext2D) {
  if (pegPattern) return pegPattern;
  const c = document.createElement('canvas');
  c.width = c.height = 22;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(90,58,46,0.10)';
  g.beginPath(); g.arc(11, 11, 2, 0, Math.PI * 2); g.fill();
  pegPattern = ctx.createPattern(c, 'repeat');
  return pegPattern!;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Ceiling, wallpaper and hanging lamps (parallax layers). */
export function drawBackdrop(ctx: CanvasRenderingContext2D, L: AisleLayout, camX: number, t: number) {
  const { W } = L;
  // Wallpaper stripes, slow parallax
  ctx.fillStyle = palette.cream;
  ctx.fillRect(0, 0, W, L.shelfTop + 2);
  const sw = 46, off = mod(camX * 0.35, sw * 2);
  ctx.fillStyle = palette.pinkLight;
  for (let x = -off; x < W + sw; x += sw * 2) ctx.fillRect(x, 0, sw, L.shelfTop);
  // Soft scalloped trim
  ctx.fillStyle = palette.pink;
  ctx.fillRect(0, L.shelfTop - 14, W, 14);
  ctx.beginPath();
  const sc = 26, so = mod(camX * 0.35, sc);
  for (let x = -so - sc; x < W + sc; x += sc) ctx.arc(x + sc / 2, L.shelfTop - 14, sc / 2, Math.PI, 0);
  ctx.fill();

  // Pendant lamps
  const gap = 360, lo = mod(camX * 0.55, gap);
  for (let x = -lo - gap; x < W + gap; x += gap) {
    const lx = x + gap / 2;
    const sway = Math.sin(t * 1.3 + x * 0.01) * 0.03;
    ctx.save();
    ctx.translate(lx, 0);
    ctx.rotate(sway);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, L.shelfTop * 0.32); inkStroke(ctx, 2.4);
    const y = L.shelfTop * 0.32;
    const glow = ctx.createRadialGradient(0, y + 22, 4, 0, y + 22, 90);
    glow.addColorStop(0, 'rgba(255,231,160,0.55)');
    glow.addColorStop(1, 'rgba(255,231,160,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, y + 22, 90, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, y); ctx.lineTo(8, y); ctx.lineTo(26, y + 22); ctx.lineTo(-26, y + 22); ctx.closePath();
    ctx.fillStyle = palette.mintDeep; ctx.fill(); inkStroke(ctx, 2.6);
    ctx.beginPath(); ctx.arc(0, y + 23, 8, 0, Math.PI); ctx.fillStyle = palette.yellow; ctx.fill(); inkStroke(ctx, 2.2);
    ctx.restore();
  }
}

/** Perspective floor tiles that slide faster near the viewer. */
export function drawFloor(ctx: CanvasRenderingContext2D, L: AisleLayout, camX: number) {
  const { W, H, vpX, vpY, floorY } = L;
  ctx.fillStyle = palette.creamDeep;
  ctx.fillRect(0, floorY, W, H - floorY);
  const rows = 6;
  const tile = L.slotW * 0.75;
  const ys: number[] = [];
  for (let j = 0; j <= rows; j++) ys.push(floorY + (H - floorY) * Math.pow(j / rows, 1.45));
  const scaleAt = (y: number) => (y - vpY) / (floorY - vpY);
  const kStart = Math.floor((camX - W) / tile) - 2;
  const kEnd = Math.ceil((camX + 2 * W) / tile) + 2;
  ctx.fillStyle = palette.pinkLight;
  for (let j = 0; j < rows; j++) {
    const y0 = ys[j], y1 = ys[j + 1];
    const s0 = scaleAt(y0), s1 = scaleAt(y1);
    for (let k = kStart; k < kEnd; k++) {
      if ((k + j) % 2) continue;
      const xa = k * tile - camX, xb = xa + tile;
      const p0 = vpX + (xa - vpX) * s0, p1 = vpX + (xb - vpX) * s0;
      const p2 = vpX + (xb - vpX) * s1, p3 = vpX + (xa - vpX) * s1;
      if (Math.max(p0, p1, p2, p3) < 0 || Math.min(p0, p1, p2, p3) > W) continue;
      ctx.beginPath(); ctx.moveTo(p0, y0); ctx.lineTo(p1, y0); ctx.lineTo(p2, y1); ctx.lineTo(p3, y1); ctx.closePath();
      ctx.fill();
    }
  }
  // Shadow cast by the shelving onto the floor
  const g = ctx.createLinearGradient(0, floorY, 0, floorY + 40);
  g.addColorStop(0, 'rgba(90,58,46,0.22)');
  g.addColorStop(1, 'rgba(90,58,46,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, floorY, W, 40);
  // Soft vignette toward the bottom
  const v = ctx.createLinearGradient(0, H - 120, 0, H);
  v.addColorStop(0, 'rgba(255,248,236,0)');
  v.addColorStop(1, 'rgba(233,185,122,0.18)');
  ctx.fillStyle = v;
  ctx.fillRect(0, H - 120, W, 120);
}

/** Back panels, crown signs and the shelf boards. Items are drawn on top by the scene. */
export function drawShelfBack(ctx: CanvasRenderingContext2D, L: AisleLayout, camX: number) {
  const { W, shelfTop, crownH, floorY, bayW } = L;
  const top = shelfTop + crownH;
  const first = Math.floor((camX - bayW) / bayW);
  const last = Math.ceil((camX + W + bayW) / bayW);
  for (let b = first; b <= last; b++) {
    const x = b * bayW - camX;
    const color = BAY_COLORS[mod(b, BAY_COLORS.length)];
    ctx.fillStyle = color;
    ctx.fillRect(x, top, bayW + 1, floorY - top);
    ctx.save();
    ctx.translate(-mod(camX, 22), 0);
    ctx.fillStyle = pegboard(ctx);
    ctx.fillRect(x + mod(camX, 22), top, bayW + 1, floorY - top);
    ctx.restore();
  }
  // Shadows under each board (the shelf above casts onto the back panel)
  const rowTops = [top, ...L.boards.slice(0, 2).map((y) => y + L.boardThick)];
  for (const y of rowTops) {
    const g = ctx.createLinearGradient(0, y, 0, y + L.rowH * 0.45);
    g.addColorStop(0, 'rgba(90,58,46,0.20)');
    g.addColorStop(1, 'rgba(90,58,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, L.rowH * 0.45);
  }
  // Board top surfaces (visible below eye level)
  for (const by of L.boards) {
    if (by <= L.vpY) continue;
    const depth = (by - L.vpY) * 0.1;
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, by - depth, W, depth);
    ctx.fillStyle = 'rgba(90,58,46,0.06)';
    ctx.fillRect(0, by - depth, W, depth * 0.35);
  }
}

/** Shelf fronts, uprights and crown — drawn after items so items sit "on" boards. */
export function drawShelfFront(ctx: CanvasRenderingContext2D, L: AisleLayout, camX: number, priceIds: (slotX: number, row: number) => string | null) {
  const { W, shelfTop, crownH, floorY, bayW, vpX, vpY, boardThick } = L;
  // Board fronts
  for (let r = 0; r < L.boards.length; r++) {
    const by = L.boards[r];
    // underside visible above eye level
    if (by < vpY) {
      const depth = (vpY - by) * 0.06;
      ctx.fillStyle = 'rgba(90,58,46,0.18)';
      ctx.fillRect(0, by + boardThick, W, depth);
    }
    ctx.fillStyle = palette.white;
    ctx.fillRect(-4, by, W + 8, boardThick);
    ctx.fillStyle = palette.pinkDeep;
    ctx.fillRect(-4, by + boardThick - 3.5, W + 8, 3.5);
    ctx.beginPath(); ctx.rect(-4, by, W + 8, boardThick); inkStroke(ctx, 2.4);
    // price tags under each slot
    const s0 = Math.floor(camX / L.slotW) - 1;
    for (let s = s0; s < s0 + W / L.slotW + 3; s++) {
      const id = priceIds(s, r);
      if (!id) continue;
      const x = s * L.slotW + L.slotW / 2 - camX;
      const tw = 30 * L.itemScale, th = boardThick + 5;
      rr(ctx, x - tw / 2, by + 1, tw, th, 3);
      ctx.fillStyle = palette.yellow; ctx.fill(); inkStroke(ctx, 1.6);
      ctx.fillStyle = palette.ink;
      ctx.font = `800 ${Math.max(8, 9 * L.itemScale)}px Nunito, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(id, x, by + 1 + th / 2 + 0.5);
    }
  }

  // Uprights with perspective side faces
  const k = 0.07;
  const first = Math.floor((camX - bayW) / bayW);
  const last = Math.ceil((camX + W + bayW) / bayW);
  const uw = Math.max(10, 14 * L.itemScale);
  for (let b = first; b <= last; b++) {
    const x = b * bayW - camX;
    if (x < -60 || x > W + 60) continue;
    const edge = x < vpX ? x + uw / 2 : x - uw / 2;
    const yT = shelfTop + crownH, yB = floorY;
    const bx = edge + (vpX - edge) * k;
    ctx.beginPath();
    ctx.moveTo(edge, yT); ctx.lineTo(bx, yT + (vpY - yT) * k);
    ctx.lineTo(bx, yB + (vpY - yB) * k); ctx.lineTo(edge, yB);
    ctx.closePath();
    ctx.fillStyle = '#EADFD3'; ctx.fill(); inkStroke(ctx, 2.2);
    rr(ctx, x - uw / 2, yT - 2, uw, yB - yT + 4, 3);
    ctx.fillStyle = palette.white; ctx.fill(); inkStroke(ctx, 2.4);
  }

  // Crown sign band
  ctx.fillStyle = palette.white;
  ctx.fillRect(0, shelfTop, W, crownH);
  ctx.beginPath(); ctx.moveTo(0, shelfTop); ctx.lineTo(W, shelfTop); ctx.moveTo(0, shelfTop + crownH); ctx.lineTo(W, shelfTop + crownH);
  inkStroke(ctx, 2.6);
  ctx.font = `700 ${Math.round(crownH * 0.5)}px Fredoka, Nunito, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let b = first; b <= last; b++) {
    const x = b * bayW - camX + bayW / 2;
    if (x < -bayW || x > W + bayW) continue;
    const label = BAY_SIGNS[mod(b, BAY_SIGNS.length)];
    const w = ctx.measureText(label).width + 30;
    rr(ctx, x - w / 2, shelfTop + 4, w, crownH - 8, (crownH - 8) / 2);
    ctx.fillStyle = BAY_COLORS[mod(b, BAY_COLORS.length)]; ctx.fill(); inkStroke(ctx, 2);
    ctx.fillStyle = palette.ink;
    ctx.fillText(label, x, shelfTop + crownH / 2 + 1);
  }

  // Kick plate
  ctx.fillStyle = palette.pink;
  ctx.fillRect(0, floorY - 16, W, 16);
  ctx.beginPath(); ctx.moveTo(0, floorY - 16); ctx.lineTo(W, floorY - 16); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY);
  inkStroke(ctx, 2.4);
}

/** Big friendly chevrons at the screen edges that hint you can walk the aisle. */
export function drawEdgeArrows(ctx: CanvasRenderingContext2D, L: AisleLayout, left: number, right: number, t: number) {
  const y = (L.shelfTop + L.floorY) / 2;
  for (const [side, amt] of [[-1, left], [1, right]] as const) {
    const x = side < 0 ? 34 : L.W - 34;
    const a = 0.35 + amt * 0.65;
    const nudge = Math.sin(t * 4) * 3 * (0.4 + amt) * side;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x + nudge, y);
    ctx.beginPath(); ctx.arc(0, 0, 24 + amt * 4, 0, Math.PI * 2);
    ctx.fillStyle = amt > 0.1 ? palette.yellow : 'rgba(255,255,255,0.85)';
    ctx.fill(); inkStroke(ctx, 2.6);
    ctx.beginPath();
    ctx.moveTo(-5 * side, -9); ctx.lineTo(6 * side, 0); ctx.lineTo(-5 * side, 9);
    inkStroke(ctx, 4);
    ctx.restore();
  }
}
