import { palette } from '../core/palette';
import { rr } from '../core/canvas';
import { shape, face, inkStroke, sparkle } from './style';
import { drawStrawberry, drawCookie, drawDonut } from './props';

/**
 * Decorating-stage art. Everything is drawn in "cake units": the cake's
 * radius is 100, origin = bottom-centre of the cake where it meets the stand.
 */
export const CAKE = { R: 100, H: 74, ry: 30 };

export type ToppingId =
  | 'strawberry' | 'cherry' | 'blueberry' | 'macaron' | 'candle' | 'flower'
  | 'heart' | 'star' | 'choc' | 'leaf' | 'cookie' | 'donut';

export interface ToppingArt { name: string; h: number; draw: (ctx: CanvasRenderingContext2D, t: number) => void }

const berry = '#7C78D6';

export const TOPPINGS: Record<ToppingId, ToppingArt> = {
  strawberry: { name: 'Strawberry', h: 34, draw: (ctx) => { ctx.scale(0.52, 0.52); drawStrawberry(ctx); } },
  cherry: {
    name: 'Cherry', h: 36, draw: (ctx) => {
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(2, -32, 9, -36); inkStroke(ctx, 2.4, palette.ink);
      shape(ctx, () => { ctx.beginPath(); ctx.ellipse(13, -36, 7, 3.5, -0.5, 0, Math.PI * 2); }, palette.greenDeep, { line: 2 });
      shape(ctx, () => { ctx.beginPath(); ctx.arc(0, -11, 11, 0, Math.PI * 2); }, palette.coral, { shadeX: 3, shade: 'rgba(170,40,40,0.18)', hi: [-7, -18, 3.5, 7], line: 2.4 });
    },
  },
  blueberry: {
    name: 'Blueberry', h: 18, draw: (ctx) => {
      shape(ctx, () => { ctx.beginPath(); ctx.arc(0, -8, 8.5, 0, Math.PI * 2); }, berry, { shadeX: 2, hi: [-5, -13, 2.5, 4], line: 2.2 });
      ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(0, -12); ctx.lineTo(3, -14); inkStroke(ctx, 1.6);
    },
  },
  macaron: {
    name: 'Macaron', h: 30, draw: (ctx) => {
      shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -8, 19, 8, 0, 0, Math.PI * 2); }, palette.pink, { line: 2.4 });
      shape(ctx, () => rr(ctx, -17, -17, 34, 6, 3), palette.cream, { line: 2 });
      shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -21, 19, 9, 0, 0, Math.PI * 2); }, palette.pink, { hi: [-12, -27, 8, 3], line: 2.4 });
      face(ctx, 0, -8, 0.42, 'happy', 0);
    },
  },
  candle: {
    name: 'Candle', h: 62, draw: (ctx, t) => {
      shape(ctx, () => rr(ctx, -5, -46, 10, 46, 3), palette.purple, { line: 2.2 });
      ctx.save(); ctx.beginPath(); ctx.rect(-5, -46, 10, 46); ctx.clip();
      ctx.strokeStyle = palette.white; ctx.lineWidth = 3;
      for (let y = -50; y < 4; y += 9) { ctx.beginPath(); ctx.moveTo(-6, y); ctx.lineTo(6, y + 6); ctx.stroke(); }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, -50); inkStroke(ctx, 1.6);
      const f = 1 + Math.sin(t * 11) * 0.1 + Math.sin(t * 17) * 0.05;
      ctx.save(); ctx.translate(0, -50); ctx.scale(f, 1 / f);
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.bezierCurveTo(7, -4, 6, 2, 0, 2); ctx.bezierCurveTo(-6, 2, -7, -4, 0, -14);
      ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 1.8);
      ctx.beginPath(); ctx.ellipse(0, -3, 2.4, 4, 0, 0, Math.PI * 2); ctx.fillStyle = palette.white; ctx.fill();
      ctx.restore();
    },
  },
  flower: {
    name: 'Sugar flower', h: 28, draw: (ctx) => {
      ctx.translate(0, -14);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        shape(ctx, () => { ctx.beginPath(); ctx.ellipse(Math.cos(a) * 8, Math.sin(a) * 8, 7, 5.5, a, 0, Math.PI * 2); }, palette.purple, { line: 2 });
      }
      shape(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); }, palette.yellowDeep, { line: 2 });
    },
  },
  heart: {
    name: 'Candy heart', h: 24, draw: (ctx) => {
      const p = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-18, -10, -12, -26, 0, -17); ctx.bezierCurveTo(12, -26, 18, -10, 0, 0); ctx.closePath(); };
      shape(ctx, p, palette.pinkDeep, { shadeX: 4, hi: [-10, -20, 3, 6], line: 2.4 });
    },
  },
  star: {
    name: 'Star cookie', h: 30, draw: (ctx) => {
      shape(ctx, () => {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 6.5 : 15, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          ctx.lineTo(Math.cos(a) * r, -15 + Math.sin(a) * r);
        }
        ctx.closePath();
      }, palette.yellow, { shadeX: 4, line: 2.4 });
      face(ctx, 0, -14, 0.35, 'happy', 0);
    },
  },
  choc: {
    name: 'Chocolate', h: 26, draw: (ctx) => {
      shape(ctx, () => rr(ctx, -13, -26, 26, 26, 4), '#8A5A44', { shadeX: 5, line: 2.4 });
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -2); ctx.moveTo(-11, -13); ctx.lineTo(11, -13); ctx.stroke();
    },
  },
  leaf: {
    name: 'Mint leaf', h: 22, draw: (ctx) => {
      shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -10, 7, 12, 0.6, 0, Math.PI * 2); }, palette.greenDeep, { line: 2.2 });
      ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(5, -17); inkStroke(ctx, 1.4, 'rgba(255,255,255,0.6)');
    },
  },
  cookie: { name: 'Mini cookie', h: 28, draw: (ctx) => { ctx.scale(0.42, 0.42); drawCookie(ctx); } },
  donut: { name: 'Mini donut', h: 26, draw: (ctx) => { ctx.scale(0.42, 0.42); drawDonut(ctx); } },
};

export type SprinkleType = 'rainbow' | 'dots' | 'hearts' | 'stars' | 'pearls';
export const SPRINKLE_COLORS = [palette.pinkDeep, palette.mintDeep, palette.yellowDeep, palette.purpleDeep, palette.greenDeep, palette.coral];

export interface Sprinkle { u: number; v: number; rot: number; c: number; born: number }
export type Deco =
  | { kind: 'topping'; id: ToppingId; u: number; v: number; rot: number; scale: number; born: number }
  | { kind: 'pipe'; color: string; size: number; pts: number[] }
  | { kind: 'sprinkles'; type: SprinkleType; items: Sprinkle[] };

export interface Frosting { color: string | null; style: 'full' | 'drip' }

export interface CakeState { crust: string; frosting: Frosting; frostAnim: number; decos: Deco[] }

/** Inside the decoratable cake surface? (cake units) */
export function onCake(u: number, v: number) {
  const { R, H, ry } = CAKE;
  if ((u / R) ** 2 + ((v + H) / ry) ** 2 <= 1) return true;
  if (Math.abs(u) <= R && v >= -H && v <= 0) return true;
  return v > 0 && (u / R) ** 2 + (v / ry) ** 2 <= 1;
}

const SPONGE = '#F7DDA8';

function sidePath(ctx: CanvasRenderingContext2D) {
  const { R, H, ry } = CAKE;
  ctx.beginPath();
  ctx.moveTo(-R, -H);
  ctx.lineTo(-R, 0);
  ctx.ellipse(0, 0, R, ry, 0, Math.PI, 0, true);
  ctx.lineTo(R, -H);
  ctx.closePath();
}
function topPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.ellipse(0, -CAKE.H, CAKE.R, CAKE.ry, 0, 0, Math.PI * 2);
}

function lighten(hex: string, amt: number) {
  const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${n.map((v) => Math.round(v + (255 - v) * amt)).join(',')})`;
}

export function drawStand(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 58, 66, 14, 0, 0, Math.PI * 2); }, palette.mintDeep, { line: 3 });
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-16, 14); ctx.lineTo(16, 14); ctx.lineTo(24, 56); ctx.lineTo(-24, 56); ctx.closePath(); }, palette.mint, { shadeX: 6, line: 3 });
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 8, 136, 30, 0, 0, Math.PI * 2); }, palette.mintDeep, { line: 3 });
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 3, 136, 30, 0, 0, Math.PI * 2); }, palette.mint, { hi: [-110, -8, 60, 4], line: 3 });
}

export function drawCake(ctx: CanvasRenderingContext2D, s: CakeState, t: number) {
  const { R, H, ry } = CAKE;
  const f = s.frosting;
  const coatSide = f.color && f.style === 'full';
  const wipe = s.frostAnim; // 0..1 sweeps the new coat down the cake

  // --- side ---
  shape(ctx, () => sidePath(ctx), SPONGE, { shadeX: 55, shade: 'rgba(201,139,76,0.16)', hi: [-92, -66, 8, 56] });
  if (!coatSide) {
    // Victoria-sponge filling: cream + jam between the two layers
    ctx.save(); sidePath(ctx); ctx.clip();
    ctx.fillStyle = palette.white; ctx.fillRect(-R - 2, -H / 2 - 5, R * 2 + 4, 8);
    ctx.fillStyle = palette.coral; ctx.fillRect(-R - 2, -H / 2 + 2, R * 2 + 4, 3.5);
    ctx.strokeStyle = 'rgba(201,139,76,0.35)'; ctx.lineWidth = 2;
    for (const y of [-H + 6, -4]) { ctx.beginPath(); ctx.ellipse(0, y, R, ry, 0, 0.1, Math.PI - 0.1); ctx.stroke(); }
    ctx.restore();
    sidePath(ctx); inkStroke(ctx, 3);
  }
  if (coatSide) {
    ctx.save(); sidePath(ctx); ctx.clip();
    ctx.fillStyle = f.color!; ctx.fillRect(-R - 4, -H - ry, R * 2 + 8, (H + ry * 2) * wipe + 2);
    ctx.fillStyle = 'rgba(90,58,46,0.10)'; ctx.fillRect(R * 0.55, -H - ry, R, H + ry * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.roundRect(-R + 8, -H + 6, 7, H - 10, 3.5); ctx.fill();
    ctx.restore();
    sidePath(ctx); inkStroke(ctx, 3);
  }

  // --- top ---
  topPath(ctx);
  ctx.fillStyle = f.color ? lighten(f.color, 0.18) : s.crust;
  ctx.fill();
  if (!f.color) {
    ctx.save(); topPath(ctx); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(Math.sin(i * 7.1) * 80, -H + Math.cos(i * 3.3) * 22, 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  topPath(ctx); inkStroke(ctx, 3);

  // --- drips (both styles get a soft drip edge on the front rim) ---
  if (f.color) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-R, -H);
    const n = 11;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI;
      const x = Math.cos(a) * R, y = -H + Math.sin(a) * ry;
      const len = f.style === 'drip' ? (8 + ((i * 37) % 5) * 7) * wipe : 5;
      if (i === 0) ctx.lineTo(x, y);
      else {
        const pa = Math.PI - ((i - 0.5) / n) * Math.PI;
        const px = Math.cos(pa) * R, py = -H + Math.sin(pa) * ry;
        ctx.quadraticCurveTo(px, py + len * 2, x, y);
      }
    }
    ctx.ellipse(0, -H, R, ry, 0, 0, Math.PI, false); // back along the front rim → just the drip band
    ctx.closePath();
    ctx.fillStyle = f.color; ctx.fill(); inkStroke(ctx, 2.6);
    ctx.restore();
    // shine on top
    ctx.beginPath(); ctx.ellipse(-36, -H - 12, 26, 5, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  }

  // --- decorations ---
  const tops: Extract<Deco, { kind: 'topping' }>[] = [];
  for (const d of s.decos) {
    if (d.kind === 'pipe') drawPipe(ctx, d);
    else if (d.kind === 'sprinkles') for (const sp of d.items) drawSprinkle(ctx, d.type, sp, t);
    else tops.push(d);
  }
  tops.sort((a, b) => a.v - b.v);
  for (const d of tops) drawToppingAt(ctx, d.id, d.u, d.v, d.rot, d.scale * popIn(t - d.born), t);
}

function popIn(age: number) {
  if (age >= 0.35) return 1;
  const k = Math.max(0, age / 0.35);
  return 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
}

export function drawToppingAt(ctx: CanvasRenderingContext2D, id: ToppingId, u: number, v: number, rot: number, scale: number, t: number) {
  ctx.save(); ctx.translate(u, v); ctx.rotate(rot); ctx.scale(scale, scale);
  TOPPINGS[id].draw(ctx, t);
  ctx.restore();
}

function drawPipe(ctx: CanvasRenderingContext2D, d: Extract<Deco, { kind: 'pipe' }>) {
  const p = d.pts;
  if (p.length < 2) return;
  const path = () => {
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    if (p.length === 2) ctx.lineTo(p[0] + 0.01, p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  };
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = palette.ink; ctx.lineWidth = d.size + 3.5; ctx.stroke();
  path(); ctx.strokeStyle = d.color; ctx.lineWidth = d.size; ctx.stroke();
  // piped-bead texture
  path(); ctx.setLineDash([0.1, d.size * 0.9]); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = d.size * 0.35; ctx.stroke();
  ctx.restore();
}

function drawSprinkle(ctx: CanvasRenderingContext2D, type: SprinkleType, sp: Sprinkle, t: number) {
  const age = t - sp.born;
  const drop = age < 0.25 ? (1 - age / 0.25) * -14 : 0;
  ctx.save(); ctx.translate(sp.u, sp.v + drop); ctx.rotate(sp.rot);
  const c = SPRINKLE_COLORS[sp.c % SPRINKLE_COLORS.length];
  switch (type) {
    case 'rainbow':
      ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(-3.5, -1.3, 7, 2.6, 1.3); ctx.fill();
      break;
    case 'dots':
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'hearts':
      ctx.fillStyle = sp.c % 2 ? palette.pinkDeep : palette.coral;
      ctx.beginPath(); ctx.moveTo(0, 2.4); ctx.bezierCurveTo(-4.5, -1, -2.5, -4.5, 0, -2); ctx.bezierCurveTo(2.5, -4.5, 4.5, -1, 0, 2.4); ctx.fill();
      break;
    case 'stars':
      sparkle(ctx, 0, 0, 4, sp.c % 2 ? palette.yellowDeep : palette.white);
      break;
    case 'pearls':
      ctx.fillStyle = sp.c % 3 ? '#FFFFFF' : palette.yellowDeep;
      ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,46,0.4)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(-0.8, -0.9, 0.8, 0, Math.PI * 2); ctx.fill();
      break;
  }
  ctx.restore();
}

/** Studio backdrop: stripes, swaying bunting, spotlight, counter. */
export function drawStudio(ctx: CanvasRenderingContext2D, W: number, H: number, counterY: number, t: number, s: number) {
  ctx.fillStyle = palette.cream; ctx.fillRect(0, 0, W, H);
  const sw = 54 * s;
  ctx.fillStyle = palette.pinkLight;
  for (let x = 0; x < W; x += sw * 2) ctx.fillRect(x, 0, sw, counterY);
  const g = ctx.createRadialGradient(W / 2, counterY - 120 * s, 20, W / 2, counterY - 120 * s, Math.max(W, H) * 0.45);
  g.addColorStop(0, 'rgba(255,248,236,0.95)'); g.addColorStop(1, 'rgba(255,248,236,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, counterY);
  // bunting
  const by = 118 * s;
  ctx.beginPath(); ctx.moveTo(0, by);
  ctx.quadraticCurveTo(W / 2, by + 50 * s, W, by); inkStroke(ctx, 2.4);
  const cols = [palette.pink, palette.mint, palette.yellow, palette.purple, palette.green];
  const n = Math.ceil(W / (70 * s));
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W;
    const k = x / W;
    const y = by + (1 - (2 * k - 1) ** 2) * 25 * s;
    const sway = Math.sin(t * 1.6 + i) * 0.08;
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.beginPath(); ctx.moveTo(-18 * s, 0); ctx.lineTo(18 * s, 0); ctx.lineTo(0, 34 * s); ctx.closePath();
    ctx.fillStyle = cols[i % cols.length]; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.restore();
  }
  // counter
  ctx.fillStyle = '#FBE7CF'; ctx.fillRect(0, counterY, W, H - counterY);
  ctx.beginPath(); ctx.moveTo(0, counterY); ctx.lineTo(W, counterY); inkStroke(ctx, 3);
  ctx.strokeStyle = 'rgba(201,139,76,0.25)'; ctx.lineWidth = 2;
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath(); ctx.moveTo(W / 2 + i * 120 * s, counterY); ctx.lineTo(W / 2 + i * 220 * s, H); ctx.stroke();
  }
  // twinkles
  for (let i = 0; i < 7; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
    sparkle(ctx, W * (0.12 + i * 0.13), counterY * (0.35 + ((i * 37) % 5) * 0.09), (4 + tw * 5) * s, i % 2 ? palette.white : palette.yellow);
  }
}
