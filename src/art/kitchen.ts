import { palette } from '../core/palette';
import { rr, poly } from '../core/canvas';
import { clamp } from '../core/math';
import { INGREDIENTS, type IngredientId } from '../data/ingredients';
import { shape, face, inkStroke, sparkle, label, type Mood } from './style';

// ================================================================== Bowl
/** Bowl geometry, origin = bottom-centre of the foot. */
export const BOWL = { rimY: -150, rx: 170, ry: 40, baseHalf: 72 };

export function drawBowlBack(ctx: CanvasRenderingContext2D) {
  const { rimY, rx, ry } = BOWL;
  ctx.beginPath(); ctx.ellipse(0, rimY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F6D3DD'; ctx.fill();
  // inner shadow toward the back wall of the bowl
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, rimY, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(90,58,46,0.10)';
  ctx.beginPath(); ctx.ellipse(0, rimY - ry * 0.55, rx * 1.05, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export interface BowlLayer { id: IngredientId; amount: number; seed: number }

/** Ingredients piled inside the bowl, clipped to the opening. */
export function drawBowlContents(ctx: CanvasRenderingContext2D, layers: BowlLayer[], t: number) {
  const { rimY, rx, ry } = BOWL;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, rimY, rx - 4, ry - 3, 0, 0, Math.PI * 2); ctx.clip();
  let stack = 0;
  for (const L of layers) {
    const k = L.id === 'eggs' ? 1 : clamp(L.amount / 175, 0, 1.6);
    const y = rimY + 16 - stack;
    const ox = Math.sin(L.seed * 9) * 26;
    switch (L.id) {
      case 'butter':
        shape(ctx, () => { ctx.beginPath(); ctx.roundRect(-46 + ox, y - 26, 92, 40, 14); }, palette.yellow, { shadeX: 20 + ox, line: 2.6 });
        ctx.strokeStyle = 'rgba(201,139,76,0.35)'; ctx.lineWidth = 2;
        for (const dx of [-22, 0, 22]) { ctx.beginPath(); ctx.moveTo(ox + dx - 6, y - 18); ctx.quadraticCurveTo(ox + dx, y - 10, ox + dx + 6, y - 18); ctx.stroke(); }
        stack += 6;
        break;
      case 'sugar':
      case 'flour': {
        const col = L.id === 'sugar' ? '#FFFFFF' : '#FFF6E6';
        const w = 40 + 90 * Math.min(k, 1.4), h = 10 + 22 * Math.min(k, 1.4);
        shape(ctx, () => { ctx.beginPath(); ctx.ellipse(ox * 0.6, y - h * 0.3, w, h, 0, Math.PI, 0); ctx.ellipse(ox * 0.6, y - h * 0.3, w, h * 0.35, 0, 0, Math.PI); }, col, { shadeX: ox * 0.6 + w * 0.3, line: 2.4 });
        if (L.id === 'sugar') {
          for (let i = 0; i < 6; i++) {
            const a = L.seed + i * 1.7;
            const tw = 0.5 + 0.5 * Math.sin(t * 4 + i * 2);
            sparkle(ctx, ox * 0.6 + Math.sin(a) * w * 0.6, y - h * 0.5 - Math.abs(Math.cos(a)) * h * 0.5, 2 + tw * 3, palette.pinkLight);
          }
        }
        stack += 4 + h * 0.25;
        break;
      }
      case 'eggs': {
        const ex = ox * 1.6, ey = y - 8;
        shape(ctx, () => { ctx.beginPath(); ctx.ellipse(ex, ey, 30, 14, 0.2, 0, Math.PI * 2); }, 'rgba(255,255,255,0.92)', { line: 2 });
        shape(ctx, () => { ctx.beginPath(); ctx.arc(ex + 2, ey - 2, 10, 0, Math.PI * 2); }, palette.yellowDeep, { hi: [ex - 3, ey - 8, 4, 5], line: 2.2 });
        stack += 2;
        break;
      }
      default: {
        const c = INGREDIENTS[L.id]?.custom;
        if (!c) break;
        const cx = ox * 0.5;
        if (c.kind === 'liquid') {
          const w = 34 + 60 * Math.min(k, 1.4);
          shape(ctx, () => { ctx.beginPath(); ctx.ellipse(cx, y - 6, w, 9 + 6 * Math.min(k, 1.4), 0, 0, Math.PI * 2); }, c.color, { hi: [cx - w * 0.5, y - 12, w * 0.4, 3], line: 2 });
          stack += 2;
        } else if (c.kind === 'chunks') {
          const n = 5 + Math.round(8 * Math.min(k, 1.4));
          for (let i = 0; i < n; i++) {
            const a = L.seed * 3 + i * 2.39;
            const px = cx + Math.cos(a) * (14 + (i * 7) % 46), py = y - 10 - Math.abs(Math.sin(a)) * 10;
            shape(ctx, () => { ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); }, c.color, { line: 1.8 });
          }
          stack += 3;
        } else {
          const w = 36 + 80 * Math.min(k, 1.4), h = 9 + 20 * Math.min(k, 1.4);
          shape(ctx, () => { ctx.beginPath(); ctx.ellipse(cx, y - h * 0.3, w, h, 0, Math.PI, 0); ctx.ellipse(cx, y - h * 0.3, w, h * 0.35, 0, 0, Math.PI); }, c.color, { shadeX: cx + w * 0.3, line: 2.4 });
          stack += 4 + h * 0.25;
        }
        break;
      }
    }
  }
  ctx.restore();
}

export function drawBowlFront(ctx: CanvasRenderingContext2D, mood: Mood, blink: number, glow: number) {
  const { rimY, rx, ry, baseHalf } = BOWL;
  const shell = () => {
    ctx.beginPath();
    ctx.moveTo(-rx, rimY);
    ctx.bezierCurveTo(-rx, rimY + 112, -baseHalf - 34, -14, -baseHalf, -12);
    ctx.lineTo(baseHalf, -12);
    ctx.bezierCurveTo(baseHalf + 34, -14, rx, rimY + 112, rx, rimY);
    ctx.ellipse(0, rimY, rx, ry, 0, 0, Math.PI, false);
    ctx.closePath();
  };
  if (glow > 0.01) {
    // glowing ring around the rim (never covers the contents)
    ctx.save(); ctx.globalAlpha = glow * 0.6;
    ctx.beginPath(); ctx.ellipse(0, rimY, rx + 8, ry + 6, 0, 0, Math.PI * 2);
    inkStroke(ctx, 18, palette.green);
    ctx.restore();
  }
  // foot
  shape(ctx, () => { ctx.beginPath(); ctx.roundRect(-baseHalf + 8, -16, (baseHalf - 8) * 2, 16, 7); }, palette.pinkDeep, { line: 3 });
  shape(ctx, shell, palette.pink, { shadeX: 60, shade: 'rgba(200,80,120,0.12)', hi: [-rx + 26, rimY + 24, 12, 60] });
  // band of dots
  ctx.save(); shell(); ctx.clip();
  ctx.fillStyle = palette.white;
  for (let i = -5; i <= 5; i++) {
    const x = i * 30, y = rimY + 48 + Math.abs(i) * 1.5;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // rim lip
  ctx.beginPath(); ctx.ellipse(0, rimY, rx, ry, 0, 0, Math.PI * 2);
  inkStroke(ctx, 13, palette.ink);
  ctx.beginPath(); ctx.ellipse(0, rimY, rx, ry, 0, 0, Math.PI * 2);
  inkStroke(ctx, 7, palette.pinkLight);
  ctx.beginPath(); ctx.ellipse(0, rimY, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.35);
  inkStroke(ctx, 2.5, palette.white);
  face(ctx, 0, rimY + 92, 1.3, mood, blink);
}

// ================================================================== Scale
export const SCALE_H = 88;

export function drawScale(ctx: CanvasRenderingContext2D, grams: number, target: number, tol: number, tare: number, showTarget: boolean) {
  // platform
  shape(ctx, () => poly(ctx, [-164, -70, -138, -SCALE_H, 138, -SCALE_H, 164, -70]), '#E3F7EF', { line: 3 });
  shape(ctx, () => rr(ctx, -174, -72, 348, 72, 20), palette.mint, { shadeX: 110, hi: [-160, -62, 8, 48] });
  // buttons
  shape(ctx, () => { ctx.beginPath(); ctx.arc(-128, -36, 12, 0, Math.PI * 2); }, palette.pinkDeep, { line: 2.6 });
  label(ctx, 'TARE', -128, -14, 9, palette.ink, 800);
  shape(ctx, () => { ctx.beginPath(); ctx.arc(128, -36, 12, 0, Math.PI * 2); }, palette.yellowDeep, { line: 2.6 });
  label(ctx, 'g', 128, -14, 10, palette.ink, 800);
  // LCD
  const inBand = showTarget && Math.abs(grams - target) <= tol;
  const over = showTarget && grams > target + tol;
  shape(ctx, () => rr(ctx, -84, -62, 168, 44, 12), over ? '#6B3A3A' : inBand ? '#2F5C47' : '#3E4A44', { line: 3 });
  ctx.font = '700 28px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = over ? '#FFC2B8' : inBand ? '#C6F0E2' : '#E8F5EE';
  if (tare > 0) {
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(tare * 30);
    ctx.fillText('TARE', 0, -39);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillText(`${Math.round(grams)}`, 40, -39);
    ctx.font = '700 16px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('g', 46, -36);
  }
  // target bar under LCD
  if (showTarget) {
    const W = 168, x0 = -84, max = target * 1.4;
    ctx.fillStyle = 'rgba(90,58,46,0.18)'; ctx.fillRect(x0, -12, W, 6);
    ctx.fillStyle = palette.greenDeep; ctx.fillRect(x0 + ((target - tol) / max) * W, -13, ((tol * 2) / max) * W, 8);
    ctx.fillStyle = over ? palette.coral : palette.pinkDeep; ctx.fillRect(x0, -11, clamp(grams / max) * W, 4);
  }
}

/** Big ring gauge that appears while measuring. */
export function drawPourGauge(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, grams: number, target: number, tol: number, name: string, a: number) {
  if (a < 0.01) return;
  const max = target * 1.4;
  const ang = (g: number) => -Math.PI / 2 + (clamp(g / max)) * Math.PI * 2;
  const over = grams > target + tol;
  const ok = Math.abs(grams - target) <= tol;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);
  ctx.scale(0.8 + 0.2 * a, 0.8 + 0.2 * a);
  ctx.beginPath(); ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
  ctx.fillStyle = palette.white; ctx.fill(); inkStroke(ctx, 3);
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.strokeStyle = palette.creamDeep; ctx.lineWidth = 12; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, ang(target - tol), ang(target + tol)); ctx.strokeStyle = palette.green; ctx.lineWidth = 16; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, ang(grams)); ctx.strokeStyle = over ? palette.coral : ok ? palette.greenDeep : palette.pinkDeep; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.stroke();
  label(ctx, `${Math.round(grams)}g`, 0, -4, r * 0.48, over ? palette.coralDeep : palette.ink);
  label(ctx, `${name} · ${target}g`, 0, r * 0.42, r * 0.22, palette.inkSoft, 700);
  ctx.restore();
}

// ================================================================== Eggs
const EGG = '#FFF0DA';

/** Single egg centred at (0, 0). */
export function drawEgg(ctx: CanvasRenderingContext2D, mood: Mood = 'happy', blink = 0) {
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 0, 21, 27, 0, 0, Math.PI * 2); }, EGG, { shadeX: 8, hi: [-14, -18, 5, 16], line: 2.8 });
  face(ctx, 0, 2, 0.85, mood, blink);
}

/** Half shell (side -1 left, +1 right), centred on the crack line. */
export function drawShellHalf(ctx: CanvasRenderingContext2D, side: -1 | 1) {
  const p = () => {
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.bezierCurveTo(side * 29, -27, side * 29, 26, 0, 27);
    // jagged crack edge back up the middle
    for (let i = 1; i < 5; i++) ctx.lineTo(i % 2 ? -side * 5 : side * 2, 27 - i * 10.8);
    ctx.closePath();
  };
  shape(ctx, p, EGG, { line: 2.6 });
}

/** Egg carton holding `n` (0–3) eggs, bottom-centre at origin. */
export function drawCarton(ctx: CanvasRenderingContext2D, n: number, t: number, blink: number) {
  const tall = n > 3; // a half-dozen needs a taller lid so the back row shows
  const lidTop = tall ? -116 : -96;
  shape(ctx, () => poly(ctx, [-56, -42, -50, lidTop, 50, lidTop, 56, -42]), palette.purple, { shadeX: 30, line: 2.8 });
  shape(ctx, () => rr(ctx, -34, lidTop + 8, 68, 20, 10), palette.white, { line: 2.4 });
  label(ctx, 'EGGS', 0, lidTop + 18.5, 13, palette.purpleDeep);
  // Half-dozen carton: front row fills first, then a back row peeking over it.
  const xs = [-34, 0, 34];
  const spots = [...xs.map((x) => [x, -46, 0.75] as const), ...[-38, -2, 34].map((x) => [x, -70, 0.64] as const)];
  const shown = spots.slice(0, Math.min(6, n));
  for (let i = shown.length - 1; i >= 0; i--) { // back row first so the front row overlaps it
    const [x, y, s] = shown[i];
    const bob = Math.sin(t * 3 + i) * 0.8;
    ctx.save(); ctx.translate(x, y + bob); ctx.scale(s, s);
    drawEgg(ctx, 'happy', i === 1 ? blink : 0);
    ctx.restore();
  }
  const tray = () => {
    ctx.beginPath();
    ctx.moveTo(-58, -36);
    for (let i = 0; i < 3; i++) { const x0 = -58 + i * 38.7; ctx.quadraticCurveTo(x0 + 19.3, -22, x0 + 38.7, -36); }
    ctx.lineTo(54, -4); ctx.quadraticCurveTo(53, 0, 49, 0); ctx.lineTo(-49, 0); ctx.quadraticCurveTo(-53, 0, -54, -4);
    ctx.closePath();
  };
  shape(ctx, tray, '#E9DDFB', { shadeX: 28, line: 2.8 });
}

// ================================================================== Kitchen backdrop
export interface KitchenLayout {
  W: number; H: number; s: number;
  counterBack: number; counterFront: number; vpX: number; vpY: number;
}

export function drawKitchen(ctx: CanvasRenderingContext2D, L: KitchenLayout, t: number, par: number) {
  const { W, H, s } = L;
  ctx.fillStyle = palette.cream; ctx.fillRect(0, 0, W, L.counterBack);
  // dotted wallpaper
  ctx.fillStyle = palette.pinkLight;
  const g = 34 * s;
  for (let y = g / 2, r = 0; y < L.counterBack; y += g, r++) {
    for (let x = (r % 2) * g / 2 + par * 4; x < W + g; x += g) { ctx.beginPath(); ctx.arc(x, y, 3.2 * s, 0, Math.PI * 2); ctx.fill(); }
  }
  // tiled backsplash
  const splash = L.counterBack - 150 * s;
  ctx.fillStyle = palette.mint; ctx.fillRect(0, splash, W, L.counterBack - splash);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
  const th = 30 * s, tw = 60 * s;
  for (let y = splash, r = 0; y < L.counterBack; y += th, r++) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    for (let x = (r % 2) * tw / 2 + par * 6 - tw; x < W; x += tw) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + th); ctx.stroke(); }
  }
  ctx.beginPath(); ctx.moveTo(0, splash); ctx.lineTo(W, splash); inkStroke(ctx, 3);

  // window (left)
  ctx.save();
  ctx.translate(par * 10, 0);
  const wx = W * 0.07, wy = H * 0.13, ww = Math.min(W * 0.24, 360 * s), wh = splash - wy - 24 * s;
  rr(ctx, wx, wy, ww, wh, 16 * s);
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, palette.purple); sky.addColorStop(1, palette.pinkLight);
  ctx.fillStyle = sky; ctx.fill();
  ctx.save(); rr(ctx, wx, wy, ww, wh, 16 * s); ctx.clip();
  ctx.fillStyle = palette.yellow;
  ctx.beginPath(); ctx.arc(wx + ww * 0.72, wy + wh * 0.32, 26 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = palette.white;
  for (let i = 0; i < 3; i++) {
    const cx = wx + ((t * 12 * s + i * ww * 0.45) % (ww + 120 * s)) - 60 * s, cy = wy + wh * (0.25 + i * 0.2);
    for (const [dx, dy, r] of [[0, 0, 16], [18, -6, 20], [38, 0, 15]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.fillStyle = palette.greenDeep;
  ctx.beginPath(); ctx.ellipse(wx + ww * 0.3, wy + wh + 10 * s, ww * 0.5, 34 * s, 0, Math.PI, 0); ctx.fill();
  ctx.restore();
  rr(ctx, wx, wy, ww, wh, 16 * s); inkStroke(ctx, 6, palette.white); rr(ctx, wx, wy, ww, wh, 16 * s); inkStroke(ctx, 3);
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
  inkStroke(ctx, 5, palette.white);
  // curtains
  for (const side of [-1, 1]) {
    const cx = side < 0 ? wx - 10 * s : wx + ww + 10 * s;
    const sway = Math.sin(t * 1.4 + side) * 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx - side * -4 * s, wy - 12 * s);
    ctx.lineTo(cx + side * -ww * 0.26, wy - 12 * s);
    ctx.quadraticCurveTo(cx + side * -ww * 0.08 + sway, wy + wh * 0.5, cx + side * -ww * 0.16 + sway, wy + wh + 10 * s);
    ctx.lineTo(cx + side * 14 * s, wy + wh + 10 * s);
    ctx.closePath();
    ctx.fillStyle = palette.pink; ctx.fill(); inkStroke(ctx, 3);
  }
  rr(ctx, wx - 30 * s, wy - 22 * s, ww + 60 * s, 14 * s, 7 * s);
  ctx.fillStyle = palette.pinkDeep; ctx.fill(); inkStroke(ctx, 3);
  ctx.restore();

  // shelf with jars (right)
  ctx.save();
  ctx.translate(par * 10, 0);
  const sx = W * 0.66, sy = H * 0.3, sw = W * 0.28;
  const jars: [string, string, number][] = [[palette.pink, palette.pinkDeep, 1], [palette.yellow, palette.yellowDeep, 0.8], [palette.purple, palette.purpleDeep, 1.1], [palette.mint, palette.mintDeep, 0.85]];
  jars.forEach(([c, lid, h], i) => {
    const jx = sx + sw * (0.12 + i * 0.2), jh = 64 * s * h, jw = 44 * s;
    shape(ctx, () => rr(ctx, jx - jw / 2, sy - jh, jw, jh, 12 * s), c, { shadeX: jx + 6 * s, hi: [jx - jw / 2 + 6 * s, sy - jh + 10 * s, 5 * s, jh * 0.5] });
    shape(ctx, () => rr(ctx, jx - jw / 2 - 3 * s, sy - jh - 10 * s, jw + 6 * s, 12 * s, 5 * s), lid, {});
    face(ctx, jx, sy - jh * 0.42, 0.7 * s, 'happy', 0);
  });
  // plant
  const px = sx + sw * 0.92;
  for (const [a, l] of [[-0.6, 50], [0, 62], [0.6, 48], [-0.25, 40], [0.3, 44]]) {
    ctx.save(); ctx.translate(px, sy - 36 * s); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, -l * s / 2, 10 * s, l * s / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.greenDeep; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.restore();
  }
  shape(ctx, () => poly(ctx, [px - 24 * s, sy - 40 * s, px + 24 * s, sy - 40 * s, px + 18 * s, sy, px - 18 * s, sy]), palette.crust, { shadeX: px + 6 * s });
  shape(ctx, () => rr(ctx, sx - 10 * s, sy, sw + 20 * s, 14 * s, 5 * s), palette.crustDeep, { line: 3 });
  ctx.restore();
}

export function drawCounter(ctx: CanvasRenderingContext2D, L: KitchenLayout) {
  const { W, H, vpX, vpY, counterBack: yb, counterFront: yf, s } = L;
  // top surface with planks converging to the vanishing point
  ctx.fillStyle = '#FBE7CF';
  ctx.fillRect(0, yb, W, yf - yb);
  ctx.strokeStyle = 'rgba(201,139,76,0.28)'; ctx.lineWidth = 2;
  const k = (yf - vpY) / (yb - vpY);
  for (let i = -10; i <= 10; i++) {
    const xb = vpX + i * 110 * s;
    ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(vpX + (xb - vpX) * k, yf); ctx.stroke();
  }
  const sh = ctx.createLinearGradient(0, yb, 0, yb + 40 * s);
  sh.addColorStop(0, 'rgba(90,58,46,0.16)'); sh.addColorStop(1, 'rgba(90,58,46,0)');
  ctx.fillStyle = sh; ctx.fillRect(0, yb, W, 40 * s);
  ctx.beginPath(); ctx.moveTo(0, yb); ctx.lineTo(W, yb); inkStroke(ctx, 3);
  // front lip
  const lip = 16 * s;
  ctx.fillStyle = palette.white; ctx.fillRect(0, yf, W, lip);
  ctx.beginPath(); ctx.rect(-4, yf, W + 8, lip); inkStroke(ctx, 3);
  // cabinets
  const top = yf + lip;
  ctx.fillStyle = palette.pink; ctx.fillRect(0, top, W, H - top);
  const n = Math.max(3, Math.round(W / (300 * s)));
  const dw = W / n;
  for (let i = 0; i < n; i++) {
    const x = i * dw + 10 * s;
    rr(ctx, x, top + 12 * s, dw - 20 * s, H - top, 16 * s);
    ctx.fillStyle = palette.pinkLight; ctx.fill(); inkStroke(ctx, 3);
    rr(ctx, x + dw / 2 - 40 * s, top + 26 * s, 60 * s, 12 * s, 6 * s);
    ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2.4);
  }
  ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); inkStroke(ctx, 3);
}

/** Small green tick badge for finished items. */
export function drawCheckBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r = 13) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = palette.greenDeep; ctx.fill(); inkStroke(ctx, 2.6);
  ctx.beginPath(); ctx.moveTo(x - r * 0.42, y); ctx.lineTo(x - r * 0.1, y + r * 0.32); ctx.lineTo(x + r * 0.45, y - r * 0.35);
  inkStroke(ctx, 3, palette.white);
}

/** Empty plate left behind when the butter goes in. */
export function drawPlate(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -4, 52, 8, 0, 0, Math.PI * 2); }, palette.mint, { line: 2.6 });
}
