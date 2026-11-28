import type { IngredientId } from '../data/ingredients';
import { RECIPES, registerRecipeIngredients, type Recipe } from '../data/recipes';
import { race } from '../net/RaceSession';

export type ControlMode = 'hand' | 'mouse';
export type StageId = 'grocery' | 'prep' | 'mixing' | 'oven' | 'decorate';

export interface StageResult {
  timeSec: number;
  mistakes: number;
  stars: 1 | 2 | 3;
}

interface StateShape {
  controlMode: ControlMode;
  recipe: Recipe;
  /** Ingredients carried forward from the grocery run into later stages. */
  pantry: IngredientId[];
  /** What went into the mixing bowl during prep (handed to the mixing stage). */
  bowl: { id: IngredientId; amount: number }[];
  /** Batter quality from mixing (handed to the oven stage). */
  batter: { air: number; toughness: number } | null;
  /** The finished bake. */
  cake: { doneness: string; sank: boolean } | null;
  results: Partial<Record<StageId, StageResult>>;
  muted: boolean;
}

type Listener = (s: Readonly<StateShape>, changed: (keyof StateShape)[]) => void;

/** Minimal observable store shared by every stage. */
class GameStore {
  private s: StateShape = {
    controlMode: 'mouse',
    recipe: RECIPES.classicSponge,
    pantry: [],
    bowl: [],
    batter: null,
    cake: null,
    results: {},
    muted: false,
  };
  private listeners = new Set<Listener>();

  get state(): Readonly<StateShape> { return this.s; }

  set(patch: Partial<StateShape>) {
    this.s = { ...this.s, ...patch };
    const changed = Object.keys(patch) as (keyof StateShape)[];
    this.listeners.forEach((l) => l(this.s, changed));
  }

  /** Fresh run from the grocery store, keeping settings like control mode and sound. */
  resetRun() {
    this.set({ pantry: [], bowl: [], batter: null, cake: null, results: {} });
  }

  /** Switch recipe (registering any custom ingredients it brings). */
  setRecipe(r: Recipe) {
    registerRecipeIngredients(r);
    this.set({ recipe: r });
  }

  subscribe(l: Listener) { this.listeners.add(l); return () => this.listeners.delete(l); }

  completeStage(id: StageId, result: StageResult) {
    this.set({ results: { ...this.s.results, [id]: result } });
    race.stageDone(id, result);
  }
}

export const game = new GameStore();
