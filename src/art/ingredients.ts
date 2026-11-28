import { palette } from '../core/palette';
import { rr, poly } from '../core/canvas';
import { INGREDIENTS, type IngredientId, type CustomIngredient } from '../data/ingredients';
import { shape, face, sparkle, label, inkStroke, blinkAmount, type ArtOpts, type Mood } from './style';

/**
 * Hand-built canvas illustrations for each ingredient.
 * Every draw function places the item's *bottom-centre* at (0, 0), so items
 * sit naturally on shelves, in carts, bowls, etc. Units ≈ CSS px at scale 1.
 */
export interface IngredientArt {
  w: number;
  h: number;
  mood: Mood;
  draw: (ctx: CanvasRenderingContext2D, o: Required<ArtOpts>) => void;
}

const CREAM_BAG = '#FFF3DC';
const EGG = '#FFF0DA';

// ------------------------------------------------------------------ Flour
const flour: IngredientArt = {
  w: 88, h: 112, mood: 'happy',
  draw(ctx, o) {
    const bag = () => {
      ctx.beginPath();
      ctx.moveTo(-38, -6);
      ctx.quadraticCurveTo(-46, -52, -34, -90);
      const teeth = 8;
      for (let i = 1; i <= teeth; i++) {
        const x = -34 + (68 / teeth) * i;
        ctx.lineTo(x - 68 / teeth / 2, -101);
        ctx.lineTo(x, -90);
      }
      ctx.quadraticCurveTo(46, -52, 38, -6);
      ctx.quadraticCurveTo(0, 5, -38, -6);
      ctx.closePath();
    };
    // flour puff
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [x, y, r] of [[-8, -104, 6], [3, -108, 7], [13, -103, 5]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    shape(ctx, bag, CREAM_BAG, { shadeX: 16, hi: [-30, -78, 7, 50] });
    // twine
    ctx.beginPath(); ctx.moveTo(-33, -86); ctx.quadraticCurveTo(0, -80, 33, -86);
    inkStroke(ctx, 6, palette.crustDeep);
    ctx.beginPath(); ctx.arc(14, -82, 4, 0, Math.PI * 2); ctx.fillStyle = palette.crust; ctx.fill(); inkStroke(ctx, 2);
    // label
    shape(ctx, () => rr(ctx, -27, -73, 54, 25, 8), palette.yellow, { line: 2.5 });
    // wheat sprig
    ctx.save(); ctx.translate(-17, -61); ctx.rotate(-0.25);
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -8); inkStroke(ctx, 1.8, palette.crustDeep);
    ctx.fillStyle = palette.yellowDeep;
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(s * 3, -5 + i * 4.5, 2.2, 3.6, s * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    label(ctx, 'FLOUR', 5, -60, 12);
    face(ctx, 0, -30, 1, o.mood, o.blink);
  },
};

// ------------------------------------------------------------------ Sugar
const sugar: IngredientArt = {
  w: 80, h: 112, mood: 'happy',
  draw(ctx, o) {
    // top & side faces (3/4 box)
    shape(ctx, () => poly(ctx, [-34, -88, -22, -97, 36, -97, 24, -88]), palette.pinkLight, { line: 2.6 });
    shape(ctx, () => poly(ctx, [24, -88, 36, -97, 36, -9, 24, 0]), palette.pinkDeep, { line: 2.6 });
    shape(ctx, () => rr(ctx, -34, -88, 58, 88, 4), palette.pink, { hi: [-29, -82, 5, 70] });
    // sugar cube on the lid
    ctx.save(); ctx.translate(6, -104);
    shape(ctx, () => poly(ctx, [-9, -4, 0, -9, 9, -4, 0, 1]), '#FFFFFF', { line: 2 });
    shape(ctx, () => poly(ctx, [-9, -4, 0, 1, 0, 11, -9, 6]), '#F4EEF6', { line: 2 });
    shape(ctx, () => poly(ctx, [0, 1, 9, -4, 9, 6, 0, 11]), '#E7DCEB', { line: 2 });
    ctx.restore();
    // label band
    shape(ctx, () => rr(ctx, -30, -76, 50, 22, 11), palette.white, { line: 2.4 });
    label(ctx, 'SUGAR', -5, -64.5, 12, palette.pinkDeep);
    sparkle(ctx, 14, -46, 5, palette.white);
    sparkle(ctx, -22, -46, 3.5, palette.white);
    face(ctx, -5, -30, 1, o.mood, o.blink);
  },
};

// ------------------------------------------------------------------ Eggs
const eggs: IngredientArt = {
  w: 108, h: 92, mood: 'happy',
  draw(ctx, o) {
    // open lid behind
    shape(ctx, () => poly(ctx, [-50, -40, -44, -88, 44, -88, 50, -40]), palette.purple, { shadeX: 30, line: 2.6 });
    shape(ctx, () => rr(ctx, -30, -80, 60, 18, 9), palette.white, { line: 2.2 });
    label(ctx, 'EGGS', 0, -70.5, 12, palette.purpleDeep);
    // eggs
    const xs = [-30, 0, 30];
    xs.forEach((x, i) => {
      const bob = Math.sin(o.t * 3 + i * 1.3) * (i === 1 ? 1.2 : 0.6);
      shape(ctx, () => { ctx.beginPath(); ctx.ellipse(x, -42 + bob, 14.5, 18.5, 0, 0, Math.PI * 2); }, EGG,
        { shadeX: x + 6, hi: [x - 9, -55 + bob, 4, 12], line: 2.6 });
    });
    face(ctx, 0, -44 + Math.sin(o.t * 3 + 1.3) * 1.2, 0.72, o.mood, o.blink);
    // tray with cup scallops
    const tray = () => {
      ctx.beginPath();
      ctx.moveTo(-52, -34);
      for (let i = 0; i < 3; i++) {
        const x0 = -52 + i * 34.7;
        ctx.quadraticCurveTo(x0 + 17.3, -22, x0 + 34.7, -34);
      }
      ctx.lineTo(48, -4);
      ctx.quadraticCurveTo(47, 0, 43, 0);
      ctx.lineTo(-43, 0);
      ctx.quadraticCurveTo(-47, 0, -48, -4);
      ctx.closePath();
    };
    shape(ctx, tray, '#E9DDFB', { shadeX: 26, line: 2.8 });
    // cup ridges
    ctx.strokeStyle = 'rgba(90,58,46,0.25)';
    ctx.lineWidth = 2;
    for (const x of [-17, 17]) { ctx.beginPath(); ctx.moveTo(x, -26); ctx.lineTo(x * 0.92, -6); ctx.stroke(); }
  },
};

// ------------------------------------------------------------------ Butter
const butter: IngredientArt = {
  w: 104, h: 64, mood: 'happy',
  draw(ctx, o) {
    // plate
    if (!o.bare) shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -4, 52, 8, 0, 0, Math.PI * 2); }, palette.mint, { line: 2.6 });
    ctx.save(); ctx.translate(0, -6);
    // block faces
    shape(ctx, () => poly(ctx, [-42, -36, -28, -50, 44, -50, 30, -36]), '#FFF2C4', { line: 2.6 });
    shape(ctx, () => poly(ctx, [30, -36, 44, -50, 44, -14, 30, 0]), palette.yellowDeep, { line: 2.6 });
    shape(ctx, () => rr(ctx, -42, -36, 72, 36, 3), palette.yellow, { hi: [-38, -32, 4, 26] });
    // wrapper (right half)
    const wrapFront = () => {
      ctx.beginPath();
      ctx.moveTo(-2, -37);
      ctx.lineTo(31, -37); ctx.lineTo(31, 1); ctx.lineTo(-2, 1);
      // torn edge
      for (let i = 1; i < 6; i++) ctx.lineTo(i % 2 ? -6 : -1, 1 - (i * 38) / 6);
      ctx.closePath();
    };
    shape(ctx, () => poly(ctx, [-2, -37, 12, -51, 45, -51, 31, -37]), '#FDFDFB', { line: 2.4 });
    shape(ctx, () => poly(ctx, [31, -37, 45, -51, 45, -14, 31, 1]), '#E8EEEA', { line: 2.4 });
    shape(ctx, wrapFront, '#FFFFFF', { line: 2.4 });
    ctx.fillStyle = palette.mintDeep;
    ctx.fillRect(-3, -25, 33, 10);
    label(ctx, 'BUTTER', 14, -19.5, 7.5, palette.white, 800);
    face(ctx, -21, -17, 0.8, o.mood, o.blink);
    ctx.restore();
  },
};

// ------------------------------------------------------------------ Salt
const salt: IngredientArt = {
  w: 64, h: 110, mood: 'smirk',
  draw(ctx, o) {
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-26, -86);
      ctx.lineTo(-26, -6);
      ctx.ellipse(0, -6, 26, 7, 0, Math.PI, 0, true);
      ctx.lineTo(26, -86);
      ctx.closePath();
    };
    shape(ctx, body, palette.purple, { shadeX: 10, hi: [-21, -80, 5, 64] });
    // lid
    shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -86, 26, 7, 0, 0, Math.PI * 2); }, '#EFE8FB', { line: 2.6 });
    // spout
    shape(ctx, () => poly(ctx, [8, -88, 22, -92, 22, -97, 8, -92]), '#D5D9E6', { line: 2.2 });
    // label band
    shape(ctx, () => rr(ctx, -26, -68, 52, 26, 2), palette.white, { line: 2.4 });
    label(ctx, 'SALT', 0, -55, 13, palette.purpleDeep);
    // falling grains
    ctx.fillStyle = palette.white;
    for (const [x, y] of [[-14, -36], [-6, -38], [10, -37], [16, -35]]) ctx.fillRect(x, y, 2.4, 2.4);
    face(ctx, 0, -21, 0.85, o.mood, o.blink);
  },
};

// ------------------------------------------------------------------ Hot sauce
const hotSauce: IngredientArt = {
  w: 56, h: 118, mood: 'smirk',
  draw(ctx, o) {
    const bottle = () => {
      ctx.beginPath();
      ctx.moveTo(-8, -98);
      ctx.lineTo(-8, -86);
      ctx.quadraticCurveTo(-24, -80, -23, -64);
      ctx.lineTo(-23, -10);
      ctx.quadraticCurveTo(-23, 0, -13, 0);
      ctx.lineTo(13, 0);
      ctx.quadraticCurveTo(23, 0, 23, -10);
      ctx.lineTo(23, -64);
      ctx.quadraticCurveTo(24, -80, 8, -86);
      ctx.lineTo(8, -98);
      ctx.closePath();
    };
    shape(ctx, bottle, palette.coral, { shadeX: 9, shade: 'rgba(170,40,40,0.18)', hi: [-18, -68, 5, 52] });
    // cap
    shape(ctx, () => rr(ctx, -11, -115, 22, 19, 5), palette.greenDeep, { shadeX: 4, line: 2.6 });
    ctx.strokeStyle = 'rgba(90,58,46,0.3)'; ctx.lineWidth = 1.6;
    for (const x of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(x, -112); ctx.lineTo(x, -99); ctx.stroke(); }
    // label
    shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -40, 17, 24, 0, 0, Math.PI * 2); }, palette.cream, { line: 2.4 });
    // flame
    ctx.save(); ctx.translate(0, -52);
    const flame = (s: number, c: string) => {
      ctx.beginPath();
      ctx.moveTo(0, -9 * s);
      ctx.bezierCurveTo(7 * s, -2 * s, 7 * s, 5 * s, 0, 7 * s);
      ctx.bezierCurveTo(-7 * s, 5 * s, -7 * s, -1 * s, -2 * s, -4 * s);
      ctx.quadraticCurveTo(-1 * s, -1 * s, 0, -9 * s);
      ctx.fillStyle = c; ctx.fill();
    };
    const fl = 1 + Math.sin(o.t * 9) * 0.06;
    flame(fl, palette.coralDeep); flame(0.6 * fl, palette.yellowDeep);
    ctx.restore();
    face(ctx, 0, -33, 0.7, o.mood, o.blink);
  },
};

// ------------------------------------------------------------------ Vinegar
const vinegar: IngredientArt = {
  w: 54, h: 126, mood: 'smirk',
  draw(ctx, o) {
    const bottle = () => {
      ctx.beginPath();
      ctx.moveTo(-7, -110);
      ctx.lineTo(-7, -92);
      ctx.quadraticCurveTo(-21, -84, -21, -66);
      ctx.lineTo(-21, -8);
      ctx.quadraticCurveTo(-21, 0, -13, 0);
      ctx.lineTo(13, 0);
      ctx.quadraticCurveTo(21, 0, 21, -8);
      ctx.lineTo(21, -66);
      ctx.quadraticCurveTo(21, -84, 7, -92);
      ctx.lineTo(7, -110);
      ctx.closePath();
    };
    bottle(); ctx.fillStyle = 'rgba(214, 244, 233, 0.92)'; ctx.fill();
    // liquid
    ctx.save(); bottle(); ctx.clip();
    ctx.fillStyle = '#F5D27E';
    ctx.beginPath();
    const lv = -64;
    ctx.moveTo(-30, 10); ctx.lineTo(-30, lv);
    for (let x = -30; x <= 30; x += 6) ctx.lineTo(x, lv + Math.sin(x * 0.3 + o.t * 4) * 1.6);
    ctx.lineTo(30, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(201,139,76,0.18)'; ctx.fillRect(8, -120, 30, 140);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.roundRect(-16, -78, 4.5, 62, 2.2); ctx.fill();
    ctx.restore();
    bottle(); inkStroke(ctx);
    // cork
    shape(ctx, () => rr(ctx, -8.5, -122, 17, 15, 4), palette.crust, { shadeX: 3, line: 2.6 });
    // label
    shape(ctx, () => rr(ctx, -18, -56, 36, 22, 4), palette.cream, { line: 2.2 });
    label(ctx, 'VINEGAR', 0, -45, 7.6, palette.greenDeep, 800);
    face(ctx, 0, -18, 0.72, o.mood, o.blink);
  },
};

export const INGREDIENT_ART: Record<IngredientId, IngredientArt> = {
  flour, sugar, eggs, butter, salt, hotSauce, vinegar,
};

// ------------------------------------------------------------------ Custom (player-requested)
/** Lighten (+) or darken (-) a #rrggbb colour. */
export function tint(hex: string, amt: number) {
  const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0xd9b38c;
  const ch = (sh: number) => {
    const v = (n >> sh) & 255;
    return Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** Fit a name onto a label of the given width. */
function fitLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, color: string) {
  const t = text.toUpperCase();
  let size = 12;
  ctx.font = `800 ${size}px Fredoka, Nunito, sans-serif`;
  const w = ctx.measureText(t).width;
  if (w > maxW) size = Math.max(6, size * (maxW / w));
  label(ctx, t, x, y, size, color, 800);
}

function customArt(c: CustomIngredient): IngredientArt {
  const col = c.color, deep = tint(c.color, -0.35), light = tint(c.color, 0.55);
  if (c.kind === 'liquid') {
    return {
      w: 58, h: 124, mood: 'happy',
      draw(ctx, o) {
        const bottle = () => {
          ctx.beginPath();
          ctx.moveTo(-8, -108); ctx.lineTo(-8, -90);
          ctx.quadraticCurveTo(-23, -82, -23, -64);
          ctx.lineTo(-23, -8); ctx.quadraticCurveTo(-23, 0, -14, 0);
          ctx.lineTo(14, 0); ctx.quadraticCurveTo(23, 0, 23, -8);
          ctx.lineTo(23, -64); ctx.quadraticCurveTo(23, -82, 8, -90);
          ctx.lineTo(8, -108); ctx.closePath();
        };
        bottle(); ctx.fillStyle = 'rgba(236, 248, 252, 0.92)'; ctx.fill();
        ctx.save(); bottle(); ctx.clip();
        ctx.fillStyle = col;
        ctx.beginPath();
        const lv = -70;
        ctx.moveTo(-30, 10); ctx.lineTo(-30, lv);
        for (let x = -30; x <= 30; x += 6) ctx.lineTo(x, lv + Math.sin(x * 0.3 + o.t * 4) * 1.6);
        ctx.lineTo(30, 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(90,58,46,0.12)'; ctx.fillRect(9, -120, 30, 140);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.roundRect(-17, -80, 4.5, 64, 2.2); ctx.fill();
        ctx.restore();
        bottle(); inkStroke(ctx);
        shape(ctx, () => rr(ctx, -10, -121, 20, 15, 4), deep, { shadeX: 4, line: 2.6 });
        shape(ctx, () => rr(ctx, -20, -58, 40, 22, 5), palette.cream, { line: 2.2 });
        fitLabel(ctx, c.name, 0, -47, 34, deep);
        face(ctx, 0, -20, 0.72, o.mood, o.blink);
      },
    };
  }
  if (c.kind === 'chunks') {
    return {
      w: 84, h: 108, mood: 'happy',
      draw(ctx, o) {
        const bag = () => {
          ctx.beginPath();
          ctx.moveTo(-34, -4);
          ctx.quadraticCurveTo(-40, -50, -32, -88);
          ctx.lineTo(32, -88);
          ctx.quadraticCurveTo(40, -50, 34, -4);
          ctx.quadraticCurveTo(0, 5, -34, -4);
          ctx.closePath();
        };
        shape(ctx, bag, light, { shadeX: 14, hi: [-28, -80, 6, 50] });
        shape(ctx, () => rr(ctx, -35, -98, 70, 13, 4), deep, { line: 2.6 });
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        for (let x = -30; x <= 30; x += 6) { ctx.beginPath(); ctx.moveTo(x, -96); ctx.lineTo(x, -87); ctx.stroke(); }
        shape(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -60, 22, 15, 0, 0, Math.PI * 2); }, palette.white, { line: 2.4 });
        ctx.fillStyle = col;
        for (const [x, y, r] of [[-11, -63, 4], [-2, -56, 4.5], [8, -64, 4], [12, -55, 3.5], [-12, -54, 3.2], [2, -68, 3.5]] as const) {
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        shape(ctx, () => rr(ctx, -28, -42, 56, 16, 6), palette.white, { line: 2.2 });
        fitLabel(ctx, c.name, 0, -33.5, 48, deep);
        face(ctx, 0, -15, 0.75, o.mood, o.blink);
      },
    };
  }
  // powder in a jar
  return {
    w: 76, h: 104, mood: 'happy',
    draw(ctx, o) {
      const jar = () => rr(ctx, -30, -82, 60, 82, 12);
      jar(); ctx.fillStyle = 'rgba(236, 248, 252, 0.92)'; ctx.fill();
      ctx.save(); jar(); ctx.clip();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-40, 4); ctx.lineTo(-40, -58);
      ctx.quadraticCurveTo(-15, -66, 0, -60); ctx.quadraticCurveTo(18, -54, 40, -62);
      ctx.lineTo(40, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(90,58,46,0.12)'; ctx.fillRect(14, -90, 30, 100);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.roundRect(-24, -74, 4.5, 56, 2.2); ctx.fill();
      ctx.restore();
      jar(); inkStroke(ctx);
      shape(ctx, () => rr(ctx, -33, -96, 66, 17, 6), deep, { shadeX: 14, line: 2.6 });
      shape(ctx, () => rr(ctx, -26, -50, 52, 20, 6), palette.white, { line: 2.2 });
      fitLabel(ctx, c.name, 0, -40, 44, deep);
      face(ctx, 0, -17, 0.75, o.mood, o.blink);
    },
  };
}

const customCache = new Map<string, IngredientArt>();
/** Art for any ingredient, including player-requested ones (drawn from their kind + colour). */
export function ingredientArt(id: IngredientId): IngredientArt {
  const core = (INGREDIENT_ART as Partial<Record<IngredientId, IngredientArt>>)[id];
  if (core) return core;
  const c = INGREDIENTS[id]?.custom;
  const key = c ? `${c.id}|${c.kind}|${c.color}|${c.name}` : id;
  let art = customCache.get(key);
  if (!art) {
    art = customArt(c ?? { id: id as CustomIngredient['id'], name: '?', kind: 'powder', color: '#D9B38C' });
    customCache.set(key, art);
  }
  return art;
}

/** Draws an ingredient with its bottom-centre at (x, y). */
export function drawIngredient(
  ctx: CanvasRenderingContext2D,
  id: IngredientId,
  x: number,
  y: number,
  scale = 1,
  opts: ArtOpts & { seed?: number; rot?: number; squash?: number } = {},
) {
  const art = ingredientArt(id);
  const t = opts.t ?? 0;
  ctx.save();
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  const sq = opts.squash ?? 0; // + = squash, - = stretch
  ctx.scale(scale * (1 + sq * 0.5), scale * (1 - sq * 0.5));
  art.draw(ctx, {
    t,
    mood: opts.mood ?? art.mood,
    blink: opts.blink ?? blinkAmount(t, opts.seed ?? 0),
    bare: opts.bare ?? false,
  });
  ctx.restore();
}
