import { el } from '../../ui/dom';
import { ingredientSprite } from '../../art/sprites';
import { INGREDIENTS, type IngredientId } from '../../data/ingredients';
import type { Recipe } from '../../data/recipes';
import type { ControlMode } from '../../core/GameState';

const ICON_UNDO = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10a6 6 0 010 12h-3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const ICON_HOME = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" stroke-linejoin="round"/></svg>';

export interface HudHandlers { onUndo(): void; onHome(): void; onReplay(): void }

/** DOM layer for the Grocery Aisle: shopping list, timer, undo, coach and results. */
export class GroceryHud {
  readonly root: HTMLDivElement;
  private rows = new Map<IngredientId, HTMLLIElement>();
  private bar: HTMLElement;
  private count: HTMLElement;
  private timer: HTMLElement;
  private undo: HTMLButtonElement;
  private coach: HTMLDivElement;
  private total: number;

  constructor(parent: HTMLElement, recipe: Recipe, private h: HudHandlers) {
    this.total = recipe.shoppingList.length;
    const list = el('ul', { class: 'sl-items' });
    for (const id of recipe.shoppingList) {
      const li = el('li', { class: 'sl-item', 'data-id': id },
        el('span', { class: 'sl-thumb' }, el('img', { src: ingredientSprite(id), alt: '' })),
        el('span', { class: 'sl-name' }, INGREDIENTS[id].name),
        el('span', { class: 'sl-check', html: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
      this.rows.set(id, li);
      list.append(li);
    }
    this.bar = el('i');
    this.count = el('span', { class: 'sl-count' }, `0/${this.total}`);
    const shoplist = el('div', { class: 'shoplist', 'data-ui': '' },
      el('div', { class: 'sl-tape' }),
      el('div', { class: 'sl-head' }, el('span', { class: 'sl-kicker' }, 'Shopping list'), el('span', { class: 'sl-recipe' }, recipe.name)),
      list,
      el('div', { class: 'sl-progress' }, el('div', { class: 'sl-bar' }, this.bar), this.count));

    const home = el('button', { class: 'icon-btn home-btn', type: 'button', 'aria-label': 'Back to menu', html: ICON_HOME });
    home.addEventListener('click', () => this.h.onHome());
    this.timer = el('span', {}, '0:00');
    const stagePill = el('div', { class: 'stage-pill', 'data-ui': '' },
      el('b', {}, 'Stage 1'), el('span', {}, 'Grocery Aisle Run'));
    const timerPill = el('div', { class: 'timer-pill', 'data-ui': '' }, el('span', { class: 'tp-icon', html: ICON_CLOCK }), this.timer);

    this.undo = el('button', { class: 'undo-btn', type: 'button', 'aria-label': 'Undo last item', html: `${ICON_UNDO}<span>Undo</span>` });
    this.undo.disabled = true;
    this.undo.addEventListener('click', () => this.h.onUndo());

    this.coach = el('div', { class: 'coach', 'aria-live': 'polite' });

    this.root = el('div', { class: 'grocery-hud' },
      el('div', { class: 'hud-top-left' }, home, stagePill),
      shoplist,
      el('div', { class: 'hud-top-right' }, timerPill),
      this.undo,
      this.coach);
    parent.append(this.root);
  }

  setChecked(id: IngredientId, on: boolean) {
    const li = this.rows.get(id);
    if (!li) return;
    if (li.classList.contains('done') === on) return;
    li.classList.toggle('done', on);
    li.classList.remove('pop');
    void li.offsetWidth;
    if (on) li.classList.add('pop');
  }

  nudge(id: IngredientId) {
    const li = this.rows.get(id);
    if (!li) return;
    li.classList.remove('nudge'); void li.offsetWidth; li.classList.add('nudge');
  }

  setProgress(n: number) {
    this.bar.style.width = `${(n / this.total) * 100}%`;
    this.count.textContent = `${n}/${this.total}`;
  }

  setTimer(sec: number) {
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    this.timer.textContent = `${m}:${s.toString().padStart(2, '0')}`;
  }

  setUndo(enabled: boolean, urgent: boolean) {
    this.undo.disabled = !enabled;
    this.undo.classList.toggle('urgent', urgent);
  }

  placeUndo(x: number, y: number) {
    this.undo.style.left = `${x}px`;
    this.undo.style.top = `${y}px`;
  }

  showCoach(mode: ControlMode) {
    this.coach.innerHTML = mode === 'hand'
      ? `<div class="coach-anim hand"><i></i><i></i></div><div><b>Pinch</b> to grab · <b>open</b> your hand to drop</div>`
      : `<div class="coach-anim mouse"><i></i></div><div><b>Click &amp; drag</b> ingredients into the cart</div>`;
    this.coach.classList.add('show');
  }
  hideCoach() { this.coach.classList.remove('show'); }

  showResult(r: { stars: number; timeSec: number; mistakes: number; items: IngredientId[] }) {
    const m = Math.floor(r.timeSec / 60), s = Math.floor(r.timeSec % 60);
    const stars = el('div', { class: 'rc-stars' });
    for (let i = 0; i < 3; i++) {
      const st = el('span', { class: `rc-star ${i < r.stars ? 'on' : ''}`, html: STAR });
      st.style.animationDelay = `${0.35 + i * 0.18}s`;
      stars.append(st);
    }
    const basket = el('ul', { class: 'rc-basket' });
    r.items.forEach((id, i) => {
      const li = el('li', {},
        el('img', { src: ingredientSprite(id, 'cheer'), alt: '' }),
        el('b', {}, INGREDIENTS[id].name),
        el('small', {}, INGREDIENTS[id].role));
      li.style.animationDelay = `${0.8 + i * 0.1}s`;
      basket.append(li);
    });
    const replay = el('button', { class: 'btn-soft', type: 'button' }, 'Shop again');
    replay.addEventListener('click', () => this.h.onReplay());
    const menu = el('button', { class: 'btn-soft', type: 'button' }, 'Main menu');
    menu.addEventListener('click', () => this.h.onHome());
    const next = el('button', { class: 'btn-next', type: 'button', disabled: '' },
      el('span', {}, 'Next: Kitchen Bowl Prep'), el('small', {}, 'Coming soon'));

    const verdict = r.mistakes === 0 ? 'Perfect shop — not a single wrong pick!' : r.mistakes <= 2 ? 'Great shopping! You spotted the sneaky ones.' : 'You got there! Read those labels carefully next time.';
    const card = el('div', { class: 'result-card', role: 'dialog', 'aria-label': 'Stage complete' },
      el('div', { class: 'rc-ribbon' }, 'Basket complete!'),
      stars,
      el('p', { class: 'rc-verdict' }, verdict),
      el('div', { class: 'rc-stats' },
        el('div', {}, el('b', {}, `${m}:${s.toString().padStart(2, '0')}`), el('small', {}, 'time')),
        el('div', {}, el('b', {}, String(r.mistakes)), el('small', {}, r.mistakes === 1 ? 'wrong pick' : 'wrong picks'))),
      basket,
      el('div', { class: 'rc-actions' }, menu, replay, next));
    const wrap = el('div', { class: 'result-wrap', 'data-ui': '' }, card);
    this.root.append(wrap);
  }

  destroy() { this.root.remove(); }
}
