import { sfx } from '../core/audio';
import { input } from '../core/input/InputController';
import { bakeFamily, type Recipe } from '../data/recipes';
import { INGREDIENTS, type IngredientId } from '../data/ingredients';
import { panName, bakeNoun } from '../data/recipeLook';
import { ingredientSprite, panSprite, mascotSprite, dessertSprite } from '../art/sprites';
import { el } from './dom';

const ICON_BOOK = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 004 20.5z" fill="var(--pink)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5a1.5 1.5 0 011.5 1.5z" fill="var(--mint)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M11 4h2v15h-2z" fill="currentColor"/></svg>';
const ARROW = (d: 'l' | 'r') => `<svg viewBox="0 0 24 24" width="28" height="28"><path d="${d === 'r' ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'}" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SWIPE = 70;

/** Button that opens the recipe book for whatever `getRecipe()` returns. */
export function recipeBookButton(getRecipe: () => Recipe): HTMLButtonElement {
  const b = el('button', { class: 'btn-book', type: 'button', html: `${ICON_BOOK}<span>Recipe book</span>` });
  b.addEventListener('click', () => { sfx.unlock(); sfx.click(); RecipeBook.open(getRecipe()); });
  return b;
}

interface Step { text: string; tip?: string; img?: string }

/** Builds the method from the recipe data the game itself uses, following the bake's family. */
function methodSteps(r: Recipe): Step[] {
  const name = (id: IngredientId) => INGREDIENTS[id]?.name ?? String(id);
  const fam = bakeFamily(r);
  const steps: Step[] = [
    { text: `Shop for ${r.shoppingList.map((id) => name(id).toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, tip: 'Read the labels — salt looks a lot like sugar!' },
  ];
  for (const st of r.prepSteps) {
    const n = name(st.id);
    const text = st.action === 'crack' ? `Crack in ${st.amount} ${n.toLowerCase()}, one at a time.`
      : st.action === 'pour' ? `Weigh ${st.display} of ${n.toLowerCase()} into the bowl.`
      : `Add ${st.display} of ${n.toLowerCase()} to the bowl.`;
    steps.push({ text, tip: st.why, img: ingredientSprite(st.id) });
  }
  if (fam === 'pastry') {
    const cut = r.pan === 'danish' ? 'squares' : r.pan === 'painAuChocolat' ? 'rectangles' : 'long triangles';
    const shapeIt = r.pan === 'danish' ? 'Fold each square’s corners into the middle and add a spoonful of jam.'
      : r.pan === 'painAuChocolat' ? 'Roll each rectangle up around a stick of chocolate.'
      : 'Roll each triangle up from the wide end to the tip.';
    steps.push(
      { text: 'Knead it into a dough, then roll it out into a big rectangle.', tip: 'Even pressure keeps the dough the same thickness everywhere.' },
      { text: `Lay ${r.butterBlock ?? 150} g of cold butter on the middle third and fold the sides over it like a letter.`, tip: 'Cold butter stays in solid sheets between the dough.', img: ingredientSprite('butter') },
      { text: 'Roll it out and fold it in three — three times in all.', tip: 'Each fold triples the layers: 3, then 9, then 27 layers of butter!' },
      { text: 'Chill the dough whenever the butter starts to soften.', tip: 'Warm butter melts into the dough and the layers merge.' },
      { text: `Cut the dough into ${cut}.`, tip: 'A sharp pastry wheel keeps the layered edges crisp.' },
      { text: shapeIt },
      { text: 'Brush with beaten egg.', tip: 'Egg wash makes pastry bake up shiny and deep golden.', img: ingredientSprite('eggs') },
      { text: `Bake on a ${panName(r.pan)} at ${r.bake.temp}°C for ${r.bake.done[0]}–${r.bake.done[1]} minutes.`, tip: 'Steam from the butter layers puffs the pastry up — that’s the flakiness!', img: panSprite(r.pan, false) },
      { text: 'They’re ready when they’re deep golden and crisp.', tip: 'Pale pastry is still doughy inside.' },
    );
  } else {
    steps.push({ text: 'Whisk everything together until smooth and pale.', tip: 'Start slowly so the flour doesn’t fly out of the bowl.' });
    steps.push({ text: 'Fold gently with a spatula until no streaks remain.', tip: 'Stop as soon as it’s combined — over-mixing makes it tough.' });
    if (fam === 'cookie') steps.push({ text: 'Scoop balls of dough onto the baking sheet.', tip: 'Leave space between them — cookies spread as they bake!', img: panSprite(r.pan, false) });
    steps.push(
      { text: `Preheat the oven to ${r.bake.temp}°C.`, tip: 'A hot oven helps it rise evenly.' },
      { text: `Bake in the ${panName(r.pan)} for ${r.bake.done[0]}–${r.bake.done[1]} minutes.`, tip: 'No peeking before the halfway point, or it may sink!', img: panSprite(r.pan, false) },
      fam === 'cookie'
        ? { text: 'They’re done when the edges are golden and the middles are still soft.', tip: 'Cookies keep firming up as they cool.' }
        : { text: 'Test with a skewer — it should come out clean.', tip: 'Wet batter on the skewer? Give it a few more minutes.' },
    );
  }
  steps.push({ text: `Cool on a rack, then decorate your ${bakeNoun(r)} however you like!`, img: dessertSprite(r.pan) });
  return steps;
}

function buildPages(r: Recipe): HTMLElement[] {
  const page = (cls: string, ...kids: (Node | null)[]) => el('div', { class: `rb-page ${cls}` }, ...kids);
  const amount = new Map<IngredientId, string>(r.prepSteps.map((s) => [s.id, s.display]));
  if (bakeFamily(r) === 'pastry') { amount.set('butter', `${r.butterBlock ?? 150} g`); amount.set('eggs', '× 1'); }
  const ids = [...new Set<IngredientId>([...r.prepSteps.map((s) => s.id), ...r.shoppingList])];

  const cover = page('rb-cover',
    el('div', { class: 'rb-kicker' }, 'Chef Bun’s Recipe Book'),
    el('h2', { class: 'rb-title' }, r.name),
    el('img', { class: 'rb-hero', src: bakeFamily(r) === 'pastry' ? dessertSprite(r.pan) : panSprite(r.pan, true), alt: '' }),
    el('p', { class: 'rb-blurb' }, r.blurb),
    el('div', { class: 'rb-facts' },
      el('span', {}, el('b', {}, String(ids.length)), 'ingredients'),
      el('span', {}, el('b', {}, `${r.bake.temp}°C`), 'oven'),
      el('span', {}, el('b', {}, `${r.bake.done[0]}–${r.bake.done[1]}`), 'minutes')));

  const ingredients = page('rb-ingredients',
    el('h3', { class: 'rb-head' }, 'Ingredients'),
    el('ul', { class: 'rb-ing' }, ...ids.map((id) => el('li', {},
      el('img', { src: ingredientSprite(id), alt: '' }),
      el('span', { class: 'rb-ing-name' }, INGREDIENTS[id]?.name ?? String(id), el('small', {}, INGREDIENTS[id]?.role ?? '')),
      el('b', {}, amount.get(id) ?? '')))),
    el('div', { class: 'rb-equip' }, el('img', { src: panSprite(r.pan, false), alt: '' }), bakeFamily(r) === 'pastry' ? `You’ll also need a rolling pin, pastry wheel, pastry brush and a ${panName(r.pan)}.` : `You’ll also need a mixing bowl, whisk, spatula and a ${panName(r.pan)}.`));

  const steps = methodSteps(r);
  const per = 3;
  const method: HTMLElement[] = [];
  for (let i = 0; i < steps.length; i += per) {
    method.push(page('rb-method',
      el('h3', { class: 'rb-head' }, i === 0 ? 'Method' : 'Method (cont.)'),
      el('ol', { class: 'rb-steps', start: String(i + 1) }, ...steps.slice(i, i + per).map((s, k) => el('li', {},
        el('span', { class: 'rb-num' }, String(i + k + 1)),
        el('div', {}, el('p', {}, s.text), s.tip ? el('small', {}, s.tip) : null),
        s.img ? el('img', { src: s.img, alt: '' }) : null)))));
  }

  const end = page('rb-end',
    el('img', { class: 'rb-chef', src: mascotSprite('cheer'), alt: '' }),
    el('h3', { class: 'rb-head' }, 'Happy baking!'),
    el('p', { class: 'rb-blurb' }, 'Now let’s bake it for real — Chef Bun will guide you through every step.'));

  return [cover, ingredients, ...method, end];
}

/**
 * Full-screen recipe book overlay. Turn pages with the arrows (pinchable),
 * keyboard, or by swiping — mouse drag, touch, or a pinch-drag with your hand.
 */
export class RecipeBook {
  private static current: RecipeBook | null = null;

  static open(r: Recipe) {
    RecipeBook.current?.close(true);
    RecipeBook.current = new RecipeBook(r);
  }

  private root: HTMLDivElement;
  private spread: HTMLDivElement;
  private dots: HTMLDivElement;
  private prev: HTMLButtonElement;
  private next: HTMLButtonElement;
  private pages: HTMLElement[];
  private idx = 0; // first visible page
  private raf = 0;
  private wasDown = false;
  private drag: { x: number; active: boolean } | null = null;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); this.turn(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); this.turn(-1); }
    else if (e.key === 'Escape') this.close();
    e.stopPropagation();
  };
  private onResize = () => this.show(0);

  private constructor(recipe: Recipe) {
    this.pages = buildPages(recipe);
    this.spread = el('div', { class: 'rb-spread' });
    this.dots = el('div', { class: 'rb-dots' });
    this.prev = el('button', { class: 'rb-arrow prev', type: 'button', 'aria-label': 'Previous page', html: ARROW('l') });
    this.next = el('button', { class: 'rb-arrow next', type: 'button', 'aria-label': 'Next page', html: ARROW('r') });
    this.prev.addEventListener('click', () => this.turn(-1));
    this.next.addEventListener('click', () => this.turn(1));
    const close = el('button', { class: 'icon-btn rb-close', type: 'button', 'aria-label': 'Close recipe book', html: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>' });
    close.addEventListener('click', () => this.close());
    const book = el('div', { class: 'rb-book' }, el('div', { class: 'rb-ribbon' }), this.spread);
    this.root = el('div', { class: 'rb-overlay', 'data-ui': '', role: 'dialog', 'aria-label': `Recipe book: ${recipe.name}` },
      el('div', { class: 'rb-stage' }, close, this.prev, book, this.next),
      el('div', { class: 'rb-foot' }, this.dots, el('small', {}, 'Swipe, drag or use the arrows to turn the page')));
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    (document.getElementById('app') ?? document.body).append(this.root);
    addEventListener('keydown', this.onKey, true);
    addEventListener('resize', this.onResize);
    this.show(0);
    sfx.whoosh();
    const loop = () => { this.tick(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  private get perView() { return innerWidth < 760 ? 1 : 2; }

  private show(dir: number) {
    const pv = this.perView;
    this.idx = Math.max(0, Math.min(this.idx, this.pages.length - 1));
    this.idx -= this.idx % pv;
    const visible = this.pages.slice(this.idx, this.idx + pv);
    if (pv === 2 && visible.length === 1) visible.push(el('div', { class: 'rb-page rb-blank' }));
    this.spread.replaceChildren(...visible);
    this.spread.dataset.view = String(pv);
    this.spread.classList.remove('turn-next', 'turn-prev');
    void this.spread.offsetWidth;
    if (dir) this.spread.classList.add(dir > 0 ? 'turn-next' : 'turn-prev');
    this.spread.style.transform = '';
    const spreads = Math.ceil(this.pages.length / pv);
    const cur = this.idx / pv;
    this.dots.replaceChildren(...Array.from({ length: spreads }, (_, i) => el('i', { class: i === cur ? 'on' : '' })));
    this.prev.disabled = cur === 0;
    this.next.disabled = cur >= spreads - 1;
  }

  private turn(dir: 1 | -1) {
    const pv = this.perView;
    const n = this.idx + dir * pv;
    if (n < 0 || n >= this.pages.length) { this.spread.style.transform = ''; return; }
    this.idx = n;
    sfx.release();
    this.show(dir);
  }

  /** Shared-input swipe: works the same for mouse, touch and hand pinch. */
  private tick() {
    const down = input.down;
    if (down && !this.wasDown) {
      const hit = document.elementFromPoint(input.pressX, input.pressY);
      const onPage = !!hit?.closest('.rb-book') && !hit.closest('button');
      this.drag = onPage ? { x: input.pressX, active: true } : null;
    }
    if (this.drag?.active) {
      const dx = input.x - this.drag.x;
      this.spread.style.transform = `translateX(${dx * 0.35}px) rotateY(${dx * -0.03}deg)`;
      input.hint = 'grab';
      if (!down) {
        this.drag.active = false;
        if (dx < -SWIPE) this.turn(1);
        else if (dx > SWIPE) this.turn(-1);
        else this.spread.style.transform = '';
      }
    }
    this.wasDown = down;
  }

  close(silent = false) {
    cancelAnimationFrame(this.raf);
    removeEventListener('keydown', this.onKey, true);
    removeEventListener('resize', this.onResize);
    if (!silent) sfx.release();
    this.root.classList.add('closing');
    setTimeout(() => this.root.remove(), 250);
    if (RecipeBook.current === this) RecipeBook.current = null;
  }
}
