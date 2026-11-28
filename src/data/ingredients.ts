/**
 * Ingredient catalogue. Art is keyed by `id` (see art/ingredients.ts) so later
 * stages (bowl prep, mixing, oven) can reuse the exact same illustrations.
 */
export type CoreIngredientId = 'flour' | 'sugar' | 'eggs' | 'butter' | 'salt' | 'hotSauce' | 'vinegar';
/** Core ingredients plus player-requested ones (ids start with "x:"), registered at runtime. */
export type IngredientId = CoreIngredientId | `x:${string}`;

/** How a custom ingredient looks and behaves: powder in a jar, liquid in a bottle, chunks in a bag. */
export type IngredientKind = 'powder' | 'liquid' | 'chunks';

/** A player-requested ingredient that has no hand-drawn art. */
export interface CustomIngredient {
  id: `x:${string}`;
  name: string;
  kind: IngredientKind;
  /** Colour of the ingredient itself (#rrggbb). */
  color: string;
}

export interface Ingredient {
  id: IngredientId;
  name: string;
  /** Short job description used on checklist & summaries. */
  role: string;
  /** Kid-friendly science fact shown when it lands in the cart. */
  fact: string;
  /** Explanation shown when it's picked for a recipe that doesn't need it. */
  whyNot: string;
  /** Set for player-requested ingredients. */
  custom?: CustomIngredient;
}

export const INGREDIENTS: Record<IngredientId, Ingredient> = {
  flour: {
    id: 'flour', name: 'Flour', role: 'Structure',
    fact: 'Flour builds the cake’s structure — its proteins form gluten, a stretchy web that holds the crumb up.',
    whyNot: 'Flour is a baking staple, but this recipe doesn’t need it.',
  },
  sugar: {
    id: 'sugar', name: 'Sugar', role: 'Sweet & tender',
    fact: 'Sugar sweetens, keeps the crumb soft and tender, and helps the top bake golden-brown.',
    whyNot: 'This recipe doesn’t call for sugar.',
  },
  eggs: {
    id: 'eggs', name: 'Eggs', role: 'Bind & lift',
    fact: 'Eggs bind everything together and trap tiny air bubbles that help the sponge rise.',
    whyNot: 'This recipe doesn’t call for eggs.',
  },
  butter: {
    id: 'butter', name: 'Butter', role: 'Rich & moist',
    fact: 'Butter adds flavour and moisture. Beaten with sugar, it holds air pockets that make the cake light.',
    whyNot: 'This recipe doesn’t call for butter.',
  },
  salt: {
    id: 'salt', name: 'Salt', role: 'Seasoning',
    fact: 'Salt sharpens flavours.',
    whyNot: 'Sneaky! Salt looks just like sugar. Our sponge doesn’t list it — always read the label before it goes in the cart.',
  },
  hotSauce: {
    id: 'hotSauce', name: 'Hot Sauce', role: 'Spicy',
    fact: 'Chilli heat comes from capsaicin.',
    whyNot: 'Hot sauce belongs on tacos! Chilli heat would totally drown out a sweet vanilla sponge.',
  },
  vinegar: {
    id: 'vinegar', name: 'Vinegar', role: 'Sour',
    fact: 'Vinegar is an acid.',
    whyNot: 'Vinegar is sour. Some cakes use a splash to fizz with baking soda — but not this one.',
  },
};

export const ALL_INGREDIENTS = Object.keys(INGREDIENTS) as IngredientId[];

/** Adds (or updates) a custom ingredient so every stage can look it up by id. */
export function registerIngredient(c: CustomIngredient, role: string, fact: string) {
  INGREDIENTS[c.id] = {
    id: c.id, name: c.name, role, fact,
    whyNot: `This recipe doesn’t call for ${c.name.toLowerCase()}.`,
    custom: c,
  };
}
