import { renderToCanvas } from '../core/canvas';
import type { IngredientId } from '../data/ingredients';
import { ingredientArt, drawIngredient } from './ingredients';
import { INGREDIENTS } from '../data/ingredients';
import { drawMascot, drawCupcake, drawStrawberry, drawCookie, drawDonut, drawWhisk } from './props';
import { drawSpatula, drawBatterIcon } from './mixing';
import { drawOven, drawTin } from './oven';
import { drawCake } from './decorate';
import { isPastryPan, type PanType } from '../data/recipes';
import { drawPastry, drawPastryTray, pastryColor } from './pastry';
import type { Mood } from './style';

/**
 * Bakes canvas illustrations into cached PNG data-URLs so DOM UI (checklists,
 * cards, landing page) shows the exact same artwork as the game canvas.
 */
const cache = new Map<string, string>();

export function sprite(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, scale = 2): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const url = renderToCanvas(w, h, draw, scale).toDataURL('image/png');
  cache.set(key, url);
  return url;
}

export function ingredientSprite(id: IngredientId, mood?: Mood): string {
  const a = ingredientArt(id);
  const w = a.w + 16, h = a.h + 18;
  const c = INGREDIENTS[id]?.custom;
  const look = c ? `:${c.kind}:${c.color}:${c.name}` : '';
  return sprite(`ing:${id}${look}:${mood ?? ''}`, w, h, (ctx) => drawIngredient(ctx, id, w / 2, h - 6, 1, { t: 0.5, mood, blink: 0 }));
}

export function mascotSprite(mood: Mood = 'happy'): string {
  return sprite(`mascot:${mood}`, 150, 170, (ctx) => { ctx.translate(75, 166); drawMascot(ctx, mood, 0, 0); });
}

export type DecorId = 'cupcake' | 'strawberry' | 'cookie' | 'donut' | 'whisk' | 'spatula' | 'batter' | 'oven' | 'tin' | 'tinBaked' | 'muffinTin' | 'muffinTinBaked' | 'sheetPan' | 'sheetPanBaked' | 'cake';
const DECOR: Record<DecorId, { w: number; h: number; draw: (ctx: CanvasRenderingContext2D) => void }> = {
  cupcake: { w: 96, h: 124, draw: drawCupcake },
  strawberry: { w: 80, h: 80, draw: drawStrawberry },
  cookie: { w: 80, h: 80, draw: drawCookie },
  donut: { w: 92, h: 76, draw: drawDonut },
  whisk: { w: 70, h: 124, draw: drawWhisk },
  spatula: { w: 64, h: 130, draw: drawSpatula },
  batter: { w: 120, h: 96, draw: drawBatterIcon },
  oven: {
    w: 96, h: 116, draw: (ctx) => {
      ctx.scale(0.19, 0.19);
      drawOven(ctx, { heat: 0.8, light: true, mood: 'happy', blink: 0, t: 0, open: 0, setTemp: 180, curTemp: 180, tempOk: true, timer: null, knobGlow: 0, handleGlow: 0 }, () => {});
    },
  },
  tin: { w: 100, h: 70, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 0.1, bake: 0, sunk: false, mood: 'happy', blink: 0 }); } },
  tinBaked: { w: 100, h: 84, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 1, bake: 1, sunk: false, mood: 'cheer', blink: 0 }); } },
  muffinTin: { w: 104, h: 64, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 0.1, bake: 0, sunk: false, mood: 'happy', blink: 0, pan: 'muffin' }); } },
  sheetPan: { w: 116, h: 54, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 0, bake: 0, sunk: false, mood: 'happy', blink: 0, pan: 'sheet' }); } },
  sheetPanBaked: { w: 116, h: 54, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 1, bake: 1, sunk: false, mood: 'cheer', blink: 0, pan: 'sheet', speckles: ['#5A3A2E'] }); } },
  cake: { w: 100, h: 92, draw: (ctx) => { ctx.translate(0, -18); ctx.scale(0.36, 0.36); drawCake(ctx, { crust: '#F0BC5E', frosting: { color: '#F7B6C8', style: 'drip' }, frostAnim: 1, decos: [] }, 0); } },
  muffinTinBaked: { w: 104, h: 74, draw: (ctx) => { ctx.scale(0.55, 0.55); drawTin(ctx, { rise: 1, bake: 1, sunk: false, mood: 'cheer', blink: 0, pan: 'muffin' }); } },
};

/** The pan icon for a recipe: muffin tray, baking sheet, loaf tin, pastry tray or round tin. */
export function panSprite(pan: PanType | undefined, baked: boolean): string {
  if (isPastryPan(pan)) {
    return sprite(`pan:${pan}:${baked}`, 116, 64, (ctx) => {
      ctx.translate(58, 56); ctx.scale(0.55, 0.55);
      drawPastryTray(ctx, pan, { bake: baked ? 1 : 0, rise: baked ? 1 : 0.3, mood: baked ? 'cheer' : 'happy', blink: 0, gloss: baked ? 0.8 : 0 });
    });
  }
  if (pan === 'loaf') {
    return sprite(`pan:loaf:${baked}`, 104, 70, (ctx) => {
      ctx.translate(52, 64); ctx.scale(0.55, 0.55);
      drawTin(ctx, { rise: baked ? 1 : 0.1, bake: baked ? 1 : 0, sunk: false, mood: baked ? 'cheer' : 'happy', blink: 0, pan: 'loaf' });
    });
  }
  if (pan === 'muffin') return decorSprite(baked ? 'muffinTinBaked' : 'muffinTin');
  if (pan === 'sheet') return decorSprite(baked ? 'sheetPanBaked' : 'sheetPan');
  return decorSprite(baked ? 'tinBaked' : 'tin');
}

/** The finished dessert for a recipe: cupcake, cookie, loaf, pastry or cake. */
export function dessertSprite(pan: PanType | undefined): string {
  if (isPastryPan(pan)) {
    return sprite(`dessert:${pan}`, 100, 70, (ctx) => {
      ctx.translate(50, 38); ctx.scale(0.72, 0.72);
      drawPastry(ctx, pan, { color: pastryColor(1), rise: 1, gloss: 0.8, face: true, mood: 'cheer' });
    });
  }
  if (pan === 'loaf') {
    return sprite('dessert:loaf', 100, 80, (ctx) => {
      ctx.translate(50, 70); ctx.scale(0.32, 0.32);
      drawCake(ctx, { crust: '#F0BC5E', frosting: { color: '#FFF6E6', style: 'full' }, frostAnim: 1, decos: [], pan: 'loaf' }, 0);
    });
  }
  return decorSprite(pan === 'muffin' ? 'cupcake' : pan === 'sheet' ? 'cookie' : 'cake');
}

export function decorSprite(id: DecorId): string {
  const d = DECOR[id];
  return sprite(`decor:${id}`, d.w, d.h, (ctx) => { ctx.translate(d.w / 2, d.h - 6); d.draw(ctx); });
}
