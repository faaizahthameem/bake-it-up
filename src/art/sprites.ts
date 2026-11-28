import { renderToCanvas } from '../core/canvas';
import type { IngredientId } from '../data/ingredients';
import { INGREDIENT_ART, drawIngredient } from './ingredients';
import { drawMascot, drawCupcake, drawStrawberry, drawCookie, drawDonut, drawWhisk } from './props';
import { drawSpatula, drawBatterIcon } from './mixing';
import { drawOven, drawTin } from './oven';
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
  const a = INGREDIENT_ART[id];
  const w = a.w + 16, h = a.h + 18;
  return sprite(`ing:${id}:${mood ?? ''}`, w, h, (ctx) => drawIngredient(ctx, id, w / 2, h - 6, 1, { t: 0.5, mood, blink: 0 }));
}

export function mascotSprite(mood: Mood = 'happy'): string {
  return sprite(`mascot:${mood}`, 150, 170, (ctx) => { ctx.translate(75, 166); drawMascot(ctx, mood, 0, 0); });
}

export type DecorId = 'cupcake' | 'strawberry' | 'cookie' | 'donut' | 'whisk' | 'spatula' | 'batter' | 'oven' | 'tin' | 'tinBaked';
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
};

export function decorSprite(id: DecorId): string {
  const d = DECOR[id];
  return sprite(`decor:${id}`, d.w, d.h, (ctx) => { ctx.translate(d.w / 2, d.h - 6); d.draw(ctx); });
}
