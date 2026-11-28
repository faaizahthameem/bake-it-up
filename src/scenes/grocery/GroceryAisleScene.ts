import type { App } from '../../app';
import type { Scene } from '../../core/SceneManager';
import { game } from '../../core/GameState';
import { sfx } from '../../core/audio';
import { createFitCanvas, rr, type FitCanvas } from '../../core/canvas';
import { Particles } from '../../core/particles';
import { palette } from '../../core/palette';
import { clamp, damp, ease, lerp, mulberry32, Spring } from '../../core/math';
import { drawIngredient, ingredientArt } from '../../art/ingredients';
import { drawCartBack, drawCartFront, CART } from '../../art/props';
import { blinkAmount, inkStroke, sparkle, type Mood } from '../../art/style';
import { INGREDIENTS, type IngredientId } from '../../data/ingredients';
import { Guide } from '../../ui/Guide';
import { el } from '../../ui/dom';
import { StageHud, starsFor, fmtTime } from '../../ui/StageHud';
import { Checklist } from '../../ui/Checklist';
import { ingredientSprite } from '../../art/sprites';
import { Picker, beginCarry, followCursor, type Candidate } from '../../core/interaction';
import {
  computeLayout, drawBackdrop, drawEdgeArrows, drawFloor, drawShelfBack, drawShelfFront,
  SLOTS_PER_BAY, type AisleLayout,
} from './Aisle';

type ItemState = 'shelf' | 'held' | 'toCart' | 'inCart' | 'toShelf';
type Phase = 'intro' | 'play' | 'complete';

interface Item {
  uid: number;
  id: IngredientId;
  row: number;
  slot: number;
  seed: number;
  state: ItemState;
  /** Bottom-centre in screen px (authoritative for non-shelf states). */
  x: number;
  y: number;
  rot: number;
  /** Multiplier on top of the context's base scale. */
  scale: number;
  hover: number;
  squash: Spring;
  // tween
  fx: number; fy: number; p: number; dur: number;
  grabDX: number; grabDY: number;
  wrong: boolean;
  fromCart: boolean;
}

const PRICES: Partial<Record<IngredientId, string>> = {
  flour: '1.99', sugar: '2.49', eggs: '3.29', butter: '2.99', salt: '0.99', hotSauce: '3.49', vinegar: '1.79',
};

const HINTS: Partial<Record<IngredientId, string>> = {
  flour: 'Look for a cream-coloured sack tied with string.',
  sugar: 'Sugar comes in a pink box with a sugar cube on top.',
  eggs: 'Eggs hide in a purple carton — look for three little shells.',
  butter: 'Butter is the yellow block resting on a mint plate.',
};

/** Local positions of collected items inside the basket (cart units). */
const CART_SLOTS: [number, number][] = [
  [-84, CART.floorY], [-28, CART.floorY + 4], [28, CART.floorY], [84, CART.floorY + 4],
  [-56, CART.floorY - 30], [0, CART.floorY - 34], [56, CART.floorY - 30],
];

export class GroceryAisleScene implements Scene {
  private root!: HTMLDivElement;
  private fc!: FitCanvas;
  private L!: AisleLayout;
  private hud!: StageHud;
  private list!: Checklist;
  private picker!: Picker<Item>;
  private guide!: Guide;
  private fx = new Particles();

  private phase: Phase = 'intro';
  private t = 0;
  private playTime = 0;
  private mistakes = 0;

  private cols = 0;
  private grid: (Item | null)[][] = [[], [], []];
  private items: Item[] = [];
  private cart: Item[] = [];
  private held: Item | null = null;
  private get hovered() { return this.picker.hovered; }

  private camX = 0;
  private camVel = 0;
  private edgeL = 0;
  private edgeR = 0;

  private cartSquash = new Spring(0, 0, 320, 14);
  private cartGlow = 0;
  private wrongGlow = 0;
  private wheelRot = 0;
  private cartMoodTimer = 0;
  private cartMood: Mood = 'happy';
  private hintTimer = 0;
  private glintId: IngredientId | null = null;
  private glintTimer = 0;
  private completeAt = 0;
  private coachTimer = 0;
  private grabbedOnce = false;

  private uid = 1;
  private onKey = (e: KeyboardEvent) => {
    if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'Backspace') { e.preventDefault(); this.undo(); }
  };
  private onResize = () => this.relayout();

  constructor(private app: App) {}

  // ================================================================= lifecycle
  mount(host: HTMLElement) {
    sfx.music('stage');
    this.root = el('div', { class: 'grocery' });
    this.fc = createFitCanvas('game-canvas');
    this.root.append(this.fc.canvas);
    host.append(this.root);
    const recipe = game.state.recipe;
    this.hud = new StageHud(this.root, { stage: 1, title: 'Grocery Aisle Run', onUndo: () => this.undo(), onHome: () => this.goHome() });
    this.list = new Checklist(this.root, 'Shopping list', recipe.name,
      recipe.shoppingList.map((id) => ({ id, img: ingredientSprite(id), label: INGREDIENTS[id].name })));
    this.picker = new Picker<Item>(this.app.input);
    this.guide = new Guide(this.root);
    this.app.cursor.showForPointer = true;
    this.app.cam.setPlacement('bottom-right');
    this.relayout();
    this.stock();
    this.camX = this.L.slotW * 1.5;
    addEventListener('keydown', this.onKey);
    addEventListener('resize', this.onResize);
  }

  onRevealed() {
    this.phase = 'play';
    const mode = this.app.input.mode;
    this.hud.showCoach(mode, '<b>Pinch</b> to grab · <b>open</b> your hand to drop', '<b>Click &amp; drag</b> ingredients into the cart');
    this.coachTimer = 7;
    this.guide.say(
      `We’re baking a ${game.state.recipe.name}! Grab the ${game.state.recipe.shoppingList.length} ingredients on the list and drop them into the cart. Watch out for sneaky lookalikes!`,
      { title: 'Welcome to the baking aisle', mood: 'cheer', ms: 9000 },
    );
  }

  unmount() {
    removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.onResize);
    this.guide.destroy();
    this.hud.destroy();
    this.root.remove();
  }

  private goHome() {
    if (this.app.manager.transitioning) return;
    sfx.click();
    void this.app.manager.go('landing', { kicker: 'See you soon', title: 'Back to the bakery' });
  }

  private next() {
    sfx.click();
    void this.app.manager.go('prep', {
      kicker: 'Stage 2 of 4', title: 'Kitchen Bowl Prep', subtitle: 'Measure everything into the bowl',
      icons: game.state.recipe.shoppingList.map((id) => ingredientSprite(id)),
    });
  }

  private replay() {
    sfx.click();
    void this.app.manager.go('grocery', { kicker: 'Stage 1 of 4', title: 'Grocery Aisle Run', subtitle: 'Round two — beat your time!' });
  }

  // ================================================================= layout & stock
  private relayout() {
    this.fc.resize();
    this.L = computeLayout(this.fc.w, this.fc.h);
    const needCols = Math.ceil((Math.max(this.fc.w, screen.width || 0) + this.L.slotW * 6) / this.L.slotW);
    const cols = Math.ceil(needCols / SLOTS_PER_BAY) * SLOTS_PER_BAY;
    if (cols > this.cols) this.extendStock(cols);
    const { cartX, cartY, cartScale } = this.L;
    // Undo sits just right of the cart handle, where the hand naturally lands after a drop.
    this.hud?.placeUndo(cartX + (CART.topHalf + 76) * cartScale, cartY + (CART.topY + 24) * cartScale);
  }

  private stock() {
    if (this.cols === 0) this.relayout();
  }

  /** Fills (or extends) the looping shelves with a lively but fair mix. */
  private extendStock(cols: number) {
    const recipe = game.state.recipe;
    const rand = mulberry32(1234 + cols);
    const need = recipe.shoppingList;
    const distract = recipe.distractors;
    const weights: [IngredientId, number][] = [
      ...need.map((id) => [id, 1.15] as [IngredientId, number]),
      ...distract.map((id) => [id, 0.9] as [IngredientId, number]),
    ];
    for (let r = 0; r < 3; r++) {
      for (let s = this.cols; s < cols; s++) {
        if (rand() < 0.1) { this.grid[r][s] = null; continue; }
        const left = this.grid[r][s - 1]?.id;
        const above = r > 0 ? this.grid[r - 1][s]?.id : undefined;
        const opts = weights.filter(([id]) => id !== left && id !== above);
        const total = opts.reduce((a, [, w]) => a + w, 0);
        let pick = rand() * total;
        let id = opts[0][0];
        for (const [oid, w] of opts) { pick -= w; if (pick <= 0) { id = oid; break; } }
        this.grid[r][s] = this.makeItem(id, r, s);
      }
    }
    this.cols = cols;
    // Guarantee every needed ingredient is plentiful.
    for (const id of need) {
      let count = this.items.filter((i) => i.id === id).length;
      let guard = 500;
      while (count < Math.max(3, Math.floor(cols / 5)) && guard-- > 0) {
        const r = Math.floor(rand() * 3), s = Math.floor(rand() * cols);
        const cur = this.grid[r][s];
        if (cur && need.includes(cur.id)) continue;
        if (cur && cur.state !== 'shelf') continue;
        if (cur) this.items.splice(this.items.indexOf(cur), 1);
        this.grid[r][s] = this.makeItem(id, r, s);
        count++;
      }
    }
    // Teaching moment: place salt right beside sugar at least once.
    for (let s = 0; s < cols - 1; s++) {
      const a = this.grid[1][s];
      const b = this.grid[1][s + 1];
      if (a?.id === 'sugar' && a.state === 'shelf' && b && b.state === 'shelf' && !need.includes(b.id)) {
        this.items.splice(this.items.indexOf(b), 1);
        this.grid[1][s + 1] = this.makeItem('salt', 1, s + 1);
        break;
      }
    }
  }

  private makeItem(id: IngredientId, row: number, slot: number): Item {
    const it: Item = {
      uid: this.uid++, id, row, slot, seed: Math.random() * 10, state: 'shelf',
      x: 0, y: 0, rot: 0, scale: 1, hover: 0, squash: new Spring(0, 0, 380, 12),
      fx: 0, fy: 0, p: 0, dur: 0.4, grabDX: 0, grabDY: 0, wrong: false, fromCart: false,
    };
    this.items.push(it);
    return it;
  }

  // ================================================================= geometry helpers
  private get loopLen() { return this.cols * this.L.slotW; }

  private shelfPos(it: Item): { x: number; y: number } {
    const L = this.L;
    const world = it.slot * L.slotW + L.slotW / 2;
    let x = (((world - this.camX) % this.loopLen) + this.loopLen) % this.loopLen;
    if (x > L.W + L.slotW) x -= this.loopLen;
    const by = L.boards[it.row];
    const inset = by > L.vpY ? (by - L.vpY) * 0.1 * 0.45 : 1;
    return { x, y: by - inset };
  }

  private cartSlotPos(i: number): { x: number; y: number } {
    const [lx, ly] = CART_SLOTS[Math.min(i, CART_SLOTS.length - 1)];
    const s = this.L.cartScale;
    return { x: this.L.cartX + lx * s, y: this.L.cartY + ly * s };
  }

  /** Base drawing scale for an item in its current context. */
  private baseScale(it: Item) {
    if (it.state === 'inCart') return this.L.cartScale * 0.8;
    if (it.state === 'toCart') return lerp(this.L.itemScale * 1.1, this.L.cartScale * 0.8, ease.inOutSine(it.p));
    return this.L.itemScale;
  }

  private bounds(it: Item) {
    const a = ingredientArt(it.id);
    const s = this.baseScale(it) * it.scale;
    const pos = it.state === 'shelf' ? this.shelfPos(it) : { x: it.x, y: it.y };
    return { cx: pos.x, cy: pos.y - (a.h * s) / 2, hw: (a.w * s) / 2, hh: (a.h * s) / 2, x: pos.x, y: pos.y, s };
  }

  private overCart(x: number, y: number) {
    const L = this.L, s = L.cartScale;
    // Generous sideways, but never reaching up into the bottom shelf row.
    const top = Math.max(L.cartY + (CART.topY - 90) * s, L.floorY + 6);
    return Math.abs(x - L.cartX) < (CART.topHalf + 60) * s && y > top && y < L.cartY + (CART.botY + 30) * s;
  }

  // ================================================================= interaction
  /** Everything grabbable right now: collected items (preferred) and visible shelf stock. */
  private candidates(): Candidate<Item>[] {
    const out: Candidate<Item>[] = [];
    const add = (it: Item, bonus: number) => {
      const b = this.bounds(it);
      if (b.x < -b.hw || b.x > this.L.W + b.hw) return;
      out.push({ item: it, box: b, bonus });
    };
    for (const it of this.cart) if (it.state === 'inCart') add(it, -0.4);
    for (const it of this.items) if (it.state === 'shelf') add(it, 0);
    return out;
  }

  private grab(it: Item) {
    const b = this.bounds(it);
    if (it.state === 'inCart') {
      this.cart.splice(this.cart.indexOf(it), 1);
      it.fromCart = true;
      it.wrong = false;
      this.refreshChecklist();
    } else {
      it.fromCart = false;
    }
    it.x = b.x; it.y = b.y;
    beginCarry(it, this.app.input);
    it.state = 'held';
    it.squash.kick(-6);
    this.held = it;
    this.picker.clear();
    sfx.grab();
    this.fx.burst(b.cx, b.cy, { n: 8, shape: 'puff', colors: [palette.white, palette.cream], speed: 120, gravity: -40, size: 9, life: 0.5 });
    if (!this.grabbedOnce) { this.grabbedOnce = true; this.hud.hideCoach(); }
  }

  private dropHeld(lost: boolean) {
    const it = this.held!;
    this.held = null;
    if (lost) {
      this.toShelf(it);
      this.guide.say(`I lost sight of your hand for a moment, so I popped the ${INGREDIENTS[it.id].name} back on the shelf.`, { tone: 'tip', mood: 'wow', ms: 4500 });
      return;
    }
    const b = this.bounds(it);
    if (this.overCart(this.app.input.x, this.app.input.y) || this.overCart(b.cx, b.cy)) this.toCart(it);
    else { sfx.release(); this.toShelf(it); }
  }

  private toCart(it: Item) {
    it.state = 'toCart';
    it.fx = it.x; it.fy = it.y; it.p = 0; it.dur = 0.42;
    this.cart.push(it);
  }

  private toShelf(it: Item) {
    const idx = this.cart.indexOf(it);
    if (idx >= 0) this.cart.splice(idx, 1);
    if (it.state === 'shelf') return;
    it.state = 'toShelf';
    it.fx = it.x; it.fy = it.y; it.p = 0; it.dur = 0.55;
    it.wrong = false;
    this.refreshChecklist();
  }

  private landInCart(it: Item) {
    it.state = 'inCart';
    it.rot = 0;
    it.squash.kick(14);
    this.cartSquash.kick(9);
    const b = this.bounds(it);
    sfx.plop();
    const recipe = game.state.recipe;
    const needed = recipe.shoppingList.includes(it.id);
    const dup = needed && this.cart.some((o) => o !== it && o.id === it.id && o.state === 'inCart');
    const name = INGREDIENTS[it.id].name;

    if (needed && !dup) {
      it.wrong = false;
      if (!it.fromCart) {
        sfx.correct();
        this.fx.burst(b.cx, b.cy - 10, { n: 22, shape: 'sparkle', speed: 320, size: 11, gravity: 200 });
        this.fx.burst(b.cx, b.cy - 10, { n: 8, shape: 'heart', colors: [palette.pinkDeep, palette.pink], speed: 220, size: 9, gravity: -60, life: 1.1 });
        this.guide.say(INGREDIENTS[it.id].fact, { title: `${name} ✓ ${INGREDIENTS[it.id].role}`, tone: 'good', mood: 'cheer' });
        this.setCartMood('cheer', 1.6);
      }
      this.hintTimer = 0;
      this.glintId = null;
    } else if (dup) {
      this.guide.say(`We already have ${name.toLowerCase()} in the cart — one is plenty for this sponge!`, { title: 'Already got it', tone: 'tip', mood: 'wow', ms: 4500 });
      this.list.nudge(it.id);
      this.setCartMood('wow', 1.2);
      setTimeout(() => { if (it.state === 'inCart') { sfx.release(); it.y -= 30; this.toShelf(it); } }, 380);
    } else {
      it.wrong = true;
      sfx.wrong();
      if (!it.fromCart) this.mistakes++;
      this.fx.burst(b.cx, b.cy, { n: 10, shape: 'dot', colors: [palette.coral, palette.coralDeep], speed: 200, size: 7 });
      const how = this.app.input.mode === 'hand' ? 'Pinch it back out' : 'Drag it back out';
      this.guide.say(`${INGREDIENTS[it.id].whyNot} ${how} of the cart or tap Undo.`, { title: `${name} isn’t on our list`, tone: 'oops', mood: 'oops', ms: 8000 });
      this.setCartMood('oops', 2.5);
    }
    this.refreshChecklist();
    this.checkComplete();
  }

  private undo() {
    if (this.phase !== 'play') return;
    for (let i = this.cart.length - 1; i >= 0; i--) {
      const it = this.cart[i];
      if (it.state !== 'inCart' && it.state !== 'toCart') continue;
      const wasWrong = it.wrong;
      sfx.undo();
      it.y -= 20;
      this.toShelf(it);
      const name = INGREDIENTS[it.id].name;
      this.guide.say(wasWrong ? `Good call — ${name} is back on the shelf.` : `${name} went back on the shelf.`,
        { tone: wasWrong ? 'good' : 'tip', mood: wasWrong ? 'cheer' : 'happy', ms: 3200 });
      return;
    }
  }

  private setCartMood(m: Mood, sec: number) { this.cartMood = m; this.cartMoodTimer = sec; }

  private refreshChecklist() {
    const recipe = game.state.recipe;
    const have = new Set(this.cart.filter((i) => i.state === 'inCart' && !i.wrong).map((i) => i.id));
    let n = 0;
    for (const id of recipe.shoppingList) {
      const on = have.has(id);
      if (on) n++;
      this.list.setChecked(id, on);
    }
    this.list.setProgress(n);
    const anyWrong = this.cart.some((i) => i.wrong);
    this.hud.setUndo(this.cart.length > 0 && this.phase === 'play', anyWrong);
  }

  private checkComplete() {
    const recipe = game.state.recipe;
    const inCart = this.cart.filter((i) => i.state === 'inCart');
    const ok = recipe.shoppingList.every((id) => inCart.some((i) => i.id === id && !i.wrong));
    if (!ok || inCart.some((i) => i.wrong) || this.cart.some((i) => i.state === 'toCart')) return;
    this.phase = 'complete';
    this.completeAt = this.t;
    this.hud.setUndo(false, false);
    this.hud.hideCoach();
    const stars = starsFor(this.mistakes);
    game.set({ pantry: [...recipe.shoppingList] });
    game.completeStage('grocery', { timeSec: this.playTime, mistakes: this.mistakes, stars });
    setTimeout(() => {
      sfx.fanfare();
      this.fx.rain(this.L.W, 160);
      this.guide.say('Everything we need for a perfect sponge! Next we’ll take it all to the kitchen.', { title: 'Shopping done!', tone: 'good', mood: 'cheer', ms: 0 });
    }, 450);
    const m = this.mistakes;
    setTimeout(() => this.hud.showResult({
      ribbon: 'Basket complete!', stars,
      verdict: m === 0 ? 'Perfect shop — not a single wrong pick!' : m <= 2 ? 'Great shopping! You spotted the sneaky ones.' : 'You got there! Read those labels carefully next time.',
      stats: [{ value: fmtTime(this.playTime), label: 'time' }, { value: String(m), label: m === 1 ? 'wrong pick' : 'wrong picks' }],
      items: recipe.shoppingList.map((id) => ({ img: ingredientSprite(id, 'cheer'), name: INGREDIENTS[id].name, caption: INGREDIENTS[id].role })),
      next: { label: 'Next: Kitchen Bowl Prep', sub: 'Take it to the kitchen', onClick: () => this.next() },
      onReplay: () => this.replay(), onHome: () => this.goHome(),
    }), 1500);
  }

  // ================================================================= frame
  update(dt: number) {
    this.t += dt;
    const input = this.app.input;
    const L = this.L;
    if (this.fc.resize()) this.relayout();

    if (this.phase === 'play') {
      this.playTime += dt;
      this.hud.setTimer(this.playTime);
      if (this.coachTimer > 0 && (this.coachTimer -= dt) <= 0) this.hud.hideCoach();
      this.updateHints(dt);
    }

    // --- Input -------------------------------------------------------------
    if (this.phase === 'play') {
      if (!this.held) {
        const t = this.picker.update(this.candidates());
        if (t) this.grab(t);
      } else {
        const over = this.overCart(input.x, input.y);
        if (over) {
          input.hint = 'drop';
          input.setMagnet(L.cartX, L.cartY + (CART.topY - 20) * L.cartScale, input.usingHand ? 0.3 : 0);
        } else input.hint = 'grab';
        if (!input.down) this.dropHeld(input.lostRelease);
      }
    } else if (this.held) {
      this.toShelf(this.held);
      this.held = null;
    }

    // --- Camera walk ---------------------------------------------------------
    let target = 0;
    const inShelfBand = input.visible && input.y > L.shelfTop && input.y < L.floorY && !input.overDom;
    const zone = L.W * 0.085;
    this.edgeL = damp(this.edgeL, this.phase === 'play' && inShelfBand && !this.held ? clamp((zone - input.x) / zone) : 0, 10, dt);
    this.edgeR = damp(this.edgeR, this.phase === 'play' && inShelfBand && !this.held ? clamp((input.x - (L.W - zone)) / zone) : 0, 10, dt);
    if (this.phase === 'play') {
      if (this.edgeL > 0.05) target = -360 * this.edgeL;
      else if (this.edgeR > 0.05) target = 360 * this.edgeR;
      else if (!this.hovered && !this.held) target = 26;
    } else if (this.phase === 'intro') target = 40;
    this.camVel = damp(this.camVel, target, 4, dt);
    this.camX += this.camVel * dt;
    this.wheelRot += (this.camVel * dt) / (15 * L.cartScale);

    // --- Items -----------------------------------------------------------------
    for (const it of this.items) this.updateItem(it, dt);

    // --- Cart feedback ------------------------------------------------------------
    this.cartSquash.update(dt);
    const holdingOver = !!this.held && this.overCart(input.x, input.y);
    this.cartGlow = damp(this.cartGlow, holdingOver ? 1 : this.held ? 0.35 : 0, 10, dt);
    const anyWrong = this.cart.some((i) => i.wrong);
    this.wrongGlow = damp(this.wrongGlow, anyWrong ? 0.6 + Math.sin(this.t * 6) * 0.4 : 0, 8, dt);
    if (this.cartMoodTimer > 0) this.cartMoodTimer -= dt;
    this.fx.update(dt);

    this.render(holdingOver, anyWrong);
  }

  private updateItem(it: Item, dt: number) {
    const input = this.app.input;
    it.squash.update(dt);
    it.hover = damp(it.hover, it === this.hovered ? 1 : 0, 16, dt);
    switch (it.state) {
      case 'held': {
        const a = ingredientArt(it.id);
        it.scale = damp(it.scale, 1.12, 14, dt);
        followCursor(it, input, dt, this.t, (a.h * this.L.itemScale * 1.12) / 2);
        break;
      }
      case 'toCart': {
        it.p = Math.min(1, it.p + dt / it.dur);
        const idx = this.cart.indexOf(it);
        const dst = this.cartSlotPos(idx < 0 ? 0 : idx);
        const k = ease.inOutSine(it.p);
        it.x = lerp(it.fx, dst.x, k);
        it.y = lerp(it.fy, dst.y, k) - Math.sin(Math.PI * it.p) * 90;
        it.rot = Math.sin(it.p * Math.PI * 2) * 0.3;
        it.scale = damp(it.scale, 1, 10, dt);
        if (it.p >= 1) this.landInCart(it);
        break;
      }
      case 'inCart': {
        const idx = this.cart.indexOf(it);
        const dst = this.cartSlotPos(idx);
        it.x = damp(it.x, dst.x, 12, dt);
        it.y = damp(it.y, dst.y, 12, dt);
        it.rot = it.wrong ? Math.sin(this.t * 14) * 0.08 * (Math.sin(this.t * 2) > 0.3 ? 1 : 0) : damp(it.rot, 0, 10, dt);
        it.scale = damp(it.scale, it === this.hovered ? 1.12 : 1, 14, dt);
        break;
      }
      case 'toShelf': {
        it.p = Math.min(1, it.p + dt / it.dur);
        const dst = this.shelfPos(it);
        const k = ease.outCubic(it.p);
        it.x = lerp(it.fx, dst.x, k);
        it.y = lerp(it.fy, dst.y, k) - Math.sin(Math.PI * it.p) * 60;
        it.rot = (1 - it.p) * 0.4 * Math.sin(it.p * 10);
        it.scale = damp(it.scale, 1, 10, dt);
        if (it.p >= 1) { it.state = 'shelf'; it.rot = 0; it.squash.kick(10); }
        break;
      }
      default:
        it.scale = damp(it.scale, 1 + it.hover * 0.1, 14, dt);
    }
  }

  private updateHints(dt: number) {
    if (this.glintTimer > 0 && (this.glintTimer -= dt) <= 0) this.glintId = null;
    if (this.held) return;
    this.hintTimer += dt;
    if (this.hintTimer < 18) return;
    this.hintTimer = 0;
    const have = new Set(this.cart.filter((i) => !i.wrong).map((i) => i.id));
    const missing = game.state.recipe.shoppingList.find((id) => !have.has(id));
    if (!missing) return;
    this.glintId = missing;
    this.glintTimer = 6;
    this.guide.say(HINTS[missing] ?? `Keep looking for ${INGREDIENTS[missing].name}!`, { title: 'Psst… a hint', tone: 'tip', mood: 'wow', ms: 6000 });
  }

  // ================================================================= render
  private render(holdingOver: boolean, anyWrong: boolean) {
    const ctx = this.fc.begin();
    const L = this.L;
    const t = this.t;

    drawBackdrop(ctx, L, this.camX, t);
    drawFloor(ctx, L, this.camX);
    drawShelfBack(ctx, L, this.camX);

    // Shelf items + ghost outlines for picked slots
    for (const it of this.items) {
      if (it.state === 'shelf') this.drawItem(ctx, it);
      else if (it.state === 'held' || it.state === 'inCart' || it.state === 'toCart') this.drawGhost(ctx, it);
    }
    drawShelfFront(ctx, L, this.camX, (s, r) => {
      const it = this.grid[r][((s % this.cols) + this.cols) % this.cols];
      return it ? `${PRICES[it.id] ?? '2.79'}` : null;
    });
    // Glints on hinted items
    if (this.glintId) {
      for (const it of this.items) {
        if (it.state !== 'shelf' || it.id !== this.glintId) continue;
        const b = this.bounds(it);
        const ph = (t * 2 + it.seed) % 1;
        sparkle(ctx, b.cx + b.hw * 0.8, b.cy - b.hh * 0.7, 6 + Math.sin(ph * Math.PI) * 8, palette.yellowDeep);
        sparkle(ctx, b.cx - b.hw * 0.7, b.cy + b.hh * 0.2, 3 + Math.cos(ph * Math.PI) * 5, palette.white);
      }
    }
    // Returning items fly above the shelf fronts
    for (const it of this.items) if (it.state === 'toShelf') this.drawItem(ctx, it);

    drawEdgeArrows(ctx, L, this.edgeL, this.edgeR, t);

    // --- Cart ---
    const cs = L.cartScale;
    const sq = this.cartSquash.x * 0.012;
    const hop = this.phase === 'complete' ? Math.abs(Math.sin((t - this.completeAt) * 6)) * -14 * Math.max(0, 1 - (t - this.completeAt) / 3) : 0;
    const mood: Mood = this.phase === 'complete' ? 'cheer'
      : this.cartMoodTimer > 0 ? this.cartMood
      : anyWrong ? 'oops' : holdingOver ? 'wow' : 'happy';
    const cartOpts = { t, mood, blink: blinkAmount(t, 4), glow: this.cartGlow, wheelRot: this.wheelRot, wrongGlow: this.wrongGlow };
    // shadow
    ctx.fillStyle = 'rgba(90,58,46,0.16)';
    ctx.beginPath(); ctx.ellipse(L.cartX, L.cartY - 2, 140 * cs, 14 * cs, 0, 0, Math.PI * 2); ctx.fill();
    const cartTransform = () => {
      ctx.translate(L.cartX, L.cartY + hop);
      ctx.scale(cs * (1 + sq), cs * (1 - sq));
    };
    ctx.save(); cartTransform(); drawCartBack(ctx, cartOpts); ctx.restore();
    for (const it of this.cart) {
      if (it.state === 'inCart' || it.state === 'toCart') this.drawItem(ctx, it, hop);
    }
    ctx.save(); cartTransform(); drawCartFront(ctx, cartOpts); ctx.restore();
    for (const it of this.cart) if (it.wrong && it.state === 'inCart') this.drawWrongBadge(ctx, it, hop);
    if (holdingOver) this.tag(ctx, 'Drop it in!', L.cartX, L.cartY + (CART.topY - 34) * cs, palette.green);

    // Hover tag
    if (this.hovered && !this.held && this.phase === 'play') {
      const b = this.bounds(this.hovered);
      const verb = this.app.input.usingHand ? 'pinch' : 'grab';
      this.tag(ctx, `${INGREDIENTS[this.hovered.id].name} · ${verb}`, b.cx, b.cy - b.hh - 16, palette.white);
    }

    // Held item on top of everything
    if (this.held) {
      const it = this.held;
      const b = this.bounds(it);
      ctx.fillStyle = 'rgba(90,58,46,0.14)';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + 14, b.hw * 0.8, 7, 0, 0, Math.PI * 2); ctx.fill();
      this.drawItem(ctx, it);
    }
    this.fx.draw(ctx);
  }

  private drawItem(ctx: CanvasRenderingContext2D, it: Item, yOff = 0) {
    const b = this.bounds(it);
    const lift = it.state === 'shelf' ? -it.hover * 6 : 0;
    const wiggle = it.state === 'shelf' ? Math.sin(this.t * 12 + it.seed) * 0.05 * it.hover : 0;
    const sq = it.squash.x * 0.02;
    const mood: Mood | undefined = it.state === 'held' ? 'wow' : it.wrong ? 'oops' : undefined;
    if (it.hover > 0.05 && it.state === 'shelf') {
      ctx.save();
      ctx.globalAlpha = it.hover * 0.5;
      ctx.fillStyle = palette.mint;
      ctx.beginPath(); ctx.ellipse(b.cx, b.cy + lift, b.hw + 14, b.hh + 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    drawIngredient(ctx, it.id, b.x, b.y + lift + yOff, b.s, {
      t: this.t + it.seed, seed: it.seed, rot: it.rot + wiggle, squash: sq, mood,
    });
  }

  private drawGhost(ctx: CanvasRenderingContext2D, it: Item) {
    const p = this.shelfPos(it);
    if (p.x < -100 || p.x > this.L.W + 100) return;
    const a = ingredientArt(it.id);
    const s = this.L.itemScale;
    ctx.save();
    ctx.setLineDash([6, 6]);
    rr(ctx, p.x - (a.w * s) / 2, p.y - a.h * s, a.w * s, a.h * s, 14 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    inkStroke(ctx, 2, 'rgba(90,58,46,0.3)');
    ctx.restore();
  }

  private drawWrongBadge(ctx: CanvasRenderingContext2D, it: Item, yOff: number) {
    const b = this.bounds(it);
    const x = b.cx + b.hw * 0.7, y = b.cy - b.hh - 6 + yOff + Math.sin(this.t * 5) * 2;
    ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = palette.coral; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.fillStyle = palette.white;
    ctx.font = '800 15px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y + 1);
  }

  private tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string) {
    ctx.font = '700 15px Fredoka, Nunito, sans-serif';
    const w = ctx.measureText(text).width + 26;
    const cx = clamp(x, w / 2 + 8, this.L.W - w / 2 - 8);
    ctx.save();
    ctx.translate(cx, y);
    rr(ctx, -w / 2, -15, w, 30, 15);
    ctx.fillStyle = bg; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.beginPath(); ctx.moveTo(x - cx - 7, 14); ctx.lineTo(x - cx, 22); ctx.lineTo(x - cx + 7, 14);
    ctx.fillStyle = bg; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.fillRect(x - cx - 6, 11, 12, 4);
    ctx.fillStyle = palette.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  // ================================================================= debug (smoke tests)
  debug() {
    const visible = this.items.filter((i) => i.state === 'shelf').map((i) => ({ id: i.id, ...this.bounds(i) }))
      .filter((b) => b.cx > 80 && b.cx < this.L.W - 80);
    return {
      phase: this.phase, mistakes: this.mistakes,
      cart: this.cart.map((i) => ({ id: i.id, state: i.state, wrong: i.wrong })),
      visible, cartTarget: { x: this.L.cartX, y: this.L.cartY + (CART.topY - 20) * this.L.cartScale },
    };
  }
}
