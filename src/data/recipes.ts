import { registerIngredient, type IngredientId, type CustomIngredient } from './ingredients';

export type PrepAction = 'place' | 'pour' | 'crack';

/** What the bake goes into: round cake tin, muffin tray (cupcakes) or baking sheet (cookies). */
export type PanType = 'round' | 'muffin' | 'sheet';

export interface PrepStep {
  id: IngredientId;
  action: PrepAction;
  /** grams for place/pour, count for crack */
  amount: number;
  /** ± grams accepted for pours */
  tolerance?: number;
  /** Shown on the recipe strip, e.g. "175 g" or "× 3". */
  display: string;
  /** Why this step happens at this point — shown if done out of order. */
  why: string;
  /** Science fact shown when the step is completed. */
  done: string;
}

export interface Recipe {
  id: string;
  name: string;
  /** Round cake tin (default), muffin tray for cupcakes/muffins, baking sheet for cookies. */
  pan?: PanType;
  /** Definitions of any player-requested ingredients, so the recipe can be sent to other players. */
  customs?: { c: CustomIngredient; role: string; fact: string }[];
  blurb: string;
  /** What must end up in the shopping cart. */
  shoppingList: IngredientId[];
  /** Decoys stocked on the grocery shelves. */
  distractors: IngredientId[];
  /** Ordered bowl-prep steps (creaming method). */
  prepSteps: PrepStep[];
  /** Oven settings. Minutes are real baking minutes (the game clock is sped up). */
  bake: { temp: number; tempTol: number; done: [number, number]; dry: number; earliestPeek: number };
}

export const RECIPES = {
  classicSponge: {
    id: 'classicSponge',
    name: 'Classic Vanilla Sponge',
    blurb: 'A light, golden, bouncy sponge — the perfect first bake.',
    shoppingList: ['flour', 'sugar', 'eggs', 'butter'],
    distractors: ['salt', 'hotSauce', 'vinegar'],
    bake: { temp: 180, tempTol: 10, done: [21, 27], dry: 32, earliestPeek: 14 },
    prepSteps: [
      {
        id: 'butter', action: 'place', amount: 175, display: '175 g',
        why: 'Butter goes in first — it’s the base we’ll cream with the sugar.',
        done: 'Soft butter is the foundation of a creamed cake. Beaten with sugar, it traps millions of tiny air bubbles.',
      },
      {
        id: 'sugar', action: 'pour', amount: 175, tolerance: 12, display: '175 g',
        why: 'Sugar goes in right after the butter, so the two can be creamed together until light and fluffy.',
        done: 'Bakers weigh instead of using cups — a scale is far more accurate, so your cake turns out the same every time.',
      },
      {
        id: 'eggs', action: 'crack', amount: 3, display: '× 3',
        why: 'Eggs come after the butter and sugar are in — added too early, the mixture can split.',
        done: 'Cracking eggs one at a time means a stray bit of shell is easy to fish out before it reaches the batter.',
      },
      {
        id: 'flour', action: 'pour', amount: 175, tolerance: 12, display: '175 g',
        why: 'Flour always goes in last! Adding it early means more mixing, which builds gluten and makes a tough, chewy cake.',
        done: 'Flour goes in last and gets folded in gently, so the gluten stays relaxed and the sponge stays tender.',
      },
    ],
  },
} satisfies Record<string, Recipe>;

/** Make sure every custom ingredient a recipe uses is registered (e.g. after receiving it from a host). */
export function registerRecipeIngredients(r: Recipe) {
  for (const x of r.customs ?? []) registerIngredient(x.c, x.role, x.fact);
}
