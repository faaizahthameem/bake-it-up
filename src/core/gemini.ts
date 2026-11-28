/**
 * Ask Gemini whether a player's recipe can be baked in this game, and if so turn
 * it into a playable Recipe.
 *
 * Two methods are supported, picked by the bake's shape:
 *  - Creaming (cakes, loaf cakes, cupcakes, cookies): butter → sugar → eggs →
 *    extras → flour, then mix and fold (cookies are scooped onto a sheet).
 *  - Laminated pastry (croissants, pains au chocolat, danishes): a yeasted dough
 *    of flour, sugar, salt, yeast and milk, with butter folded in as layers.
 * Extras get generated art. Everything Gemini returns is validated and clamped
 * here so a bad reply can't break a stage.
 *
 * NOTE: the key is read from VITE_GEMINI_API_KEY (.env.local, git-ignored). Vite
 * inlines it into the browser bundle, so anyone who opens a deployed build can
 * read it — fine for local play, but proxy through a server before shipping.
 */
import type { Recipe, PrepStep, PanType, PastryShape } from '../data/recipes';
import { RECIPES, PASTRY_STEPS, isPastryPan, registerRecipeIngredients } from '../data/recipes';
import { INGREDIENTS, registerIngredient, type IngredientId, type IngredientKind } from '../data/ingredients';
import { callGemini, MAX_EXTRAS } from './geminiCall';

// Only dev builds may carry a key; production code must never contain it (it uses /api/recipe).
const KEY = import.meta.env.DEV ? (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) : undefined;
export type RecipeVerdict =
  | { ok: true; recipe: Recipe; message: string }
  | { ok: false; message: string };

/**
 * Local dev calls Gemini directly with the key from .env.local. The deployed
 * site has no key in its code: it asks our own /api/recipe function, which
 * keeps GEMINI_API_KEY on the server.
 */
export const geminiEnabled = () => !!KEY || import.meta.env.PROD;

async function askGemini(text: string): Promise<Record<string, unknown>> {
  if (KEY) return callGemini(KEY, text);
  const res = await fetch('/api/recipe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Recipe service HTTP ${res.status}`);
  return res.json();
}

const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const str = (v: unknown, max: number, dflt: string) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  return (s || dflt).slice(0, max);
};
const round5 = (g: number) => Math.round(g / 5) * 5;

/** Name → core ingredient, so "salt" from Gemini uses the real salt art and shelf item. */
const CORE_BY_NAME: Record<string, IngredientId> = {
  flour: 'flour', 'plain flour': 'flour', 'self-raising flour': 'flour', sugar: 'sugar', 'caster sugar': 'sugar',
  egg: 'eggs', eggs: 'eggs', butter: 'butter', salt: 'salt', vinegar: 'vinegar', 'hot sauce': 'hotSauce',
};
const KINDS: IngredientKind[] = ['powder', 'liquid', 'chunks'];
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'extra';
const hexOr = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim() : d);

/** Turn Gemini's extras into prep steps, registering any new ingredients. */
function extraSteps(raw: unknown, max = MAX_EXTRAS, pastry = false): PrepStep[] {
  if (!Array.isArray(raw)) return [];
  const out: PrepStep[] = [];
  const seen = new Set<string>();
  for (const e of raw.slice(0, max + 2)) {
    if (out.length >= max || !e || typeof e !== 'object') continue;
    const x = e as Record<string, unknown>;
    const name = str(x.name, 14, '');
    if (!name) continue;
    const core = CORE_BY_NAME[name.toLowerCase()];
    if (core && ['flour', 'sugar', 'eggs', 'butter'].includes(core)) continue; // already in every recipe
    let id: IngredientId;
    if (core) id = core;
    else {
      id = `x:${slug(name)}`;
      const kind = KINDS.includes(x.kind as IngredientKind) ? (x.kind as IngredientKind) : 'powder';
      registerIngredient(
        { id, name, kind, color: hexOr(x.color, '#D9B38C') },
        str(x.role, 18, 'Flavour'),
        str(x.fact, 200, `${name} adds its own special touch to the bake.`),
      );
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const amount = clampInt(x.grams, pastry ? 2 : 5, 250, 50);
    const known = pastry ? PASTRY_STEPS[(id === 'salt' ? 'salt' : name.toLowerCase()) as keyof typeof PASTRY_STEPS] : undefined;
    const ing = INGREDIENTS[id];
    out.push({
      id, action: 'pour', amount, tolerance: Math.max(3, Math.round(amount * 0.12)), display: `${amount} g`,
      why: known?.why ?? str(x.why, 200, pastry ? `${ing.name} gets mixed into the dough.` : `${ing.name} goes in after the eggs and before the flour, so it mixes in evenly.`),
      done: known?.done ?? ing.fact,
    });
  }
  return out;
}

const SHAPE_TO_PAN: Record<string, PanType> = {
  cake: 'round', round: 'round', loaf: 'loaf', cupcakes: 'muffin', muffin: 'muffin', cookies: 'sheet', sheet: 'sheet',
  croissant: 'croissant', painAuChocolat: 'painAuChocolat', danish: 'danish',
};

/** Laminated pastry: yeasted dough in the bowl; butter (layers) and eggs (wash) are bought but used later. */
function toPastry(r: Record<string, unknown>, pan: PastryShape): Recipe {
  const base = RECIPES.croissants;
  registerRecipeIngredients(base);
  const flour = round5(clampInt(r.flourGrams, 150, 500, 250));
  const sugar = Math.max(5, round5(clampInt(r.sugarGrams, 5, 80, 30)));
  const extras = extraSteps(r.extras, MAX_EXTRAS + 1, true);
  // Every pastry needs salt, yeast and milk — fill in any Gemini forgot.
  for (const def of base.prepSteps.filter((st) => ['salt', 'x:yeast', 'x:milk'].includes(st.id))) {
    if (!extras.some((e) => e.id === def.id)) extras.push({ ...def });
  }
  // Dry ingredients first, liquids last so they bring the dough together.
  const kindOf = (st: PrepStep) => INGREDIENTS[st.id]?.custom?.kind ?? 'powder';
  extras.sort((a, b) => (kindOf(a) === 'liquid' ? 1 : 0) - (kindOf(b) === 'liquid' ? 1 : 0));
  const pick = (id: 'flour' | 'sugar') => base.prepSteps.find((st) => st.id === id)!;
  const prepSteps: PrepStep[] = [
    { ...pick('flour'), amount: flour, tolerance: Math.max(8, Math.round(flour * 0.06)), display: `${flour} g` },
    { ...pick('sugar'), amount: sugar, tolerance: Math.max(3, Math.round(sugar * 0.15)), display: `${sugar} g` },
    ...extras,
  ];
  const shoppingList = [...prepSteps.map((st) => st.id), 'butter', 'eggs'] as IngredientId[];
  const customs = prepSteps.flatMap((st) => {
    const ing = INGREDIENTS[st.id];
    return ing.custom ? [{ c: ing.custom, role: ing.role, fact: ing.fact }] : [];
  });
  const temp = Math.round(clampInt(r.ovenTempC, 180, 220, 200) / 5) * 5;
  const mins = clampInt(r.bakeMinutes, 10, 30, 18);
  const dflt = pan === 'danish' ? 'Fruit Danishes' : pan === 'painAuChocolat' ? 'Pain au Chocolat' : 'Butter Croissants';
  return {
    ...base,
    id: 'custom',
    pan,
    butterBlock: round5(clampInt(r.butterGrams, 80, 350, 150)),
    name: str(r.name, 32, dflt),
    blurb: str(r.blurb, 140, base.blurb),
    shoppingList,
    customs,
    distractors: ['salt', 'hotSauce', 'vinegar'].filter((id) => !shoppingList.includes(id as IngredientId)) as IngredientId[],
    prepSteps,
    bake: {
      temp, tempTol: 10,
      done: [Math.max(6, mins - 3), mins + 3] as [number, number],
      dry: mins + 7,
      earliestPeek: Math.max(4, Math.round(mins * 0.55)),
    },
  };
}

/** Build a full Recipe from Gemini's numbers, reusing the sponge's teaching text. */
function toRecipe(r: Record<string, unknown>): Recipe {
  const pan = SHAPE_TO_PAN[String(r.shape ?? r.pan ?? '')] ?? 'round';
  if (isPastryPan(pan)) return toPastry(r, pan);
  const base = RECIPES.classicSponge;
  const butter = round5(clampInt(r.butterGrams, 50, 350, 175));
  const sugar = round5(clampInt(r.sugarGrams, 50, 350, 175));
  const eggs = clampInt(r.eggs, 1, 6, 3);
  const flour = round5(clampInt(r.flourGrams, 50, 350, 175));
  const temp = Math.round(clampInt(r.ovenTempC, 150, 210, 180) / 5) * 5;
  const mins = clampInt(r.bakeMinutes, 10, 60, 24);
  const amounts = { butter, sugar, eggs, flour } as const;
  const core = base.prepSteps.map((st): PrepStep => {
    const amount = amounts[st.id as keyof typeof amounts] ?? st.amount;
    return { ...st, amount, display: st.action === 'crack' ? `× ${amount}` : `${amount} g` };
  });
  const extras = extraSteps(r.extras);
  // Extras go after the eggs and before the flour.
  const flourAt = core.findIndex((st) => st.id === 'flour');
  const prepSteps = [...core.slice(0, flourAt), ...extras, ...core.slice(flourAt)];
  const shoppingList = prepSteps.map((st) => st.id);
  const customs = prepSteps.flatMap((st) => {
    const ing = INGREDIENTS[st.id];
    return ing.custom ? [{ c: ing.custom, role: ing.role, fact: ing.fact }] : [];
  });
  return {
    ...base,
    id: 'custom',
    name: str(r.name, 32, 'My Special Cake'),
    blurb: str(r.blurb, 140, 'Your very own bake!'),
    pan,
    spongeColor: hexOr(r.spongeColor, '') || undefined,
    shoppingList,
    customs,
    distractors: base.distractors.filter((id) => !shoppingList.includes(id)),
    prepSteps,
    bake: {
      temp, tempTol: 10,
      done: [Math.max(6, mins - 3), mins + 3] as [number, number],
      dry: mins + 8,
      earliestPeek: Math.max(4, Math.round(mins * 0.6)),
    },
  };
}

/** Check a free-text recipe. Never throws: failures come back as ok=false with a friendly message. */
export async function checkRecipe(text: string): Promise<RecipeVerdict> {
  if (!geminiEnabled()) return { ok: false, message: 'Recipe checking is switched off (no Gemini key set).' };
  if (!text.trim()) return { ok: false, message: 'Type a recipe first!' };
  try {
    const r = await askGemini(text);
    const message = str(r.message, 300, '');
    if (r.possible !== true) {
      return { ok: false, message: message || 'We can’t make that one in this kitchen. Try another recipe!' };
    }
    const recipe = toRecipe(r);
    return { ok: true, recipe, message: message || `Yes! We can bake a ${recipe.name}.` };
  } catch {
    return { ok: false, message: 'Chef Bun couldn’t reach the recipe book just now. Please try again in a moment.' };
  }
}
