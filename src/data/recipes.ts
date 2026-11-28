import { registerIngredient, type IngredientId, type CustomIngredient } from './ingredients';

export type PrepAction = 'place' | 'pour' | 'crack';

/** Laminated pastry shapes — each bakes on a baking tray. */
export const PASTRY_PANS = ['croissant', 'painAuChocolat', 'danish'] as const;
export type PastryShape = (typeof PASTRY_PANS)[number];

/**
 * What the bake goes into, which also decides its shape:
 * round cake tin, loaf tin, muffin tray (cupcakes), baking sheet (cookies),
 * or a pastry tray of croissants / pains au chocolat / danishes.
 */
export type PanType = 'round' | 'loaf' | 'muffin' | 'sheet' | PastryShape;

/** How a bake is made — decides which stages it goes through. */
export type BakeFamily = 'cake' | 'cookie' | 'pastry';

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
  /** Shape / pan of the bake (default round cake tin). */
  pan?: PanType;
  /** Optional crumb colour override (#rrggbb), e.g. red velvet or matcha. */
  spongeColor?: string;
  /** Pastries: grams of cold butter folded in as layers (not weighed into the bowl). */
  butterBlock?: number;
  /** Definitions of any player-requested ingredients, so the recipe can be sent to other players. */
  customs?: { c: CustomIngredient; role: string; fact: string }[];
  blurb: string;
  /** What must end up in the shopping cart. */
  shoppingList: IngredientId[];
  /** Decoys stocked on the grocery shelves. */
  distractors: IngredientId[];
  /** Ordered bowl-prep steps. */
  prepSteps: PrepStep[];
  /** Oven settings. Minutes are real baking minutes (the game clock is sped up). */
  bake: { temp: number; tempTol: number; done: [number, number]; dry: number; earliestPeek: number };
}

export const isPastryPan = (pan: PanType | undefined): pan is PastryShape => (PASTRY_PANS as readonly string[]).includes(pan ?? '');

export function bakeFamily(r: Pick<Recipe, 'pan'>): BakeFamily {
  if (isPastryPan(r.pan)) return 'pastry';
  return r.pan === 'sheet' ? 'cookie' : 'cake';
}

/** Scene that follows bowl prep: pastries are laminated & shaped, everything else is mixed. */
export const mixStageFor = (r: Pick<Recipe, 'pan'>) => (bakeFamily(r) === 'pastry' ? 'laminate' : 'mixing');

// ------------------------------------------------------------------ shared teaching text
const CAKE_STEPS = {
  butter: {
    why: 'Butter goes in first — it’s the base we’ll cream with the sugar.',
    done: 'Soft butter is the foundation of a creamed cake. Beaten with sugar, it traps millions of tiny air bubbles.',
  },
  sugar: {
    why: 'Sugar goes in right after the butter, so the two can be creamed together until light and fluffy.',
    done: 'Bakers weigh instead of using cups — a scale is far more accurate, so your cake turns out the same every time.',
  },
  eggs: {
    why: 'Eggs come after the butter and sugar are in — added too early, the mixture can split.',
    done: 'Cracking eggs one at a time means a stray bit of shell is easy to fish out before it reaches the batter.',
  },
  flour: {
    why: 'Flour always goes in last! Adding it early means more mixing, which builds gluten and makes a tough, chewy cake.',
    done: 'Flour goes in last and gets folded in gently, so the gluten stays relaxed and the sponge stays tender.',
  },
};

export const PASTRY_STEPS = {
  flour: {
    why: 'Pastry dough starts with the flour — everything else gets mixed into it.',
    done: 'Strong flour has lots of protein, so the dough is stretchy enough to roll into thin, even layers.',
  },
  sugar: {
    why: 'A little sugar goes in with the flour to feed the yeast and help the pastry brown.',
    done: 'Just a spoonful of sugar — pastry isn’t meant to be as sweet as cake.',
  },
  salt: {
    why: 'Salt goes in with the dry ingredients so it spreads evenly through the dough.',
    done: 'A pinch of salt makes the buttery flavour pop and keeps the yeast from racing ahead.',
  },
  yeast: {
    why: 'Yeast goes in with the dry ingredients, before the liquid wakes it up.',
    done: 'Yeast is a tiny living thing — it eats sugar and puffs out gas that makes the pastry rise.',
  },
  milk: {
    why: 'The milk goes in last to bring all the dry ingredients together into a dough.',
    done: 'Warm milk wakes up the yeast and turns the flour into a soft, smooth dough.',
  },
};

const step = (id: IngredientId, action: PrepAction, amount: number, text: { why: string; done: string }, tolerance?: number): PrepStep => ({
  id, action, amount, tolerance, display: action === 'crack' ? `× ${amount}` : `${amount} g`, ...text,
});

const custom = (id: `x:${string}`, name: string, kind: CustomIngredient['kind'], color: string, role: string, fact: string) => ({ c: { id, name, kind, color }, role, fact });

// ------------------------------------------------------------------ built-in recipes
export const RECIPES = {
  classicSponge: {
    id: 'classicSponge',
    name: 'Classic Vanilla Sponge',
    blurb: 'A light, golden, bouncy sponge — the perfect first bake.',
    shoppingList: ['flour', 'sugar', 'eggs', 'butter'],
    distractors: ['salt', 'hotSauce', 'vinegar'],
    bake: { temp: 180, tempTol: 10, done: [21, 27], dry: 32, earliestPeek: 14 },
    prepSteps: [
      step('butter', 'place', 175, CAKE_STEPS.butter),
      step('sugar', 'pour', 175, CAKE_STEPS.sugar, 12),
      step('eggs', 'crack', 3, CAKE_STEPS.eggs),
      step('flour', 'pour', 175, CAKE_STEPS.flour, 12),
    ],
  },
  lemonLoaf: {
    id: 'lemonLoaf',
    name: 'Lemon Drizzle Loaf',
    pan: 'loaf',
    blurb: 'A zingy, buttery loaf soaked in sweet lemon drizzle.',
    customs: [custom('x:lemon-juice', 'Lemon Juice', 'liquid', '#F6E05E', 'Zingy', 'Lemon juice is acidic — it gives the loaf a bright, fresh tang.')],
    shoppingList: ['butter', 'sugar', 'eggs', 'x:lemon-juice', 'flour'],
    distractors: ['salt', 'hotSauce', 'vinegar'],
    bake: { temp: 170, tempTol: 10, done: [40, 48], dry: 54, earliestPeek: 28 },
    prepSteps: [
      step('butter', 'place', 175, CAKE_STEPS.butter),
      step('sugar', 'pour', 175, CAKE_STEPS.sugar, 12),
      step('eggs', 'crack', 3, CAKE_STEPS.eggs),
      { ...step('x:lemon-juice', 'pour', 40, { why: 'The lemon goes in after the eggs and before the flour, so it mixes in evenly.', done: 'Lemon juice is acidic — it gives the loaf a bright, fresh tang.' }, 6) },
      step('flour', 'pour', 175, CAKE_STEPS.flour, 12),
    ],
  },
  chocChipCookies: {
    id: 'chocChipCookies',
    name: 'Choc Chip Cookies',
    pan: 'sheet',
    blurb: 'Chewy, golden cookies packed with melty chocolate chips.',
    customs: [custom('x:choc-chips', 'Choc Chips', 'chunks', '#5A3A2E', 'Chocolatey', 'Chocolate chips hold their shape in the oven, so you get melty pockets in every bite.')],
    shoppingList: ['butter', 'sugar', 'eggs', 'x:choc-chips', 'flour'],
    distractors: ['salt', 'hotSauce', 'vinegar'],
    bake: { temp: 180, tempTol: 10, done: [10, 14], dry: 18, earliestPeek: 6 },
    prepSteps: [
      step('butter', 'place', 115, CAKE_STEPS.butter),
      step('sugar', 'pour', 150, CAKE_STEPS.sugar, 12),
      step('eggs', 'crack', 1, CAKE_STEPS.eggs),
      step('x:choc-chips', 'pour', 120, { why: 'Chips go in after the eggs and before the flour, so they spread through the dough.', done: 'Chocolate chips hold their shape in the oven, so you get melty pockets in every bite.' }, 12),
      step('flour', 'pour', 200, CAKE_STEPS.flour, 12),
    ],
  },
  croissants: {
    id: 'croissants',
    name: 'Butter Croissants',
    pan: 'croissant',
    butterBlock: 150,
    blurb: 'Flaky, golden crescents with hundreds of buttery layers.',
    customs: [
      custom('x:yeast', 'Yeast', 'powder', '#E8D9B0', 'Rise', 'Yeast is a tiny living thing — it eats sugar and puffs out gas that makes the pastry rise.'),
      custom('x:milk', 'Milk', 'liquid', '#FFFDF5', 'Dough', 'Warm milk wakes up the yeast and turns the flour into a soft, smooth dough.'),
    ],
    shoppingList: ['flour', 'sugar', 'salt', 'x:yeast', 'x:milk', 'butter', 'eggs'],
    distractors: ['hotSauce', 'vinegar'],
    bake: { temp: 200, tempTol: 10, done: [15, 20], dry: 25, earliestPeek: 9 },
    prepSteps: [
      step('flour', 'pour', 250, PASTRY_STEPS.flour, 15),
      step('sugar', 'pour', 30, PASTRY_STEPS.sugar, 5),
      step('salt', 'pour', 5, PASTRY_STEPS.salt, 2),
      step('x:yeast', 'pour', 7, PASTRY_STEPS.yeast, 2),
      step('x:milk', 'pour', 140, PASTRY_STEPS.milk, 12),
    ],
  },
} satisfies Record<string, Recipe>;

export type RecipeKey = keyof typeof RECIPES;

/** Make sure every custom ingredient a recipe uses is registered (e.g. after receiving it from a host). */
export function registerRecipeIngredients(r: Recipe) {
  for (const x of r.customs ?? []) registerIngredient(x.c, x.role, x.fact);
}

for (const r of Object.values(RECIPES)) registerRecipeIngredients(r as Recipe);
