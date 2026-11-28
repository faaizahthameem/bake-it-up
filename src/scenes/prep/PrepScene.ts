import type { App } from '../../app';
import type { Scene } from '../../core/SceneManager';
import { mixStageFor, bakeFamily } from '../../data/recipes';
import { game } from '../../core/GameState';
import { sfx } from '../../core/audio';
import { createFitCanvas, rr, type FitCanvas } from '../../core/canvas';
import { Particles } from '../../core/particles';
import { palette } from '../../core/palette';
import { clamp, damp, ease, lerp, Spring } from '../../core/math';
import { Picker, beginCarry, followCursor, type Candidate } from '../../core/interaction';
import { drawIngredient, ingredientArt } from '../../art/ingredients';
import { ingredientSprite, decorSprite, panSprite, dessertSprite } from '../../art/sprites';
import { blinkAmount, inkStroke, type Mood } from '../../art/style';
import {
  BOWL, SCALE_H, drawBowlBack, drawBowlContents, drawBowlFront, drawCarton, drawCheckBadge, drawCounter,
  drawEgg, drawKitchen, drawPlate, drawPourGauge, drawScale, drawShellHalf, type BowlLayer, type KitchenLayout,
} from '../../art/kitchen';
import { INGREDIENTS, type IngredientId } from '../../data/ingredients';
import { tint } from '../../art/ingredients';
import type { PrepStep } from '../../data/recipes';
import { Guide } from '../../ui/Guide';
import { Checklist } from '../../ui/Checklist';
import { StageHud, fmtTime, starsFor } from '../../ui/StageHud';
import { el } from '../../ui/dom';

type Phase = 'intro' | 'play' | 'complete';
type ToolState = 'counter' | 'held' | 'returning' | 'dropping' | 'used';

interface Tool {
  id: IngredientId;
  /** Home position as fractions of the screen (bottom-centre). */
  hx: number; hy: number;
  state: ToolState;
  /** Centre position while not on the counter. */
  x: number; y: number;
  rot: number; scale: number; hover: number; tilt: number;
  squash: Spring;
  fx: number; fy: number; p: number;
  grabDX: number; grabDY: number;
  refused: boolean;
  seed: number;
}

interface Egg { x: number; y: number; rot: number; grabDX: number; grabDY: number; prevY: number; vy: number; refused: boolean; state: 'held' | 'returning'; fx: number; fy: number; p: number }
interface Shell { x: number; y: number; vx: number; vy: number; rot: number; vr: number; side: -1 | 1; life: number }
interface Yolk { fx: number; fy: number; tx: number; ty: number; p: number }
interface Grain { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }
type Action = { kind: 'pour'; id: IngredientId; from: number; to: number } | { kind: 'place'; id: IngredientId } | { kind: 'egg' };

const HOMES: Partial<Record<IngredientId, [number, number]>> = {
  butter: [0.22, 0.66], sugar: [0.33, 0.79], eggs: [0.69, 0.645], flour: [0.8, 0.79],
};
/** Free counter spots for player-requested extras, used in order. */
const EXTRA_HOMES: [number, number][] = [[0.1, 0.8], [0.91, 0.66], [0.11, 0.62]];
const VERB: Record<string, string> = { place: 'drop in', pour: 'pour', crack: 'crack' };
const TOO_MUCH: Partial<Record<IngredientId, string>> = {
  sugar: 'Too much sugar makes a sponge sticky and can make it sink in the middle.',
  flour: 'Too much flour soaks up the moisture and makes a dry, crumbly cake.',
};
const CARTON = { w: 116, h: 100 };

/**
 * Stage 2 — Kitchen Bowl Prep. Ingredients from the grocery run go into a
 * bowl on a kitchen scale, in creaming-method order, measured by weight.
 */
export class PrepScene implements Scene {
  private root!: HTMLDivElement;
  private fc!: FitCanvas;
  private K!: KitchenLayout;
  private hud!: StageHud;
  private list!: Checklist;
  private guide!: Guide;
  private picker!: Picker<Tool>;
  private fx = new Particles();

  private phase: Phase = 'intro';
  private t = 0;
  private playTime = 0;
  private mistakes = 0;

  private steps: PrepStep[] = [];
  private tools: Tool[] = [];
  private held: { kind: 'tool'; tool: Tool } | { kind: 'egg'; egg: Egg } | null = null;
  private eggsLeft = 3;
  private returningEggs: Egg[] = [];
  private shells: Shell[] = [];
  private yolks: Yolk[] = [];
  private grains: Grain[] = [];

  private amounts: Partial<Record<IngredientId, number>> = {};
  private order: IngredientId[] = [];
  private done = new Set<IngredientId>();
  private history: Action[] = [];
  private pourSeg: { id: IngredientId; from: number } | null = null;
  private pourT = 0;
  private tickAcc = 0;

  private dispId: IngredientId | null = null;
  private tare = 0;
  private taughtTare = false;
  private taughtCrack = false;
  private gaugeA = 0;
  private bowlGlow = 0;
  private bowlSquash = new Spring(0, 0, 300, 12);
  private mood: Mood = 'happy';
  private moodT = 0;
  private coachT = 0;
  private grabbedOnce = false;
  private completeAt = 0;
  private par = 0;

  // layout (screen px)
  private s = 1;
  private sc = 1;
  private cx = 0;
  private scaleY = 0;
  private bowlY = 0;
  private rimY = 0;

  private onKey = (e: KeyboardEvent) => {
    if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'Backspace') { e.preventDefault(); this.undo(); }
  };
  private onResize = () => this.layout();

  constructor(private app: App) {}

  // ================================================================= lifecycle
  mount(host: HTMLElement) {
    sfx.music('stage');
    const recipe = game.state.recipe;
    this.steps = recipe.prepSteps;
    // Fill the carton with exactly the eggs this recipe cracks (a half-dozen carton holds up to 6).
    this.eggsLeft = Math.min(6, Math.max(1, this.steps.find((s) => s.action === 'crack')?.amount ?? 3));
    this.root = el('div', { class: 'prep' });
    this.fc = createFitCanvas('game-canvas');
    this.root.append(this.fc.canvas);
    host.append(this.root);
    this.hud = new StageHud(this.root, { stage: 2, title: 'Kitchen Bowl Prep', undoLabel: 'Undo', onUndo: () => this.undo(), onHome: () => this.goHome() });
    this.list = new Checklist(this.root, 'Recipe steps', recipe.name,
      this.steps.map((st) => ({ id: st.id, img: ingredientSprite(st.id), label: `${INGREDIENTS[st.id].name} ${st.display}` })), true);
    this.list.root.classList.add('recipe-strip');
    this.guide = new Guide(this.root);
    this.picker = new Picker<Tool>(this.app.input);
    this.app.cursor.showForPointer = true;
    this.app.cam.setPlacement('bottom-right');

    let extra = 0;
    for (const st of this.steps) {
      const [hx, hy] = HOMES[st.id] ?? EXTRA_HOMES[extra++ % EXTRA_HOMES.length];
      this.tools.push({
        id: st.id, hx, hy, state: 'counter', x: 0, y: 0, rot: 0, scale: 1, hover: 0, tilt: 0,
        squash: new Spring(0, 0, 380, 12), fx: 0, fy: 0, p: 0, grabDX: 0, grabDY: 0, refused: false, seed: Math.random() * 10,
      });
      this.amounts[st.id] = 0;
    }
    this.layout();
    this.refresh();
    addEventListener('keydown', this.onKey);
    addEventListener('resize', this.onResize);
  }

  onRevealed() {
    this.phase = 'play';
    this.hud.showCoach(this.app.input.mode,
      '<b>Pinch</b> to grab · hold it over the bowl to <b>pour</b>',
      '<b>Drag</b> over the bowl to pour · let go to stop');
    this.coachT = 7;
    this.guide.say('Let’s fill the bowl! Follow the recipe steps in order and watch the scale — bakers measure by weight.',
      { title: 'Welcome to the kitchen', mood: 'cheer', ms: 8000 });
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
    const r = game.state.recipe;
    if (mixStageFor(r) === 'laminate') {
      void this.app.manager.go('laminate', {
        kicker: 'Stage 3 of 4', title: 'Laminate & Shape', subtitle: 'Roll, fold and shape the pastry',
        icons: [panSprite(r.pan, false), dessertSprite(r.pan)],
      });
      return;
    }
    void this.app.manager.go('mixing', {
      kicker: 'Stage 3 of 4', title: 'Circular Mixing', subtitle: bakeFamily(r) === 'cookie' ? 'Mix it, then scoop the cookies' : 'Stir it into a silky batter',
      icons: [decorSprite('whisk'), decorSprite('batter'), decorSprite('spatula')],
    });
  }

  private replay() {
    sfx.click();
    void this.app.manager.go('prep', { kicker: 'Stage 2 of 4', title: 'Kitchen Bowl Prep', subtitle: 'Round two — measure it perfectly!' });
  }

  // ================================================================= layout helpers
  private layout() {
    this.fc.resize();
    const W = this.fc.w, H = this.fc.h;
    this.s = clamp(Math.min(W / 1440, H / 900), 0.55, 1.3);
    this.K = { W, H, s: this.s, counterBack: H * 0.5, counterFront: H * 0.86, vpX: W / 2, vpY: H * 0.28 };
    this.sc = this.s * 0.92;
    this.cx = W / 2;
    this.scaleY = H * 0.8;
    this.bowlY = this.scaleY - (SCALE_H - 3) * this.sc;
    this.rimY = this.bowlY + BOWL.rimY * this.sc;
    this.hud?.placeUndo(W / 2 - 58, H * 0.925);
  }

  private step(id: IngredientId) { return this.steps.find((s) => s.id === id)!; }
  private current(): PrepStep | null { return this.steps.find((s) => !this.done.has(s.id)) ?? null; }
  private overpoured(id: IngredientId) {
    const st = this.step(id);
    return st.action === 'pour' && (this.amounts[id] ?? 0) > st.amount + (st.tolerance ?? 10);
  }

  private dims(id: IngredientId) { return id === 'eggs' ? CARTON : ingredientArt(id); }

  /** Draw scale for a tool on the counter (nearer = bigger). */
  private toolScale(t: Tool) {
    const K = this.K;
    const by = t.hy * K.H;
    const depth = clamp((by - K.counterBack) / (K.counterFront - K.counterBack));
    return this.s * 1.05 * (0.88 + 0.22 * depth);
  }

  private toolBox(t: Tool) {
    const d = this.dims(t.id);
    const s = this.toolScale(t) * t.scale;
    if (t.state === 'counter') {
      const bx = t.hx * this.K.W, by = t.hy * this.K.H;
      return { cx: bx, cy: by - (d.h * s) / 2, hw: (d.w * s) / 2, hh: (d.h * s) / 2, s };
    }
    return { cx: t.x, cy: t.y, hw: (d.w * s) / 2, hh: (d.h * s) / 2, s };
  }

  private inBowlZone(x: number, y: number) {
    return Math.abs(x - this.cx) < BOWL.rx * this.sc * 1.15 && y > this.rimY - 290 * this.s && y < this.rimY + 40 * this.s;
  }

  private setMood(m: Mood, sec: number) { this.mood = m; this.moodT = sec; }

  // ================================================================= interaction
  private candidates(): Candidate<Tool>[] {
    const out: Candidate<Tool>[] = [];
    for (const t of this.tools) {
      if (t.state !== 'counter' || this.done.has(t.id)) continue;
      if (t.id === 'eggs' && this.eggsLeft <= 0) continue;
      out.push({ item: t, box: this.toolBox(t) });
    }
    return out;
  }

  private grab(t: Tool) {
    const b = this.toolBox(t);
    sfx.grab();
    if (!this.grabbedOnce) { this.grabbedOnce = true; this.hud.hideCoach(); }
    this.picker.clear();
    if (t.id === 'eggs') {
      this.eggsLeft--;
      const egg: Egg = { x: b.cx, y: b.cy - b.hh * 0.2, rot: 0, grabDX: 0, grabDY: 0, prevY: b.cy, vy: 0, refused: false, state: 'held', fx: 0, fy: 0, p: 0 };
      beginCarry(egg, this.app.input);
      this.held = { kind: 'egg', egg };
      if (!this.taughtCrack && this.current()?.id === 'eggs') {
        this.taughtCrack = true;
        this.guide.say('Tap the egg down sharply onto the rim of the bowl to crack it — or just drop it in!', { title: 'Crack it!', mood: 'wow', ms: 6000 });
      }
      return;
    }
    t.x = b.cx; t.y = b.cy;
    beginCarry(t, this.app.input);
    t.state = 'held';
    t.refused = false;
    t.tilt = 0;
    t.squash.kick(-6);
    this.held = { kind: 'tool', tool: t };
    this.fx.burst(b.cx, b.cy, { n: 6, shape: 'puff', colors: [palette.white, palette.cream], speed: 110, gravity: -40, size: 9, life: 0.5 });
  }

  /** Player tried an ingredient at the wrong time. Explain once per grab. */
  private refuse(id: IngredientId) {
    const cur = this.current();
    if (this.done.has(id)) {
      this.guide.say(`The ${INGREDIENTS[id].name.toLowerCase()} is already measured — let’s move on!`, { title: 'Already in', tone: 'tip', mood: 'happy', ms: 3500 });
      return;
    }
    if (cur && this.overpoured(cur.id)) {
      this.guide.say(`Let’s fix the ${INGREDIENTS[cur.id].name.toLowerCase()} first — tap Undo to scoop out the extra.`, { title: 'One thing at a time', tone: 'tip', mood: 'oops', ms: 5000 });
      return;
    }
    this.mistakes++;
    sfx.wrong();
    this.setMood('oops', 1.6);
    if (cur) this.list.nudge(cur.id);
    this.guide.say(this.step(id).why, { title: cur ? `Not yet — ${INGREDIENTS[cur.id].name} comes first` : 'Not yet', tone: 'oops', mood: 'oops', ms: 7000 });
  }

  private allowed(id: IngredientId) {
    const cur = this.current();
    return !!cur && cur.id === id && !this.overpoured(id);
  }

  private setDisplay(id: IngredientId) {
    if (this.dispId === id) return;
    this.dispId = id;
    this.tare = 0.6;
  }

  private sendHome(t: Tool) {
    t.state = 'returning';
    t.fx = t.x; t.fy = t.y; t.p = 0;
  }

  private releaseHeld(lost: boolean) {
    const h = this.held!;
    this.held = null;
    if (h.kind === 'egg') {
      const e = h.egg;
      if (!lost && this.inBowlZone(e.x, e.y) && this.allowed('eggs')) this.crack(e.x, Math.min(e.y, this.rimY));
      else { e.state = 'returning'; e.fx = e.x; e.fy = e.y; e.p = 0; this.returningEggs.push(e); sfx.release(); }
    } else {
      const t = h.tool;
      const st = this.step(t.id);
      if (this.pourSeg) this.endPour();
      if (!lost && st.action === 'place' && this.inBowlZone(t.x, t.y) && this.allowed(t.id)) {
        t.state = 'dropping'; t.fx = t.x; t.fy = t.y; t.p = 0;
      } else {
        if (st.action !== 'pour') sfx.release();
        this.sendHome(t);
      }
    }
    if (lost) this.guide.say('I lost sight of your hand, so I put that back on the counter.', { tone: 'tip', mood: 'wow', ms: 4000 });
  }

  // --- pouring -------------------------------------------------------------
  private updatePour(t: Tool, dt: number) {
    const zone = this.inBowlZone(t.x, t.y);
    // An active pour keeps flowing past the target until the player stops — that's the skill.
    const ok = this.allowed(t.id) || this.pourSeg?.id === t.id;
    if (zone && !ok && !t.refused) { t.refused = true; this.refuse(t.id); }
    const side = t.x <= this.cx ? 1 : -1;
    t.tilt = damp(t.tilt, zone && ok ? side * 2.15 : 0, 7, dt);
    const pouring = zone && ok && Math.abs(t.rot) > 1.45;
    if (!pouring) { if (this.pourSeg) this.endPour(); return; }

    const st = this.step(t.id);
    if (!this.pourSeg) {
      this.pourSeg = { id: t.id, from: this.amounts[t.id] ?? 0 };
      this.pourT = 0;
      this.setDisplay(t.id);
      if (!this.order.includes(t.id)) this.order.push(t.id);
      if (!this.taughtTare) {
        this.taughtTare = true;
        this.guide.say(`I pressed TARE to zero the scale, so it only weighs the ${INGREDIENTS[t.id].name.toLowerCase()}. Let go when it reads ${st.amount} g!`,
          { title: 'Watch the scale', tone: 'tip', mood: 'wow', ms: 6000 });
      }
    }
    this.pourT += dt;
    // Small amounts (a splash of vanilla) pour slower so they can be measured.
    // Tiny amounts (5 g of salt, 7 g of yeast) pour slowly enough to hit the target.
    const rate = (30 + 64 * Math.min(1, this.pourT / 1.3)) * clamp(st.amount / 175, 0.035, 1);
    const before = this.amounts[t.id] ?? 0;
    const g = Math.min(before + rate * dt, st.amount * 2.2);
    this.amounts[t.id] = g;
    this.tickAcc += g - before;
    if (this.tickAcc > 9) { this.tickAcc = 0; sfx.tick(g / st.amount); }

    // grain stream from the spout
    const d = this.dims(t.id);
    const hh = (d.h * this.toolBox(t).s) / 2;
    const spx = t.x + Math.sin(t.rot) * hh * 0.92, spy = t.y - Math.cos(t.rot) * hh * 0.92;
    const surface = this.rimY + 12 * this.sc;
    const custom = INGREDIENTS[t.id].custom;
    const color = custom ? tint(custom.color, 0.1) : t.id === 'sugar' ? '#FFFFFF' : '#FFF4E0';
    for (let i = 0; i < 4; i++) {
      const fall = Math.max(20, surface - spy);
      const vy0 = 40 + Math.random() * 40, gacc = 1600;
      const life = (-vy0 + Math.sqrt(vy0 * vy0 + 2 * gacc * fall)) / gacc;
      this.grains.push({ x: spx + (Math.random() - 0.5) * 8, y: spy, vx: (this.cx - spx) * 0.15 + (Math.random() - 0.5) * 30, vy: vy0, life, color, r: 2 + Math.random() * 2.2 });
    }
    if (t.id === 'flour' && Math.random() < 0.3) {
      this.fx.burst(this.cx + (Math.random() - 0.5) * 80 * this.sc, surface, { n: 1, shape: 'puff', colors: [palette.white], speed: 40, gravity: -30, size: 12, life: 0.7 });
    }
  }

  private endPour() {
    const seg = this.pourSeg!;
    this.pourSeg = null;
    const id = seg.id;
    const g = this.amounts[id] ?? 0;
    if (g - seg.from < 0.5) return;
    this.history.push({ kind: 'pour', id, from: seg.from, to: g });
    const st = this.step(id);
    const tol = st.tolerance ?? 10;
    const name = INGREDIENTS[id].name;
    if (g > st.amount + tol) {
      if (this.held?.kind === 'tool') this.held.tool.refused = true; // keep this lesson on screen
      this.mistakes++;
      sfx.wrong();
      this.setMood('oops', 2.5);
      this.guide.say(`${TOO_MUCH[id] ?? 'That’s more than the recipe needs.'} Tap Undo to scoop it back out and try again.`,
        { title: `Whoa — ${Math.round(g)} g is ${Math.round(g - st.amount)} g too much!`, tone: 'oops', mood: 'oops', ms: 8000 });
    } else if (g >= st.amount - tol) {
      this.completeStep(id);
    } else {
      this.guide.say(`${Math.round(g)} of ${st.amount} g — tip it again to add a little more.`, { title: `Keep going with the ${name.toLowerCase()}`, tone: 'tip', mood: 'happy', ms: 4000 });
    }
    this.refresh();
  }

  // --- placing & cracking ----------------------------------------------------
  private landPlace(t: Tool) {
    t.state = 'used';
    const st = this.step(t.id);
    this.amounts[t.id] = st.amount;
    if (!this.order.includes(t.id)) this.order.push(t.id);
    this.history.push({ kind: 'place', id: t.id });
    this.setDisplay(t.id);
    this.tare = 0;
    this.bowlSquash.kick(10);
    sfx.plop();
    this.fx.burst(this.cx, this.rimY, { n: 10, shape: 'dot', colors: [palette.yellow, palette.yellowDeep], speed: 220, size: 7, gravity: 600 });
    this.completeStep(t.id);
  }

  private crack(x: number, y: number) {
    this.held = null;
    sfx.crack();
    this.bowlSquash.kick(4);
    for (const side of [-1, 1] as const) {
      this.shells.push({ x, y: y - 10, vx: side * (90 + Math.random() * 60), vy: -260 - Math.random() * 80, rot: 0, vr: side * 6, side, life: 0.9 });
    }
    const tx = this.cx + (Math.random() - 0.5) * 60 * this.sc;
    this.yolks.push({ fx: x, fy: y, tx, ty: this.rimY + 10 * this.sc, p: 0 });
    this.fx.burst(x, y, { n: 8, shape: 'dot', colors: ['#FFF0DA', palette.white], speed: 200, size: 5, gravity: 900 });
  }

  private landYolk() {
    this.amounts.eggs = (this.amounts.eggs ?? 0) + 1;
    if (!this.order.includes('eggs')) this.order.push('eggs');
    this.history.push({ kind: 'egg' });
    this.setDisplay('eggs');
    this.tare = 0;
    sfx.plop();
    this.bowlSquash.kick(6);
    const n = this.amounts.eggs;
    const st = this.step('eggs');
    this.list.setLabel('eggs', `${this.steps.indexOf(st) + 1}. Eggs ${n}/${st.amount}`);
    if (n >= st.amount) this.completeStep('eggs');
    else {
      sfx.correct();
      this.setMood('cheer', 1);
      this.guide.say(st.amount - n === 1 ? 'Lovely — one more egg!' : `Perfect crack! ${st.amount - n} more to go.`, { title: `Egg ${n} of ${st.amount}`, tone: 'good', mood: 'cheer', ms: 3500 });
    }
    this.refresh();
  }

  private completeStep(id: IngredientId) {
    this.done.add(id);
    const st = this.step(id);
    sfx.correct();
    this.setMood('cheer', 1.8);
    this.fx.burst(this.cx, this.rimY - 20 * this.s, { n: 22, shape: 'sparkle', speed: 320, size: 11, gravity: 200 });
    this.fx.burst(this.cx, this.rimY - 20 * this.s, { n: 8, shape: 'heart', colors: [palette.pinkDeep, palette.pink], speed: 220, size: 9, gravity: -60, life: 1.1 });
    this.guide.say(st.done, { title: `${INGREDIENTS[id].name} ✓ ${st.action === 'crack' ? `${st.amount} eggs` : `${Math.round(this.amounts[id] ?? 0)} g`}`, tone: 'good', mood: 'cheer' });
    this.refresh();
    if (!this.current()) this.complete();
  }

  private undo() {
    if (this.phase !== 'play' || this.held) return;
    const a = this.history.pop();
    if (!a) return;
    sfx.undo();
    if (a.kind === 'pour') {
      this.amounts[a.id] = a.from;
      this.done.delete(a.id);
      if (a.from === 0) this.order = this.order.filter((o) => o !== a.id);
      this.setDisplay(a.id);
      this.fx.burst(this.cx, this.rimY, { n: 8, shape: 'puff', colors: [palette.white], speed: 120, gravity: -80, size: 10, life: 0.6 });
      this.guide.say(`Scooped the ${INGREDIENTS[a.id].name.toLowerCase()} back out — the scale reads ${Math.round(a.from)} g again.`, { tone: 'tip', mood: 'happy', ms: 3500 });
    } else if (a.kind === 'place') {
      this.amounts[a.id] = 0;
      this.done.delete(a.id);
      this.order = this.order.filter((o) => o !== a.id);
      const t = this.tools.find((x) => x.id === a.id)!;
      t.x = this.cx; t.y = this.rimY - 40 * this.s;
      this.sendHome(t);
      this.guide.say(`${INGREDIENTS[a.id].name} is back on its plate.`, { tone: 'tip', ms: 3000 });
    } else {
      this.amounts.eggs = Math.max(0, (this.amounts.eggs ?? 0) - 1);
      this.done.delete('eggs');
      if (!this.amounts.eggs) this.order = this.order.filter((o) => o !== 'eggs');
      this.eggsLeft++;
      const st = this.step('eggs');
      this.list.setLabel('eggs', `${this.steps.indexOf(st) + 1}. Eggs ${this.amounts.eggs ? `${this.amounts.eggs}/${st.amount}` : st.display}`);
      this.guide.say('Fished that egg out — a fresh one is back in the carton.', { tone: 'tip', ms: 3000 });
    }
    this.refresh();
  }

  private refresh() {
    let n = 0;
    for (const st of this.steps) {
      const on = this.done.has(st.id);
      if (on) n++;
      this.list.setChecked(st.id, on);
    }
    this.list.setProgress(n);
    this.list.setActive(this.current()?.id ?? null);
    const cur = this.current();
    this.hud.setUndo(this.history.length > 0 && this.phase === 'play', !!cur && this.overpoured(cur.id));
  }

  private complete() {
    this.phase = 'complete';
    this.completeAt = this.t;
    this.hud.setUndo(false);
    this.hud.hideCoach();
    const stars = starsFor(this.mistakes);
    const pours = this.steps.filter((s) => s.action === 'pour');
    const err = pours.reduce((a, s) => a + Math.abs((this.amounts[s.id] ?? 0) - s.amount) / s.amount, 0) / Math.max(1, pours.length);
    const accuracy = Math.round(100 - err * 100);
    game.set({ bowl: this.steps.map((s) => ({ id: s.id, amount: Math.round(this.amounts[s.id] ?? 0) })) });
    game.completeStage('prep', { timeSec: this.playTime, mistakes: this.mistakes, stars });
    setTimeout(() => {
      sfx.fanfare();
      this.fx.rain(this.K.W, 160);
      this.guide.say('Everything’s measured and in the bowl. Next up: mixing it into a silky batter!', { title: 'Prep complete!', tone: 'good', mood: 'cheer', ms: 0 });
    }, 450);
    const m = this.mistakes;
    setTimeout(() => this.hud.showResult({
      ribbon: 'Bowl ready!', stars,
      verdict: m === 0 ? 'Measured like a pro pastry chef!' : m <= 2 ? 'Lovely work — you’re getting a feel for the scale.' : 'You made it! Order and measuring take practice.',
      stats: [
        { value: fmtTime(this.playTime), label: 'time' },
        { value: `${accuracy}%`, label: 'accuracy' },
        { value: String(m), label: m === 1 ? 'slip-up' : 'slip-ups' },
      ],
      items: this.steps.map((s) => ({
        img: ingredientSprite(s.id, 'cheer'), name: INGREDIENTS[s.id].name,
        caption: s.action === 'crack' ? `× ${this.amounts[s.id]}` : `${Math.round(this.amounts[s.id] ?? 0)} g`,
      })),
      next: { label: 'Next: Circular Mixing', sub: 'Whisk it up', onClick: () => this.next() },
      onReplay: () => this.replay(), onHome: () => this.goHome(),
    }), 1500);
  }

  // ================================================================= frame
  update(dt: number) {
    this.t += dt;
    const input = this.app.input;
    if (this.fc.resize()) this.layout();
    this.par = damp(this.par, input.visible ? input.x / this.K.W - 0.5 : 0, 3, dt);

    if (this.phase === 'play') {
      this.playTime += dt;
      this.hud.setTimer(this.playTime);
      if (this.coachT > 0 && (this.coachT -= dt) <= 0) this.hud.hideCoach();
    }

    // --- input ----------------------------------------------------------------
    let zoneOk = false;
    if (this.phase === 'play' && !this.held) {
      const t = this.picker.update(this.candidates());
      if (t) this.grab(t);
    } else if (!this.held) {
      this.picker.clear();
    }
    if (this.held) {
      if (this.phase !== 'play') this.releaseHeld(false);
      else if (this.held.kind === 'tool') {
        const t = this.held.tool;
        t.scale = damp(t.scale, 1.1, 14, dt);
        followCursor(t, input, dt, this.t, 0, t.tilt);
        const st = this.step(t.id);
        if (st.action === 'pour') this.updatePour(t, dt);
        else if (this.inBowlZone(t.x, t.y) && !this.allowed(t.id) && !t.refused) { t.refused = true; this.refuse(t.id); }
        zoneOk = this.inBowlZone(t.x, t.y) && this.allowed(t.id);
        input.hint = zoneOk ? 'drop' : 'grab';
        if (zoneOk && st.action === 'place') input.setMagnet(this.cx, this.rimY - 60 * this.s, input.usingHand ? 0.25 : 0);
        if (!input.down) this.releaseHeld(input.lostRelease);
      } else {
        const e = this.held.egg;
        e.prevY = e.y;
        followCursor(e, input, dt, this.t, 0);
        e.vy = damp(e.vy, (e.y - e.prevY) / Math.max(dt, 1e-3), 20, dt);
        const ok = this.allowed('eggs');
        const zone = this.inBowlZone(e.x, e.y);
        if (zone && !ok && !e.refused) { e.refused = true; this.refuse('eggs'); }
        zoneOk = zone && ok;
        input.hint = zoneOk ? 'drop' : 'grab';
        const rimLine = this.rimY - 6 * this.sc;
        const overRim = Math.abs(e.x - this.cx) < BOWL.rx * this.sc * 0.98;
        if (ok && overRim && e.prevY < rimLine && e.y >= rimLine && e.vy > 260) this.crack(e.x, this.rimY);
        else if (!input.down) this.releaseHeld(input.lostRelease);
      }
    }

    // --- tools / eggs / effects --------------------------------------------------
    for (const t of this.tools) this.updateTool(t, dt);
    for (let i = this.returningEggs.length - 1; i >= 0; i--) {
      const e = this.returningEggs[i];
      e.p = Math.min(1, e.p + dt / 0.45);
      const carton = this.tools.find((x) => x.id === 'eggs')!;
      const b = this.toolBox(carton);
      e.x = lerp(e.fx, b.cx, ease.outCubic(e.p));
      e.y = lerp(e.fy, b.cy, ease.outCubic(e.p)) - Math.sin(Math.PI * e.p) * 50;
      if (e.p >= 1) { this.returningEggs.splice(i, 1); this.eggsLeft++; carton.squash.kick(8); }
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt; sh.vy += 1400 * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.rot += sh.vr * dt;
      if (sh.life <= 0) this.shells.splice(i, 1);
    }
    for (let i = this.yolks.length - 1; i >= 0; i--) {
      const y = this.yolks[i];
      y.p = Math.min(1, y.p + dt / 0.28);
      if (y.p >= 1) { this.yolks.splice(i, 1); this.landYolk(); }
    }
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const g = this.grains[i];
      g.life -= dt; g.vy += 1600 * dt; g.x += g.vx * dt; g.y += g.vy * dt;
      if (g.life <= 0) { this.grains[i] = this.grains[this.grains.length - 1]; this.grains.pop(); }
    }
    this.fx.update(dt);
    this.bowlSquash.update(dt);
    if (this.tare > 0) this.tare = Math.max(0, this.tare - dt);
    if (this.moodT > 0) this.moodT -= dt;
    this.bowlGlow = damp(this.bowlGlow, zoneOk ? 1 : 0, 10, dt);
    const showGauge = (this.held?.kind === 'tool' && this.step(this.held.tool.id).action === 'pour' && this.allowed(this.held.tool.id)) || !!this.pourSeg;
    this.gaugeA = damp(this.gaugeA, showGauge ? 1 : 0, 9, dt);

    this.render(zoneOk);
  }

  private updateTool(t: Tool, dt: number) {
    t.squash.update(dt);
    t.hover = damp(t.hover, t === this.picker.hovered ? 1 : 0, 16, dt);
    if (t.state === 'counter') t.scale = damp(t.scale, 1 + t.hover * 0.08, 14, dt);
    if (t.state === 'returning') {
      t.p = Math.min(1, t.p + dt / 0.5);
      const home = this.homeCenter(t);
      const k = ease.outCubic(t.p);
      t.x = lerp(t.fx, home.x, k);
      t.y = lerp(t.fy, home.y, k) - Math.sin(Math.PI * t.p) * 50 * this.s;
      t.rot = damp(t.rot, 0, 10, dt);
      t.tilt = 0;
      t.scale = damp(t.scale, 1, 10, dt);
      if (t.p >= 1) { t.state = 'counter'; t.rot = 0; t.squash.kick(10); }
    } else if (t.state === 'dropping') {
      t.p = Math.min(1, t.p + dt / 0.32);
      const k = ease.inCubic(t.p);
      t.x = lerp(t.fx, this.cx, k);
      t.y = lerp(t.fy, this.rimY + 4 * this.s, k);
      t.scale = lerp(1.1, 0.7, k);
      t.rot = damp(t.rot, 0, 10, dt);
      if (t.p >= 1) this.landPlace(t);
    }
  }

  private homeCenter(t: Tool) {
    const d = this.dims(t.id);
    const s = this.toolScale(t);
    return { x: t.hx * this.K.W, y: t.hy * this.K.H - (d.h * s) / 2 };
  }

  // ================================================================= render
  private render(zoneOk: boolean) {
    const ctx = this.fc.begin();
    const K = this.K;
    const t = this.t;
    drawKitchen(ctx, K, t, this.par);
    drawCounter(ctx, K);

    // counter items (back to front)
    const order = [...this.tools].sort((a, b) => a.hy - b.hy);
    for (const tool of order) {
      const bx = tool.hx * K.W, by = tool.hy * K.H;
      const s = this.toolScale(tool);
      const d = this.dims(tool.id);
      // contact shadow (only while it's sitting there)
      if (tool.state === 'counter' || tool.id === 'eggs') {
        ctx.fillStyle = 'rgba(90,58,46,0.13)';
        ctx.beginPath(); ctx.ellipse(bx, by - 2, (d.w * s) / 2 * 0.95, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (tool.id === 'butter' && tool.state !== 'counter') {
        ctx.save(); ctx.translate(bx, by); ctx.scale(s, s); drawPlate(ctx); ctx.restore();
      }
      if (tool.id === 'eggs') {
        const b = this.toolBox(tool);
        if (tool.hover > 0.05) this.hoverGlow(ctx, b, tool.hover);
        ctx.save(); ctx.translate(bx, by); ctx.scale(b.s * (1 + tool.squash.x * 0.01), b.s * (1 - tool.squash.x * 0.01));
        drawCarton(ctx, this.eggsLeft, t, blinkAmount(t, 3));
        ctx.restore();
      } else if (tool.state === 'counter') {
        const b = this.toolBox(tool);
        if (tool.hover > 0.05) this.hoverGlow(ctx, b, tool.hover);
        drawIngredient(ctx, tool.id, bx, by - tool.hover * 5, b.s, {
          t: t + tool.seed, seed: tool.seed, squash: tool.squash.x * 0.02,
          rot: Math.sin(t * 12 + tool.seed) * 0.04 * tool.hover,
          mood: this.done.has(tool.id) ? 'cheer' : undefined,
        });
      }
      if (this.done.has(tool.id)) {
        const b = this.toolBox(tool);
        drawCheckBadge(ctx, bx + b.hw * 0.75, by - b.hh * 2 + 4, 14 * this.s);
      }
    }
    for (const tool of this.tools) if (tool.state === 'returning') this.drawCarried(ctx, tool);

    // scale + bowl
    const sq = this.bowlSquash.x * 0.01;
    const cur = this.current();
    const disp = this.dispId;
    const dispStep = disp ? this.step(disp) : null;
    const grams = disp ? (disp === 'eggs' ? (this.amounts.eggs ?? 0) * 50 : this.amounts[disp] ?? 0) : 0;
    ctx.save(); ctx.translate(this.cx, this.scaleY); ctx.scale(this.sc, this.sc);
    ctx.fillStyle = 'rgba(90,58,46,0.14)';
    ctx.beginPath(); ctx.ellipse(0, 0, 180, 12, 0, 0, Math.PI * 2); ctx.fill();
    drawScale(ctx, grams, dispStep?.action === 'pour' ? dispStep.amount : 0, dispStep?.tolerance ?? 10, this.tare, dispStep?.action === 'pour');
    ctx.restore();

    const mood: Mood = this.phase === 'complete' ? 'cheer' : this.moodT > 0 ? this.mood
      : cur && this.overpoured(cur.id) ? 'oops' : zoneOk ? 'wow' : 'happy';
    const hop = this.phase === 'complete' ? Math.abs(Math.sin((t - this.completeAt) * 6)) * -10 * Math.max(0, 1 - (t - this.completeAt) / 3) : 0;
    const bowlT = () => { ctx.translate(this.cx, this.bowlY + hop); ctx.scale(this.sc * (1 + sq), this.sc * (1 - sq)); };
    ctx.save(); bowlT(); drawBowlBack(ctx);
    drawBowlContents(ctx, this.layers(), t);
    ctx.restore();
    // falling yolks
    for (const y of this.yolks) {
      const k = ease.inCubic(y.p);
      const x = lerp(y.fx, y.tx, k), yy = lerp(y.fy, y.ty, k);
      ctx.beginPath(); ctx.ellipse(x, yy, 12 * this.s, 14 * this.s, 0, 0, Math.PI * 2);
      ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2.2);
    }
    ctx.save(); bowlT(); drawBowlFront(ctx, mood, blinkAmount(t, 5), this.bowlGlow); ctx.restore();

    // pour stream
    for (const g of this.grains) {
      ctx.fillStyle = g.color;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * this.s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,46,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // shells
    for (const sh of this.shells) {
      ctx.save(); ctx.globalAlpha = Math.min(1, sh.life * 2);
      ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot); ctx.scale(0.8 * this.s, 0.8 * this.s);
      drawShellHalf(ctx, sh.side);
      ctx.restore();
    }

    // gauge
    const gId = this.pourSeg?.id ?? (this.held?.kind === 'tool' ? this.held.tool.id : null);
    if (gId && this.step(gId).action === 'pour') {
      const st = this.step(gId);
      drawPourGauge(ctx, this.cx - 255 * this.s, this.rimY - 60 * this.s, 46 * this.s, this.amounts[gId] ?? 0, st.amount, st.tolerance ?? 10, INGREDIENTS[gId].name, this.gaugeA);
    }

    // hover tag
    const hv = this.picker.hovered;
    if (hv && !this.held && this.phase === 'play') {
      const b = this.toolBox(hv);
      this.tag(ctx, `${INGREDIENTS[hv.id].name} · ${VERB[this.step(hv.id).action]}`, b.cx, b.cy - b.hh - 18, palette.white);
    }
    if (zoneOk && this.held?.kind === 'tool' && this.step(this.held.tool.id).action === 'place') {
      this.tag(ctx, 'Drop it in!', this.cx, this.rimY - 70 * this.s, palette.green);
    }

    // held
    for (const e of this.returningEggs) this.drawEggAt(ctx, e.x, e.y, 0, 'happy');
    if (this.held?.kind === 'tool') this.drawCarried(ctx, this.held.tool);
    else if (this.held?.kind === 'egg') this.drawEggAt(ctx, this.held.egg.x, this.held.egg.y, this.held.egg.rot, 'wow');
    for (const tool of this.tools) if (tool.state === 'dropping') this.drawCarried(ctx, tool);
    this.fx.draw(ctx);
  }

  private layers(): BowlLayer[] {
    const out: BowlLayer[] = [];
    this.order.forEach((id, i) => {
      if (id === 'eggs') for (let k = 0; k < (this.amounts.eggs ?? 0); k++) out.push({ id, amount: 1, seed: 3 + k * 2.3 });
      else out.push({ id, amount: this.amounts[id] ?? 0, seed: i * 1.9 + 0.4 });
    });
    return out;
  }

  /** Draws a carried tool rotating about its centre. */
  private drawCarried(ctx: CanvasRenderingContext2D, t: Tool) {
    const d = this.dims(t.id);
    const s = this.toolScale(t) * t.scale;
    const hh = (d.h * s) / 2;
    const ax = t.x - Math.sin(t.rot) * hh, ay = t.y + Math.cos(t.rot) * hh;
    drawIngredient(ctx, t.id, ax, ay, s, {
      t: this.t + t.seed, seed: t.seed, rot: t.rot, squash: t.squash.x * 0.02, bare: true,
      mood: t.state === 'held' ? (Math.abs(t.tilt) > 1 ? 'cheer' : 'wow') : undefined,
    });
  }

  private drawEggAt(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, mood: Mood) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(this.s * 1.05, this.s * 1.05);
    drawEgg(ctx, mood, blinkAmount(this.t, 1));
    ctx.restore();
  }

  private hoverGlow(ctx: CanvasRenderingContext2D, b: { cx: number; cy: number; hw: number; hh: number }, a: number) {
    ctx.save(); ctx.globalAlpha = a * 0.5; ctx.fillStyle = palette.mint;
    ctx.beginPath(); ctx.ellipse(b.cx, b.cy - 4, b.hw + 14, b.hh + 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  private tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string) {
    ctx.font = '700 15px Fredoka, Nunito, sans-serif';
    const w = ctx.measureText(text).width + 26;
    const cx = clamp(x, w / 2 + 8, this.K.W - w / 2 - 8);
    ctx.save(); ctx.translate(cx, y);
    rr(ctx, -w / 2, -15, w, 30, 15);
    ctx.fillStyle = bg; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.fillStyle = palette.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  // ================================================================= debug (smoke tests)
  debug() {
    return {
      phase: this.phase, mistakes: this.mistakes, eggsLeft: this.eggsLeft,
      current: this.current()?.id ?? null, amounts: { ...this.amounts }, done: [...this.done],
      tools: Object.fromEntries(this.tools.map((t) => { const b = this.toolBox(t); return [t.id, { x: b.cx, y: b.cy }]; })),
      pour: { x: this.cx - 60 * this.s, y: this.rimY - 150 * this.s },
      rim: { x: this.cx + 30 * this.s, y: this.rimY },
    };
  }
}
