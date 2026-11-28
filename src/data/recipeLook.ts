/**
 * How a recipe looks: batter / sponge / crust colours shifted by its extra
 * ingredients (cocoa makes it brown, matcha green…), and which extras stay
 * visible as speckles (chocolate chips, blueberries). Shared by mixing, the
 * oven and decorating so every stage shows the same bake.
 */
import { INGREDIENTS } from './ingredients';
import type { Recipe, PanType } from './recipes';

/** How strongly each kind of extra colours the batter, per gram relative to the flour. */
const KIND_WEIGHT = { powder: 1.6, liquid: 0.45, chunks: 0.12 } as const;

const parse = (c: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const r = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(c);
  return r ? [+r[1], +r[2], +r[3]] : [217, 179, 140];
};
const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** Blend two colours (any #rrggbb / rgb()) → #rrggbb. */
export function blend(a: string, b: string, t: number) {
  const pa = parse(a), pb = parse(b);
  return hex(pa.map((v, i) => v + (pb[i] - v) * t));
}

export interface RecipeLook {
  /** Colour the extras push the batter towards, or null for a plain bake. */
  tint: string | null;
  /** 0..0.75 — how far towards `tint` to shift batter/sponge colours. */
  strength: number;
  /** Colours of extras that stay visible as speckles (chips, berries, nuts). */
  speckles: string[];
}

const cache = new WeakMap<Recipe, RecipeLook>();

export function recipeLook(recipe: Recipe): RecipeLook {
  const hit = cache.get(recipe);
  if (hit) return hit;
  const flour = recipe.prepSteps.find((s) => s.id === 'flour')?.amount ?? 175;
  let wSum = 0;
  let rgb = [0, 0, 0];
  const speckles: string[] = [];
  for (const st of recipe.prepSteps) {
    const c = INGREDIENTS[st.id]?.custom;
    if (!c) continue;
    if (c.kind === 'chunks') speckles.push(c.color);
    const w = (st.amount / flour) * KIND_WEIGHT[c.kind];
    const p = parse(c.color);
    rgb = rgb.map((v, i) => v + p[i] * w);
    wSum += w;
  }
  const look: RecipeLook = wSum > 0
    ? { tint: hex(rgb.map((v) => v / wSum)), strength: Math.min(0.75, wSum), speckles }
    : { tint: null, strength: 0, speckles };
  cache.set(recipe, look);
  return look;
}

/** Shift a base batter/sponge/crust colour by the recipe's extras. */
export function tinted(base: string, look: RecipeLook, scale = 1) {
  return look.tint ? blend(base, look.tint, look.strength * scale) : base;
}

/** "cupcakes" / "cookies" / "cake", for friendly text. */
export const bakeNoun = (recipe: Recipe) => (recipe.pan === 'muffin' ? 'cupcakes' : recipe.pan === 'sheet' ? 'cookies' : 'cake');
/** One of them: "cupcake" / "cookie" / "cake". */
export const bakeOne = (recipe: Recipe) => (recipe.pan === 'muffin' ? 'cupcake' : recipe.pan === 'sheet' ? 'cookie' : 'cake');
/** The pan's name: "muffin tray" / "baking sheet" / "cake tin". */
export const panName = (pan: PanType | undefined) => (pan === 'muffin' ? 'muffin tray' : pan === 'sheet' ? 'baking sheet' : 'cake tin');
