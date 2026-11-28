import type { IngredientId } from './ingredients';

export interface Recipe {
  id: string;
  name: string;
  blurb: string;
  /** What must end up in the shopping cart. */
  shoppingList: IngredientId[];
  /** Decoys stocked on the grocery shelves. */
  distractors: IngredientId[];
}

export const RECIPES = {
  classicSponge: {
    id: 'classicSponge',
    name: 'Classic Vanilla Sponge',
    blurb: 'A light, golden, bouncy sponge — the perfect first bake.',
    shoppingList: ['flour', 'sugar', 'eggs', 'butter'],
    distractors: ['salt', 'hotSauce', 'vinegar'],
  },
} satisfies Record<string, Recipe>;
