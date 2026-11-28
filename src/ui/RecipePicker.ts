import { sfx } from '../core/audio';
import { checkRecipe } from '../core/gemini';
import type { Recipe } from '../data/recipes';
import { ingredientSprite, panSprite } from '../art/sprites';
import { INGREDIENTS } from '../data/ingredients';
import { panName } from '../data/recipeLook';
import { el } from './dom';

/**
 * "What do you want to bake?" box. Gemini checks the typed recipe; an approved
 * one is handed to `onApproved`, a rejected one asks for a different recipe.
 * Used on the landing page (solo) and by the host in a multiplayer room.
 */
export class RecipePicker {
  readonly root: HTMLDivElement;
  private input: HTMLInputElement;
  private check: HTMLButtonElement;
  private status: HTMLDivElement;
  private preview: HTMLDivElement;
  checking = false;

  constructor(private opts: {
    heading: string;
    onApproved: (r: Recipe) => void;
    /** Called when the approved recipe is withdrawn (rejected or edited). */
    onCleared: () => void;
    /** Show ingredient chips under the box once approved (default true). */
    preview?: boolean;
  }) {
    this.input = el('input', {
      class: 'recipe-input', type: 'text', maxlength: '300',
      placeholder: 'e.g. chocolate cupcakes, lemon drizzle, Victoria sponge…', 'aria-label': 'Your recipe',
    });
    this.check = el('button', { class: 'recipe-check', type: 'button' }, 'Check');
    this.status = el('div', { class: 'control-status recipe-status', role: 'status' });
    this.preview = el('div', { class: 'recipe-preview' });
    this.check.addEventListener('click', () => void this.run());
    this.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') void this.run(); });
    // Editing after an answer means the old verdict no longer applies.
    this.input.addEventListener('input', () => { this.preview.replaceChildren(); this.say('', 'ok'); this.opts.onCleared(); });
    this.root = el('div', { class: 'recipe-pick' },
      el('div', { class: 'control-head' }, opts.heading),
      el('div', { class: 'recipe-row' }, this.input, this.check),
      this.status, this.preview);
  }

  get focused() { return document.activeElement === this.input; }
  focus() { this.input.focus(); }

  private async run() {
    if (this.checking) return;
    const text = this.input.value.trim();
    if (!text) { this.say('Type a recipe you’d like to bake first!', 'bad'); this.input.focus(); return; }
    this.checking = true;
    this.check.disabled = true;
    sfx.unlock(); sfx.click();
    this.say('Chef Bun is reading your recipe…', 'wait');
    const v = await checkRecipe(text);
    this.checking = false;
    this.check.disabled = false;
    if (v.ok) {
      this.say(`Yes, we can make it! ${v.message}`, 'ok');
      this.opts.onApproved(v.recipe);
      if (this.opts.preview !== false) this.preview.replaceChildren(...recipeChips(v.recipe));
    } else {
      this.preview.replaceChildren();
      this.say(`${v.message} Try a different recipe!`, 'bad');
      this.opts.onCleared();
      this.input.select();
    }
  }

  private say(text: string, tone: 'ok' | 'wait' | 'bad') {
    if (text && tone !== 'wait') { if (tone === 'ok') sfx.correct(); else sfx.wrong(); }
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }
}

/** Little ingredient + pan chips summarising a recipe. */
export function recipeChips(r: Recipe): HTMLElement[] {
  const chip = (src: string, label: string) => el('span', { class: 'recipe-chip' }, el('img', { src, alt: '' }), el('span', {}, label));
  return [
    ...r.prepSteps.map((st) => chip(ingredientSprite(st.id), `${INGREDIENTS[st.id].name} ${st.display}`)),
    chip(panSprite(r.pan, true), `${r.bake.temp}°C · ${panName(r.pan)}`),
  ];
}
