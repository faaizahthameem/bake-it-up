import { palette } from '../core/palette';
import { rr } from '../core/canvas';
import { shape, face, inkStroke, sparkle } from './style';
import { drawStrawberry, drawCookie, drawDonut } from './props';
import { isPastryPan, type PanType, type PastryShape } from '../data/recipes';
import { drawPastry } from './pastry';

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

export interface CakeState {
  crust: string; frosting: Frosting; frostAnim: number; decos: Deco[];
  /** Round layer cake (default), one big cupcake, or one big cookie. */
  pan?: PanType;
  /** Sponge colour (tinted by the recipe, e.g. chocolate). */
  sponge?: string;
  /** Visible mix-ins (chocolate chips, berries). */
  speckles?: string[];
}

/** Cupcake geometry in cake units: liner from v=0 up to v=-H, dome above it. */
const CUP = { botR: 74, domeR: 108, domeH: 46 };
/** Big cookie in cake units: a thick disc whose top centre is at (0, -top). */
const COOKIE = { rx: 126, ry: 64, top: 40, edge: 15 };

/** Big loaf in cake units: a long block from v=0 up to v=-H, with a domed top. */
const LOAF = { w: 118, h: 82, dome: 40 };
/** Big pastry: centred at (0, -PASTRY.y), roughly PASTRY.rx × PASTRY.ry. */
const PASTRY = { y: 40, rx: 138, ry: 70, scale: 2.3 };

/** Inside the decoratable cake surface? (cake units) */
export function onCake(u: number, v: number, pan: PanType = 'round') {
  const { R, H, ry } = CAKE;
  if (pan === 'loaf') {
    if (Math.abs(u) > LOAF.w) return false;
    if (v <= 0 && v >= -LOAF.h) return true;
    return v < -LOAF.h && (u / LOAF.w) ** 2 + ((v + LOAF.h) / LOAF.dome) ** 2 <= 1;
  }
  if (isPastryPan(pan)) return (u / PASTRY.rx) ** 2 + ((v + PASTRY.y) / PASTRY.ry) ** 2 <= 1;
  if (pan === 'sheet') return (u / COOKIE.rx) ** 2 + ((v + COOKIE.top) / COOKIE.ry) ** 2 <= 1
    || (Math.abs(u) <= COOKIE.rx && v >= -COOKIE.top && v <= -COOKIE.top + COOKIE.edge + 6);
  if (pan === 'muffin') {
    if (v <= -H + 6) return (u / CUP.domeR) ** 2 + ((v + H) / CUP.domeH) ** 2 <= 1;
    const k = (v + H) / H; // 0 at the rim → 1 at the base
    return v <= 4 && Math.abs(u) <= R + (CUP.botR - R) * k;
  }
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
  if (s.pan === 'muffin') { drawBigCupcake(ctx, s, t); return; }
  if (s.pan === 'sheet') { drawBigCookie(ctx, s, t); return; }
  if (s.pan === 'loaf') { drawBigLoaf(ctx, s, t); return; }
  if (isPastryPan(s.pan)) { drawBigPastry(ctx, s.pan, s, t); return; }
  const { R, H, ry } = CAKE;
  const f = s.frosting;
  const coatSide = f.color && f.style === 'full';
  const wipe = s.frostAnim; // 0..1 sweeps the new coat down the cake

  // --- side ---
  shape(ctx, () => sidePath(ctx), s.sponge ?? SPONGE, { shadeX: 55, shade: 'rgba(201,139,76,0.16)', hi: [-92, -66, 8, 56] });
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
    speckle(ctx, s.speckles, 0, -H, 82, 22);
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

  drawDecos(ctx, s, t);
}

function drawDecos(ctx: CanvasRenderingContext2D, s: CakeState, t: number) {
  const tops: Extract<Deco, { kind: 'topping' }>[] = [];
  for (const d of s.decos) {
    if (d.kind === 'pipe') drawPipe(ctx, d);
    else if (d.kind === 'sprinkles') for (const sp of d.items) drawSprinkle(ctx, d.type, sp, t);
    else tops.push(d);
  }
  tops.sort((a, b) => a.v - b.v);
  for (const d of tops) drawToppingAt(ctx, d.id, d.u, d.v, d.rot, d.scale * popIn(t - d.born), t);
}

/** Chips/berries dotted over an area centred at (x, y). */
function speckle(ctx: CanvasRenderingContext2D, colors: string[] | undefined, x: number, y: number, w: number, h: number) {
  if (!colors?.length) return;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39, r = 0.2 + ((i * 0.41) % 0.75);
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * w * r, y + Math.sin(a) * h * r, 4.2, 3.2, a, 0, Math.PI * 2);
    ctx.fillStyle = colors[i % colors.length]; ctx.fill(); inkStroke(ctx, 1.4);
  }
}

/** One big cookie — iced all over or drizzled, then decorated like the cake. */
function drawBigCookie(ctx: CanvasRenderingContext2D, s: CakeState, t: number) {
  const { rx, ry, top, edge } = COOKIE;
  const y = -top;
  const f = s.frosting;
  // a slightly wobbly round edge so it reads as a homemade cookie
  const blob = (cy: number, k = 1) => {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const w = 1 + Math.sin(a * 6) * 0.012 + Math.cos(a * 4 + 0.5) * 0.01;
      const px = Math.cos(a) * rx * w * k, py = cy + Math.sin(a) * ry * w * k;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  shape(ctx, () => blob(y + edge), blend(s.crust, '#5A3A2E', 0.25), { line: 3 }); // underside / edge
  shape(ctx, () => blob(y), s.crust, { shadeX: 60, hi: [-90, y - 34, 40, 6] });
  ctx.save(); blob(y); ctx.clip();
  ctx.strokeStyle = 'rgba(90,58,46,0.2)'; ctx.lineWidth = 2.2; // baked cracks
  for (const [x0, y0, x1, y1] of [[-70, -8, -20, 6], [10, -22, 60, -6], [-30, 18, 30, 26]]) {
    ctx.beginPath(); ctx.moveTo(x0, y + y0); ctx.quadraticCurveTo((x0 + x1) / 2, y + y0 - 8, x1, y + y1); ctx.stroke();
  }
  if (!f.color || f.style === 'drip') speckle(ctx, s.speckles, 0, y, 100, 40);
  ctx.restore();
  blob(y); inkStroke(ctx, 3);

  if (f.color) {
    if (f.style === 'full') {
      // smooth royal icing flooded inside the rim
      shape(ctx, () => blob(y - 2, 0.86 * Math.max(0.05, s.frostAnim)), f.color, { hi: [-70, y - 30, 46, 6], line: 2.6 });
    } else {
      // zig-zag drizzle across the cookie
      ctx.save(); blob(y); ctx.clip();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const path = () => {
        ctx.beginPath();
        const n = 9, k = s.frostAnim;
        for (let i = 0; i <= n * k; i++) ctx.lineTo(-rx + (i / n) * rx * 2, y + (i % 2 ? -ry * 0.75 : ry * 0.75));
      };
      path(); ctx.strokeStyle = palette.ink; ctx.lineWidth = 12; ctx.stroke();
      path(); ctx.strokeStyle = f.color; ctx.lineWidth = 8; ctx.stroke();
      ctx.restore();
    }
  }
  drawDecos(ctx, s, t);
}

/** A loaf cake on a board: plain with a split top, thick icing, or lemon-drizzle style. */
function drawBigLoaf(ctx: CanvasRenderingContext2D, s: CakeState, t: number) {
  const { w, h, dome } = LOAF;
  const f = s.frosting;
  // wooden board
  shape(ctx, () => rr(ctx, -w - 26, -4, (w + 26) * 2, 18, 9), '#E9B97A', { shadeX: 80, line: 3 });
  // front face (sponge with a darker baked edge)
  const front = () => rr(ctx, -w, -h, w * 2, h, 14);
  shape(ctx, front, s.sponge ?? SPONGE, { shadeX: 70, shade: 'rgba(201,139,76,0.16)', hi: [-w + 10, -h + 10, 8, h - 22] });
  ctx.save(); front(); ctx.clip();
  ctx.strokeStyle = blend(s.crust, '#5A3A2E', 0.15); ctx.lineWidth = 7; front(); ctx.stroke();
  speckle(ctx, s.speckles, 0, -h / 2, w * 0.8, h * 0.3);
  ctx.restore();
  front(); inkStroke(ctx, 3);
  // domed crust on top
  const top = () => { ctx.beginPath(); ctx.moveTo(-w, -h + 4); ctx.bezierCurveTo(-w - 4, -h - dome * 1.25, w + 4, -h - dome * 1.25, w, -h + 4); ctx.closePath(); };
  shape(ctx, top, s.crust, { shadeX: 60, hi: [-w + 30, -h - dome * 0.8, 70, 5] });
  if (!f.color) { // the baked split: a jagged pale crack along the top
    const y0 = -h - dome * 0.62, n = 9, x0 = -w * 0.55, x1 = w * 0.55;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) ctx.lineTo(lerpN(x0, x1, i / n), y0 - (i % 2 ? 6 : 2) * Math.sin((i / n) * Math.PI));
    for (let i = n; i >= 0; i--) ctx.lineTo(lerpN(x0, x1, i / n), y0 + (i % 2 ? 3 : 7) * Math.sin((i / n) * Math.PI));
    ctx.closePath();
    ctx.fillStyle = blend(s.crust, '#FFF4DC', 0.5); ctx.fill(); inkStroke(ctx, 2);
  }
  if (f.color) {
    if (f.style === 'full') {
      // thick icing poured over the top, dripping down the front
      ctx.beginPath();
      ctx.moveTo(-w - 2, -h + 2);
      ctx.bezierCurveTo(-w - 6, -h - dome * 1.3, w + 6, -h - dome * 1.3, w + 2, -h + 2);
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const x = w - (i / n) * w * 2;
        const len = (10 + ((i * 37) % 5) * 8) * s.frostAnim;
        ctx.quadraticCurveTo(x + w / n, -h + len * 1.8, x, -h + 4);
      }
      ctx.closePath();
      ctx.fillStyle = f.color; ctx.fill(); inkStroke(ctx, 2.8);
      ctx.beginPath(); ctx.ellipse(-w * 0.35, -h - dome * 0.7, 30, 5, -0.05, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    } else {
      // lemon-drizzle style: thin glaze lines across the top and down the sides
      ctx.save(); ctx.beginPath(); ctx.rect(-w - 4, -h - dome * 1.4, w * 2 + 8, h * 0.6 + dome * 1.4); ctx.clip();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const path = () => {
        ctx.beginPath();
        const n = 11, k = s.frostAnim;
        for (let i = 0; i <= n * k; i++) ctx.lineTo(-w + (i / n) * w * 2, i % 2 ? -h - dome * 0.9 : -h + 14);
      };
      path(); ctx.strokeStyle = palette.ink; ctx.lineWidth = 10; ctx.stroke();
      path(); ctx.strokeStyle = f.color; ctx.lineWidth = 6; ctx.stroke();
      ctx.restore();
    }
  }
  drawDecos(ctx, s, t);
}

/** One big pastry on a plate: plain, shiny sugar glaze (full) or icing drizzle (drip). */
function drawBigPastry(ctx: CanvasRenderingContext2D, kind: PastryShape, s: CakeState, t: number) {
  const f = s.frosting;
  // soft shadow where it sits on the stand
  ctx.fillStyle = 'rgba(90,58,46,0.14)';
  ctx.beginPath(); ctx.ellipse(0, -2, PASTRY.rx * 0.8, 14, 0, 0, Math.PI * 2); ctx.fill();
  const glazed = !!f.color && f.style === 'full';
  ctx.save(); ctx.translate(0, -PASTRY.y); ctx.scale(PASTRY.scale, PASTRY.scale);
  // a sugar glaze tints the pastry itself and makes it shine
  const color = glazed ? blend(s.crust, f.color!, 0.4 * s.frostAnim) : s.crust;
  drawPastry(ctx, kind, { color, rise: 1, gloss: glazed ? 1 : 0.35, face: true, mood: 'happy', filling: kind === 'danish' ? palette.coral : undefined });
  ctx.restore();
  if (f.color && !glazed) {
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -PASTRY.y, PASTRY.rx * 0.9, PASTRY.ry * 0.8, 0, 0, Math.PI * 2); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => {
      ctx.beginPath();
      const n = 10, k = s.frostAnim;
      for (let i = 0; i <= n * k; i++) ctx.lineTo(-PASTRY.rx + (i / n) * PASTRY.rx * 2, -PASTRY.y + (i % 2 ? -PASTRY.ry * 0.6 : PASTRY.ry * 0.55));
    };
    path(); ctx.strokeStyle = palette.ink; ctx.lineWidth = 10; ctx.stroke();
    path(); ctx.strokeStyle = f.color; ctx.lineWidth = 6; ctx.stroke();
    ctx.restore();
  }
  drawDecos(ctx, s, t);
}

const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

/** Simple colour mix for #rrggbb / rgb() strings. */
function blend(a: string, b: string, k: number) {
  const p = (c: string) => c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/\d+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
  const pa = p(a), pb = p(b);
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
}

/** One big cupcake in a pleated paper liner — same decorating rules as the cake. */
function drawBigCupcake(ctx: CanvasRenderingContext2D, s: CakeState, t: number) {
  const { R, H } = CAKE;
  const { botR, domeR, domeH } = CUP;
  const f = s.frosting;
  const wipe = s.frostAnim;
  const rim = -H;
  // liner
  const liner = () => { ctx.beginPath(); ctx.moveTo(-R, rim); ctx.lineTo(R, rim); ctx.lineTo(botR, 0); ctx.quadraticCurveTo(0, 10, -botR, 0); ctx.closePath(); };
  shape(ctx, liner, palette.pinkLight, { shadeX: 50, hi: [-R + 10, rim + 6, 8, H - 14] });
  ctx.save(); liner(); ctx.clip();
  ctx.strokeStyle = 'rgba(214, 92, 130, 0.45)'; ctx.lineWidth = 3;
  for (let k = -7; k <= 7; k++) { ctx.beginPath(); ctx.moveTo((k / 7) * R, rim); ctx.lineTo((k / 7) * botR, 6); ctx.stroke(); }
  ctx.restore();
  liner(); inkStroke(ctx, 3);

  // dome (sponge peeking over the liner)
  const dome = () => { ctx.beginPath(); ctx.ellipse(0, rim, domeR, domeH, 0, Math.PI, 0); ctx.quadraticCurveTo(0, rim + 14, -domeR, rim); ctx.closePath(); };
  shape(ctx, dome, s.crust, { shadeX: 60, hi: [-70, rim - 34, 36, 6] });
  if (!f.color) { ctx.save(); dome(); ctx.clip(); speckle(ctx, s.speckles, 0, rim - 18, 86, 24); ctx.restore(); }
  dome(); inkStroke(ctx, 3);

  if (f.color) {
    const light = lighten(f.color, 0.2);
    if (f.style === 'full') {
      // classic piped swirl, built up in tiers as the frosting goes on
      const tiers = [[96, 26, 0], [74, 22, -26], [50, 18, -48], [24, 14, -64]] as const;
      tiers.forEach(([rx, ry, dy], i) => {
        const grow = Math.max(0, Math.min(1, wipe * tiers.length - i));
        if (grow <= 0) return;
        shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, rim - 10 + dy, rx * grow, ry * grow, 0, 0, Math.PI * 2); }, i % 2 ? light : f.color!, { shadeX: rx * 0.45, line: 2.8 });
      });
      ctx.beginPath(); ctx.ellipse(-28, rim - 40, 18, 4, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    } else {
      // glossy coat over the dome with drips over the liner
      ctx.beginPath();
      ctx.ellipse(0, rim, domeR + 2, domeH + 4, 0, Math.PI, 0);
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const x = domeR - (i / n) * domeR * 2;
        const len = (10 + ((i * 37) % 5) * 7) * wipe;
        ctx.quadraticCurveTo(x + domeR / n, rim + len * 1.8, x, rim + 2);
      }
      ctx.closePath();
      ctx.fillStyle = f.color; ctx.fill(); inkStroke(ctx, 2.8);
      ctx.beginPath(); ctx.ellipse(-34, rim - 28, 24, 5, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    }
  }
  drawDecos(ctx, s, t);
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
