import { palette } from '../core/palette';
import { rr, poly } from '../core/canvas';
import { shape, face, sparkle, inkStroke, type Mood } from './style';

// ================================================================== Cart
/** Basket geometry in cart-local units (origin = floor, bottom-centre). */
export const CART = {
  topY: -196, botY: -92,
  topHalf: 132, botHalf: 106,
  backTopY: -212, backHalf: 118,
  /** Where collected items rest. */
  floorY: -142,
  width: 300, height: 260,
};

export interface CartDrawOpts {
  t: number;
  mood: Mood;
  blink: number;
  glow: number;        // 0..1 drop-target glow
  wheelRot: number;
  wrongGlow: number;   // 0..1 red tint for wrong item
}

export function drawCartBack(ctx: CanvasRenderingContext2D, o: CartDrawOpts) {
  const C = CART;
  // Handle (behind basket)
  ctx.beginPath();
  ctx.moveTo(C.backHalf - 6, C.backTopY + 4);
  ctx.lineTo(C.topHalf + 30, C.backTopY - 44);
  inkStroke(ctx, 9, palette.ink);
  ctx.beginPath();
  ctx.moveTo(C.backHalf - 6, C.backTopY + 4);
  ctx.lineTo(C.topHalf + 30, C.backTopY - 44);
  inkStroke(ctx, 4.5, palette.mintDeep);
  shape(ctx, () => rr(ctx, C.topHalf + 6, C.backTopY - 58, 56, 20, 10), palette.pinkDeep, { hi: [C.topHalf + 12, C.backTopY - 54, 40, 5], line: 3 });

  // Chassis + wheels
  ctx.beginPath();
  ctx.moveTo(-C.botHalf + 6, C.botY); ctx.lineTo(-86, -28);
  ctx.moveTo(C.botHalf - 6, C.botY); ctx.lineTo(86, -28);
  ctx.moveTo(-100, -40); ctx.lineTo(108, -40);
  inkStroke(ctx, 7, palette.ink);
  ctx.beginPath();
  ctx.moveTo(-C.botHalf + 6, C.botY); ctx.lineTo(-86, -28);
  ctx.moveTo(C.botHalf - 6, C.botY); ctx.lineTo(86, -28);
  ctx.moveTo(-100, -40); ctx.lineTo(108, -40);
  inkStroke(ctx, 3, palette.mintDeep);
  for (const x of [-82, 82]) wheel(ctx, x, -15, o.wheelRot);
  // Bumper face between the legs — keeps the basket clear so groceries stay visible
  shape(ctx, () => rr(ctx, -42, -88, 84, 42, 20), palette.cream, { line: 3 });
  face(ctx, 0, -68, 1.15, o.mood, o.blink);

  // Interior back wall (we look slightly down into the basket)
  const inner = () => poly(ctx, [-C.backHalf, C.backTopY, C.backHalf, C.backTopY, C.botHalf - 4, C.botY - 6, -C.botHalf + 4, C.botY - 6]);
  shape(ctx, inner, '#E3F7EF', { line: 3 });
  ctx.save(); inner(); ctx.clip();
  ctx.strokeStyle = 'rgba(122,205,179,0.55)'; ctx.lineWidth = 2;
  for (let x = -C.backHalf; x <= C.backHalf; x += 22) { ctx.beginPath(); ctx.moveTo(x, C.backTopY); ctx.lineTo(x * 0.9, C.botY); ctx.stroke(); }
  ctx.fillStyle = 'rgba(90,58,46,0.07)'; ctx.fillRect(-200, C.botY - 40, 400, 60);
  ctx.restore();
}

export function drawCartFront(ctx: CanvasRenderingContext2D, o: CartDrawOpts) {
  const C = CART;
  const front = () => poly(ctx, [-C.topHalf, C.topY, C.topHalf, C.topY, C.botHalf, C.botY, -C.botHalf, C.botY]);

  if (o.glow > 0.01) {
    ctx.save();
    ctx.globalAlpha = o.glow * 0.55;
    front(); inkStroke(ctx, 22, palette.green);
    ctx.restore();
  }
  // translucent wire front
  front();
  ctx.fillStyle = 'rgba(198,240,226,0.22)';
  ctx.fill();
  if (o.wrongGlow > 0.01) { front(); ctx.fillStyle = `rgba(242,139,125,${0.35 * o.wrongGlow})`; ctx.fill(); }
  ctx.save(); front(); ctx.clip();
  ctx.strokeStyle = palette.mintDeep; ctx.lineWidth = 2.5;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath(); ctx.moveTo(i * 22, C.topY); ctx.lineTo(i * 22 * (C.botHalf / C.topHalf), C.botY); ctx.stroke();
  }
  for (let y = C.topY + 26; y < C.botY; y += 26) { ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(200, y); ctx.stroke(); }
  ctx.restore();
  front(); inkStroke(ctx, 3.5);


  // Rim
  ctx.beginPath(); ctx.moveTo(-C.topHalf - 6, C.topY); ctx.lineTo(C.topHalf + 6, C.topY);
  inkStroke(ctx, 13, palette.ink);
  ctx.beginPath(); ctx.moveTo(-C.topHalf - 6, C.topY); ctx.lineTo(C.topHalf + 6, C.topY);
  inkStroke(ctx, 7, palette.mintDeep);
  ctx.beginPath(); ctx.moveTo(-C.topHalf, C.topY - 1.5); ctx.lineTo(C.topHalf - 40, C.topY - 1.5);
  inkStroke(ctx, 2, 'rgba(255,255,255,0.7)');
  // Bottom bumper
  ctx.beginPath(); ctx.moveTo(-C.botHalf, C.botY); ctx.lineTo(C.botHalf, C.botY);
  inkStroke(ctx, 9, palette.ink);
  ctx.beginPath(); ctx.moveTo(-C.botHalf, C.botY); ctx.lineTo(C.botHalf, C.botY);
  inkStroke(ctx, 4, palette.pinkDeep);
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number) {
  shape(ctx, () => { ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); }, palette.purple, { line: 3 });
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = palette.purpleDeep; ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = palette.ink; ctx.fill();
}

// ================================================================== Mascot
/** "Chef Bun" — the friendly guide. Origin: bottom-centre, ~120 × 150. */
export function drawMascot(ctx: CanvasRenderingContext2D, mood: Mood = 'happy', t = 0, blink = 0) {
  const bob = Math.sin(t * 2.4) * 2;
  ctx.save();
  ctx.translate(0, bob);
  // shadow
  ctx.fillStyle = 'rgba(90,58,46,0.12)';
  ctx.beginPath(); ctx.ellipse(0, -2 - bob, 40, 7, 0, 0, Math.PI * 2); ctx.fill();
  // arms
  const armUp = mood === 'cheer' ? -1 : mood === 'wow' ? -0.4 : 0.3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 38, -42);
    ctx.quadraticCurveTo(s * 56, -42 + armUp * 18, s * 54, -40 + armUp * 34);
    inkStroke(ctx, 10, palette.ink);
    ctx.beginPath();
    ctx.moveTo(s * 38, -42);
    ctx.quadraticCurveTo(s * 56, -42 + armUp * 18, s * 54, -40 + armUp * 34);
    inkStroke(ctx, 5, palette.crust);
  }
  // body
  const body = () => { ctx.beginPath(); ctx.ellipse(0, -44, 46, 41, 0, 0, Math.PI * 2); };
  shape(ctx, body, palette.crust, { shadeX: 22, shade: 'rgba(160,90,40,0.18)', hi: [-34, -66, 8, 24] });
  // creamy belly
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -30, 32, 22, 0, 0, Math.PI * 2); }, '#FFE9C9', { line: 0.01 });
  // toasted top swirl
  ctx.beginPath(); ctx.arc(-10, -70, 7, Math.PI * 1.1, Math.PI * 1.9); inkStroke(ctx, 2.4, palette.crustDeep);
  ctx.beginPath(); ctx.arc(12, -72, 6, Math.PI * 1.1, Math.PI * 1.9); inkStroke(ctx, 2.4, palette.crustDeep);
  // chef hat
  ctx.save(); ctx.translate(0, -80); ctx.rotate(-0.08);
  const puff = () => {
    ctx.beginPath();
    ctx.arc(-18, -16, 15, Math.PI * 0.6, Math.PI * 1.6);
    ctx.arc(0, -30, 18, Math.PI * 1.05, Math.PI * 1.95);
    ctx.arc(18, -16, 15, Math.PI * 1.4, Math.PI * 0.4);
    ctx.lineTo(16, 0); ctx.lineTo(-16, 0);
    ctx.closePath();
  };
  shape(ctx, puff, '#FFFFFF', { shadeX: 10, shade: 'rgba(168,139,221,0.18)' });
  shape(ctx, () => rr(ctx, -19, -6, 38, 12, 4), palette.pink, { line: 2.6 });
  ctx.restore();
  face(ctx, 0, -48, 1.15, mood, blink);
  if (mood === 'cheer' || mood === 'wow') {
    sparkle(ctx, 52, -96, 7, palette.yellowDeep);
    sparkle(ctx, -54, -84, 5, palette.pinkDeep);
  }
  ctx.restore();
}

// ================================================================== Decor
export function drawCupcake(ctx: CanvasRenderingContext2D) {
  const wrap = () => poly(ctx, [-30, -46, 30, -46, 22, 0, -22, 0]);
  shape(ctx, wrap, palette.mint, { shadeX: 10 });
  ctx.save(); wrap(); ctx.clip();
  ctx.strokeStyle = palette.mintDeep; ctx.lineWidth = 2.5;
  for (let x = -24; x <= 24; x += 9) { ctx.beginPath(); ctx.moveTo(x, -46); ctx.lineTo(x * 0.75, 0); ctx.stroke(); }
  ctx.restore();
  const frost = () => {
    ctx.beginPath();
    ctx.moveTo(-34, -44);
    ctx.bezierCurveTo(-44, -60, -30, -76, -16, -72);
    ctx.bezierCurveTo(-14, -94, 14, -96, 16, -74);
    ctx.bezierCurveTo(32, -78, 44, -60, 34, -44);
    ctx.closePath();
  };
  shape(ctx, frost, palette.pink, { shadeX: 12, hi: [-26, -68, 6, 14] });
  // cherry
  shape(ctx, () => { ctx.beginPath(); ctx.arc(2, -94, 8, 0, Math.PI * 2); }, palette.coral, { hi: [-2, -99, 3, 5] });
  ctx.beginPath(); ctx.moveTo(4, -101); ctx.quadraticCurveTo(8, -110, 14, -111); inkStroke(ctx, 2.4);
  // sprinkles
  const cols = [palette.yellowDeep, palette.mintDeep, palette.purpleDeep, palette.white];
  [[-18, -58, 0.4], [-4, -74, -0.6], [10, -62, 0.9], [22, -54, -0.2], [-26, -50, 1.2]].forEach(([x, y, r], i) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r);
    ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.roundRect(-4, -1.6, 8, 3.2, 1.6); ctx.fill();
    ctx.restore();
  });
  face(ctx, 0, -24, 0.85, 'happy', 0);
}

export function drawStrawberry(ctx: CanvasRenderingContext2D) {
  const berry = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-34, -18, -34, -58, -14, -62);
    ctx.quadraticCurveTo(0, -66, 14, -62);
    ctx.bezierCurveTo(34, -58, 34, -18, 0, 0);
    ctx.closePath();
  };
  shape(ctx, berry, palette.coral, { shadeX: 10, shade: 'rgba(170,40,40,0.15)', hi: [-20, -50, 5, 16] });
  ctx.fillStyle = palette.yellow;
  for (const [x, y] of [[-14, -40], [0, -46], [14, -40], [-8, -26], [8, -26], [0, -14], [-18, -54], [18, -54]]) {
    ctx.beginPath(); ctx.ellipse(x, y, 1.6, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  const leaf = () => {
    ctx.beginPath();
    ctx.moveTo(0, -60);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      ctx.quadraticCurveTo(Math.cos(a - 0.3) * 10, -64 + Math.sin(a - 0.3) * 10, Math.cos(a) * 20, -60 + Math.sin(a) * 9);
      ctx.lineTo(0, -60);
    }
    ctx.closePath();
  };
  shape(ctx, leaf, palette.greenDeep, { line: 2.4 });
  face(ctx, 0, -32, 0.8, 'happy', 0);
}

export function drawCookie(ctx: CanvasRenderingContext2D) {
  const c = () => { ctx.beginPath(); ctx.arc(0, -34, 34, 0, Math.PI * 2); };
  shape(ctx, c, palette.crust, { shadeX: 12, shade: 'rgba(160,90,40,0.16)' });
  ctx.fillStyle = palette.ink;
  for (const [x, y, r] of [[-18, -50, 4], [14, -54, 3.5], [20, -26, 4], [-22, -22, 3], [2, -12, 3]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, x, 0, Math.PI * 2); ctx.fill();
  }
  face(ctx, 0, -34, 0.9, 'happy', 0);
}

export function drawDonut(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -30, 38, 30, 0, 0, Math.PI * 2); }, palette.crust, { shadeX: 14 });
  const icing = () => {
    ctx.beginPath();
    ctx.moveTo(-34, -34);
    ctx.bezierCurveTo(-36, -58, 36, -62, 34, -34);
    ctx.quadraticCurveTo(30, -22, 22, -28);
    ctx.quadraticCurveTo(14, -18, 6, -26);
    ctx.quadraticCurveTo(-6, -16, -14, -26);
    ctx.quadraticCurveTo(-26, -18, -34, -34);
    ctx.closePath();
  };
  shape(ctx, icing, palette.purple, { hi: [-24, -50, 5, 10] });
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -40, 10, 6, 0, 0, Math.PI * 2); }, palette.cream);
  const cols = [palette.yellowDeep, palette.mintDeep, palette.pinkDeep];
  [[-20, -44, 0.5], [18, -46, -0.7], [-6, -52, 1.3], [24, -36, 0.2], [-24, -32, -1]].forEach(([x, y, r], i) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r);
    ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.roundRect(-4, -1.5, 8, 3, 1.5); ctx.fill(); ctx.restore();
  });
}

export function drawWhisk(ctx: CanvasRenderingContext2D) {
  shape(ctx, () => rr(ctx, -7, -40, 14, 40, 7), palette.pinkDeep, { hi: [-4, -36, 3, 30] });
  ctx.strokeStyle = palette.ink; ctx.lineWidth = 2.6;
  for (const w of [8, 16, 24]) {
    ctx.beginPath();
    ctx.moveTo(-4, -40);
    ctx.bezierCurveTo(-w - 4, -70, -w * 0.6, -112, 0, -112);
    ctx.bezierCurveTo(w * 0.6, -112, w + 4, -70, 4, -40);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -112); ctx.stroke();
}

// ================================================================== Hero cake
export function drawHeroCake(ctx: CanvasRenderingContext2D, t = 0, blink = 0) {
  // stand
  shape(ctx, () => poly(ctx, [-30, 0, 30, 0, 14, -26, -14, -26]), palette.mint, { shadeX: 6 });
  shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -30, 150, 16, 0, 0, Math.PI * 2); }, palette.mintDeep, { hi: [-120, -36, 90, 4] });

  // bottom tier
  const tier = (w: number, h: number, y: number) => () => rr(ctx, -w / 2, y - h, w, h, 18);
  shape(ctx, tier(250, 110, -36), '#FFEBD0', { shadeX: 60, hi: [-112, -130, 10, 70] });
  // layer jam line
  ctx.beginPath(); ctx.moveTo(-124, -86); ctx.lineTo(124, -86); inkStroke(ctx, 7, palette.pinkDeep);
  // top tier
  shape(ctx, tier(170, 88, -146), '#FFEBD0', { shadeX: 40, hi: [-74, -222, 8, 56] });

  // frosting drips
  const drip = (w: number, y: number, seed: number) => () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2, y);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + (w / n) * i, x1 = x0 + w / n;
      const len = 14 + ((i * 7 + seed) % 5) * 7;
      ctx.lineTo(x0 + 3, y + 8);
      ctx.bezierCurveTo(x0 + 4, y + len + 8, x1 - 4, y + len + 8, x1 - 3, y + 8);
    }
    ctx.lineTo(w / 2, y);
    ctx.arcTo(w / 2, y - 22, w / 2 - 22, y - 22, 18);
    ctx.lineTo(-w / 2 + 18, y - 22);
    ctx.arcTo(-w / 2, y - 22, -w / 2, y, 18);
    ctx.closePath();
  };
  shape(ctx, drip(254, -126, 2), palette.pink, { shadeX: 70, hi: [-100, -144, 70, 5] });
  shape(ctx, drip(174, -214, 4), palette.pink, { shadeX: 50, hi: [-66, -232, 50, 5] });

  // strawberries on top
  for (const [x, s] of [[-50, 0.55], [50, 0.55]] as const) {
    ctx.save(); ctx.translate(x, -232); ctx.scale(s, s); drawStrawberry(ctx); ctx.restore();
  }
  // candle
  shape(ctx, () => rr(ctx, -7, -290, 14, 56, 5), palette.purple, { shadeX: 2 });
  ctx.save(); ctx.beginPath(); ctx.rect(-7, -290, 14, 56); ctx.clip();
  ctx.strokeStyle = palette.white; ctx.lineWidth = 3;
  for (let y = -296; y < -230; y += 12) { ctx.beginPath(); ctx.moveTo(-8, y); ctx.lineTo(8, y + 8); ctx.stroke(); }
  ctx.restore();
  rr(ctx, -7, -290, 14, 56, 5); inkStroke(ctx);
  const fl = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17) * 0.04;
  ctx.save(); ctx.translate(0, -296); ctx.scale(fl, 1 / fl);
  ctx.beginPath(); ctx.moveTo(0, -24);
  ctx.bezierCurveTo(12, -8, 10, 4, 0, 4); ctx.bezierCurveTo(-10, 4, -12, -8, 0, -24);
  ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2.4);
  ctx.beginPath(); ctx.ellipse(0, -4, 4, 7, 0, 0, Math.PI * 2); ctx.fillStyle = palette.white; ctx.fill();
  ctx.restore();

  face(ctx, 0, -66, 1.9, 'happy', blink);
}
