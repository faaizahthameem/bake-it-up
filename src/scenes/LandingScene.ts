import type { App } from '../app';
import type { Scene } from '../core/SceneManager';
import { game, type ControlMode } from '../core/GameState';
import { sfx } from '../core/audio';
import { createFitCanvas, type FitCanvas } from '../core/canvas';
import { damp } from '../core/math';
import { drawHeroCake } from '../art/props';
import { blinkAmount } from '../art/style';
import { ingredientSprite, decorSprite, mascotSprite, type DecorId } from '../art/sprites';
import type { IngredientId } from '../data/ingredients';
import { el } from '../ui/dom';

const LOGO = [
  ['B', 'pink'], ['a', 'mint'], ['k', 'yellow'], ['e', 'purple'],
  ['I', 'green'], ['t', 'pink'],
  ['U', 'mint'], ['p', 'yellow'],
] as const;

const FLOATERS: { kind: 'ing' | 'decor'; id: string; x: number; y: number; s: number; d: number; r: number; depth: number }[] = [
  { kind: 'decor', id: 'cupcake', x: 6, y: 18, s: 0.9, d: 0, r: -12, depth: 0.6 },
  { kind: 'ing', id: 'eggs', x: 3, y: 66, s: 0.85, d: 1.2, r: 8, depth: 0.9 },
  { kind: 'decor', id: 'strawberry', x: 40, y: 6, s: 0.7, d: 0.6, r: 14, depth: 0.4 },
  { kind: 'ing', id: 'flour', x: 88, y: 10, s: 0.8, d: 2.1, r: 10, depth: 0.7 },
  { kind: 'decor', id: 'donut', x: 93, y: 54, s: 0.8, d: 0.9, r: -16, depth: 1 },
  { kind: 'ing', id: 'butter', x: 50, y: 88, s: 0.75, d: 1.7, r: -6, depth: 0.5 },
  { kind: 'decor', id: 'cookie', x: 78, y: 86, s: 0.7, d: 0.3, r: 18, depth: 0.8 },
  { kind: 'ing', id: 'sugar', x: 21, y: 92, s: 0.7, d: 2.6, r: -14, depth: 0.6 },
  { kind: 'decor', id: 'whisk', x: 62, y: 4, s: 0.6, d: 1.4, r: 28, depth: 0.3 },
];

const MODE_KEY = 'bakeitup.mode';

/** The landing page: brand, story, control choice and the big Start button. */
export class LandingScene implements Scene {
  private root!: HTMLDivElement;
  private cake!: FitCanvas;
  private floaters: { node: HTMLElement; depth: number }[] = [];
  private px = 0;
  private py = 0;
  private t = 0;
  private mode: ControlMode = 'mouse';
  private statusEl!: HTMLElement;
  private cards: Record<ControlMode, HTMLButtonElement> = {} as never;
  private starting = false;

  constructor(private app: App) {}

  mount(host: HTMLElement) {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === 'hand' || saved === 'mouse') this.mode = saved;
    } catch { /* storage unavailable */ }
    if (game.state.controlMode === 'hand') this.mode = 'hand';

    this.root = el('div', { class: 'landing' });
    const floatLayer = el('div', { class: 'float-layer', 'aria-hidden': 'true' });
    for (const f of FLOATERS) {
      const src = f.kind === 'ing' ? ingredientSprite(f.id as IngredientId) : decorSprite(f.id as DecorId);
      const wrap = el('div', { class: 'floater' });
      wrap.style.cssText = `left:${f.x}%;top:${f.y}%;--s:${f.s};--r:${f.r}deg;--d:${f.d}s;--enter:${0.3 + f.d * 0.25}s`;
      wrap.append(el('img', { src, alt: '', draggable: 'false' }));
      floatLayer.append(wrap);
      this.floaters.push({ node: wrap, depth: f.depth });
    }

    const logo = el('h1', { class: 'logo', 'aria-label': 'BakeItUp' });
    LOGO.forEach(([ch, color], i) => {
      const s = el('span', { class: `logo-letter c-${color}` }, ch);
      s.style.setProperty('--i', String(i));
      if (i === 4 || i === 6) s.classList.add('gap');
      logo.append(s);
    });

    const journey = el('ol', { class: 'journey' });
    const steps: [string, string, boolean][] = [
      ['Shop', ingredientSprite('flour'), true],
      ['Prep', ingredientSprite('eggs'), true],
      ['Mix', decorSprite('whisk'), true],
      ['Bake', decorSprite('tinBaked'), true],
      ['Decorate', decorSprite('cupcake'), true],
    ];
    steps.forEach(([name, src, open], i) => {
      journey.append(el('li', { class: open ? 'open' : 'soon' },
        el('span', { class: 'j-icon' }, el('img', { src, alt: '' })),
        el('span', { class: 'j-text' }, el('b', {}, `${i + 1}. ${name}`), el('small', {}, open ? ['Play now', 'After shopping', 'After prep', 'After mixing', 'Bonus!'][i] : 'Coming soon'))));
    });

    this.cards.hand = this.controlCard('hand', 'Hand magic', 'Use your webcam — pinch fingers to grab, open to drop.', handIcon());
    this.cards.mouse = this.controlCard('mouse', 'Mouse or touch', 'Click or tap and drag. Perfect for trackpads & tablets.', mouseIcon());
    this.statusEl = el('div', { class: 'control-status', role: 'status' });

    const start = el('button', { class: 'btn-start', type: 'button' },
      el('span', { class: 'btn-start-label' }, 'Start Baking'),
      el('span', { class: 'btn-start-arrow', html: '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 12h12M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
    start.addEventListener('click', () => this.start());
    const friends = el('button', { class: 'btn-friends', type: 'button' },
      el('span', { class: 'bf-avs', html: '<i></i><i></i><i></i>' }), el('span', {}, 'Play with friends'));
    friends.addEventListener('click', () => {
      sfx.unlock(); sfx.click();
      void this.app.manager.go('lobby', { kicker: 'Multiplayer', title: 'Bake-Off!', subtitle: 'Race your friends to the perfect sponge' });
    });

    const copy = el('section', { class: 'hero-copy' },
      el('div', { class: 'badge' }, el('img', { src: mascotSprite('cheer'), alt: '' }), 'A cozy hand-tracked baking adventure'),
      logo,
      el('p', { class: 'intro' },
        'Wave, pinch and stir your way to a perfect sponge cake! Shop the aisles, prep your bowl, mix the batter and bake — all by moving your hands in the air. Chef Bun will teach you the kitchen science along the way.'),
      journey,
      el('div', { class: 'control-pick' },
        el('div', { class: 'control-head' }, 'How do you want to play?'),
        el('div', { class: 'control-cards' }, this.cards.hand, this.cards.mouse),
        this.statusEl),
      el('div', { class: 'cta-row' }, start, friends),
    );

    this.cake = createFitCanvas('hero-cake');
    const art = el('section', { class: 'hero-art', 'aria-hidden': 'true' },
      el('div', { class: 'hero-halo' }), this.cake.canvas, el('div', { class: 'hero-shadow' }));

    this.root.append(
      el('div', { class: 'awning', 'aria-hidden': 'true' }),
      floatLayer,
      el('main', { class: 'landing-main' }, copy, art),
      el('footer', { class: 'landing-foot' }, 'Webcam frames are processed on your device and never leave it.'),
    );
    host.append(this.root);
    this.app.cursor.showForPointer = false;
    this.app.cam.setPlacement('bottom-right');
    this.selectMode(this.mode, false);
  }

  private controlCard(mode: ControlMode, title: string, desc: string, icon: string) {
    const b = el('button', { class: 'control-card', type: 'button', 'aria-pressed': 'false' },
      el('span', { class: 'cc-icon', html: icon }),
      el('span', { class: 'cc-text' }, el('b', {}, title), el('small', {}, desc)),
      el('span', { class: 'cc-check', html: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
    b.addEventListener('click', () => { sfx.unlock(); sfx.click(); this.selectMode(mode, true); });
    return b;
  }

  private async selectMode(mode: ControlMode, user: boolean) {
    this.mode = mode;
    for (const m of ['hand', 'mouse'] as const) {
      this.cards[m].classList.toggle('selected', m === mode);
      this.cards[m].setAttribute('aria-pressed', String(m === mode));
    }
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* ignore */ }
    game.set({ controlMode: mode });

    if (mode === 'mouse') {
      await this.app.input.setMode('mouse');
      this.status('Click & drag ingredients into your cart.', 'ok');
      return;
    }
    // Don't pop a camera prompt on page load — only after a deliberate click.
    if (!user && this.app.input.tracker.status !== 'ready') {
      this.status('Click “Hand magic” to turn on your camera.', 'wait');
      return;
    }
    this.status('Waking up the camera… allow access when your browser asks.', 'wait');
    try {
      await this.app.input.setMode('hand');
      this.status('Camera on! Hover the Start button and pinch to press it.', 'ok');
    } catch (e) {
      const msg = e instanceof Error && /denied|NotAllowed/i.test(e.name + e.message)
        ? 'Camera access was blocked'
        : 'Couldn’t start the camera';
      this.status(`${msg} — switched to mouse controls.`, 'bad');
      this.mode = 'mouse';
      for (const m of ['hand', 'mouse'] as const) this.cards[m].classList.toggle('selected', m === 'mouse');
      game.set({ controlMode: 'mouse' });
      await this.app.input.setMode('mouse');
    }
  }

  private status(text: string, tone: 'ok' | 'wait' | 'bad') {
    this.statusEl.textContent = text;
    this.statusEl.dataset.tone = tone;
  }

  private start() {
    if (this.starting) return;
    this.starting = true;
    sfx.unlock();
    sfx.click();
    this.root.classList.add('leaving');
    void this.app.manager.go('grocery', {
      kicker: 'Stage 1 of 4',
      title: 'Grocery Aisle Run',
      subtitle: `Shop for a ${game.state.recipe.name}`,
      icons: game.state.recipe.shoppingList.map((id) => ingredientSprite(id)),
    });
  }

  update(dt: number) {
    this.t += dt;
    const { input } = this.app;
    // Gentle parallax following whatever cursor is active.
    const tx = input.visible ? input.x / innerWidth - 0.5 : 0;
    const ty = input.visible ? input.y / innerHeight - 0.5 : 0;
    this.px = damp(this.px, tx, 3, dt);
    this.py = damp(this.py, ty, 3, dt);
    for (const f of this.floaters) {
      f.node.style.translate = `${(-this.px * 40 * f.depth).toFixed(1)}px ${(-this.py * 30 * f.depth).toFixed(1)}px`;
    }

    const c = this.cake;
    c.resize();
    const ctx = c.begin();
    const s = Math.min(c.w / 340, c.h / 360);
    ctx.save();
    ctx.translate(c.w / 2 + this.px * 14, c.h - 14 * s + Math.sin(this.t * 1.6) * 4 * s);
    ctx.scale(s, s);
    ctx.rotate(Math.sin(this.t * 1.1) * 0.015 + this.px * 0.04);
    drawHeroCake(ctx, this.t, blinkAmount(this.t, 2));
    ctx.restore();
  }

  unmount() { this.root.remove(); }
}

function handIcon() {
  return `<svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
    <circle cx="32" cy="32" r="27" fill="var(--pink-light)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M22 40c-4-5-5-11-1-13 3-1 5 2 6 4l1-15c0-3 5-3 5 0v12l1-14c0-3 5-3 5 0l-1 15 2-11c1-3 5-2 5 1l-2 14c3-3 7-2 6 1-2 5-6 10-10 12-6 3-13 1-17-6z" fill="var(--cream)" stroke="var(--ink)" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="48" cy="17" r="3" fill="var(--pink-deep)"/><circle cx="54" cy="25" r="2" fill="var(--mint-deep)"/>
  </svg>`;
}

function mouseIcon() {
  return `<svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
    <circle cx="32" cy="32" r="27" fill="var(--mint)" stroke="var(--ink)" stroke-width="3"/>
    <rect x="21" y="16" width="22" height="33" rx="11" fill="var(--cream)" stroke="var(--ink)" stroke-width="2.8"/>
    <path d="M32 16v11" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="28" cy="36" r="1.7" fill="var(--ink)"/><circle cx="36" cy="36" r="1.7" fill="var(--ink)"/>
    <path d="M29.5 40.5q2.5 2 5 0" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M32 16c0-6 6-8 10-6" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}
