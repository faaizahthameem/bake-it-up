import type { App } from '../../app';
import type { Scene } from '../../core/SceneManager';
import { game } from '../../core/GameState';
import { sfx } from '../../core/audio';
import { createFitCanvas, rr, type FitCanvas } from '../../core/canvas';
import { Particles } from '../../core/particles';
import { palette } from '../../core/palette';
import { clamp, damp, ease, lerp } from '../../core/math';
import { Picker, type Candidate } from '../../core/interaction';
import { drawTopCounter, drawMeter } from '../../art/mixing';
import {
  drawPastry, drawRollingPin, drawPastryWheel, drawPastryBrush, drawButterSlab, drawEggWashBowl, pastryColor,
} from '../../art/pastry';
import { panSprite, dessertSprite, decorSprite, sprite } from '../../art/sprites';
import { inkStroke, sparkle } from '../../art/style';
import { isPastryPan, type PastryShape } from '../../data/recipes';
import { bakeNoun } from '../../data/recipeLook';
import { Guide } from '../../ui/Guide';
import { Checklist } from '../../ui/Checklist';
import { StageHud, fmtTime, starsFor } from '../../ui/StageHud';
import { el } from '../../ui/dom';
import { race } from '../../net/RaceSession';

type Phase = 'intro' | 'play' | 'complete';
type Step = 'roll' | 'butter' | 'fold' | 'cut' | 'shape' | 'wash';
type Target = 'pin' | 'butter' | 'flapL' | 'flapR' | 'wheel' | 'brush' | `piece${number}`;

const TURNS = 3;
const DOUGH = '#F6E3C2';
const WARM_RATE = 0.022; // per second once the butter is in
const WARM_PER_ROLL = 0.09;

interface Piece {
  poly: [number, number][]; // dough-local, relative to the dough centre
  state: 'cut' | 'shaping' | 'flying' | 'tray';
  p: number; // shaping progress 0..1
  x: number; y: number; fx: number; fy: number; fly: number;
  gloss: number;
}

interface CutLine { a: [number, number]; b: [number, number]; hits: boolean[]; done: boolean }

const TEXT: Record<PastryShape, { shape: string; how: string; done: string }> = {
  croissant: {
    shape: 'Roll each triangle up from the wide end to the tip — drag it upwards!',
    how: 'Roll up',
    done: 'Rolling from the wide end gives croissants their crescent shape and spiral of layers.',
  },
  painAuChocolat: {
    shape: 'Roll each rectangle around a stick of chocolate — drag it upwards!',
    how: 'Roll up',
    done: 'The chocolate sticks melt into gooey stripes while the pastry around them puffs up.',
  },
  danish: {
    shape: 'Fold each square’s corners into the middle — drag it upwards to fold and add jam!',
    how: 'Fold',
    done: 'Folding the corners in traps the jam and makes pretty pinwheel points that crisp up in the oven.',
  },
};

/**
 * Stage 3 for laminated pastries: roll the dough, lock in cold butter, letter-fold
 * it into layers (watching the butter temperature), cut, shape and egg-wash.
 */
export class LaminateScene implements Scene {
  private root!: HTMLDivElement;
  private fc!: FitCanvas;
  private hud!: StageHud;
  private list!: Checklist;
  private guide!: Guide;
  private picker!: Picker<Target>;
  private chillBtn!: HTMLButtonElement;
  private fx = new Particles();
  private kind: PastryShape = isPastryPan(game.state.recipe.pan) ? game.state.recipe.pan : 'croissant';

  private phase: Phase = 'intro';
  private step: Step = 'roll';
  private t = 0;
  private playTime = 0;
  private mistakes = 0;

  // dough
  private dw = 0; private dh = 0; // current size (px)
  private rollFrom = { w: 0, h: 0 };
  private rollP = 0;
  private butterIn = false;
  private turn = 0; // completed fold turns
  private flapL = 0; private flapR = 0; // fold progress 0..1
  private layers = 1;
  private warmth = 0;
  private melts = 0;
  private chilling = 0;
  private warned = false;

  // tools
  private held: Target | null = null;
  private grabX = 0; private grabY = 0;
  private lastX = 0; private lastY = 0;
  private wheelSpin = 0;
  private brushWet = false;

  private lines: CutLine[] = [];
  private pieces: Piece[] = [];
  private spread = 0;

  // layout
  private W = 0; private H = 0; private s = 1;
  private cx = 0; private cy = 0; private tw = 0; private th = 0;

  constructor(private app: App) {}

  // ================================================================= lifecycle
  mount(host: HTMLElement) {
    sfx.music('mixing');
    this.root = el('div', { class: 'laminate' });
    this.fc = createFitCanvas('game-canvas');
    this.root.append(this.fc.canvas);
    host.append(this.root);
    this.hud = new StageHud(this.root, { stage: 3, title: 'Laminate & Shape', onHome: () => this.goHome() });
    const ico = (draw: (ctx: CanvasRenderingContext2D) => void, key: string) => sprite(`lam:${key}`, 60, 60, (ctx) => { ctx.translate(30, 30); draw(ctx); });
    this.list = new Checklist(this.root, 'Pastry steps', game.state.recipe.name, [
      { id: 'roll', img: ico((c) => { c.scale(0.26, 0.26); drawRollingPin(c); }, 'pin'), label: 'Roll out' },
      { id: 'butter', img: ico((c) => drawButterSlab(c, 40, 26), 'butter'), label: 'Add butter' },
      { id: 'fold', img: ico((c) => { c.fillStyle = DOUGH; rr(c, -18, -14, 36, 28, 6); c.fill(); inkStroke(c, 2); c.beginPath(); c.moveTo(-6, -14); c.lineTo(-6, 14); c.moveTo(6, -14); c.lineTo(6, 14); inkStroke(c, 1.6, 'rgba(90,58,46,.5)'); }, 'fold'), label: `Fold 0/${TURNS}` },
      { id: 'cut', img: ico((c) => { c.translate(0, 14); c.scale(0.45, 0.45); drawPastryWheel(c, 0); }, 'wheel'), label: 'Cut' },
      { id: 'shape', img: dessertSprite(this.kind), label: 'Shape' },
      { id: 'wash', img: ico((c) => { c.translate(0, 22); c.scale(0.5, 0.5); drawPastryBrush(c, true); }, 'brush'), label: 'Egg wash' },
    ], true);
    this.guide = new Guide(this.root);
    this.picker = new Picker<Target>(this.app.input);
    this.chillBtn = el('button', { class: 'btn-soft chill-btn', type: 'button', hidden: '' }, 'Chill in fridge');
    this.chillBtn.addEventListener('click', () => this.chill());
    this.root.append(this.chillBtn);
    this.app.cursor.showForPointer = true;
    this.app.cam.setPlacement('bottom-right');
    this.layout();
    this.dw = this.tw * 0.32; this.dh = this.th * 0.5;
    this.rollFrom = { w: this.dw, h: this.dh };
    this.refresh();
  }

  onRevealed() {
    this.phase = 'play';
    this.hud.showCoach(this.app.input.mode,
      '<b>Pinch</b> the rolling pin · roll it <b>back and forth</b> over the dough',
      '<b>Drag</b> the rolling pin <b>back and forth</b> over the dough');
    setTimeout(() => this.hud.hideCoach(), 7000);
    this.guide.say(`Let’s make ${bakeNoun(game.state.recipe)}! First, roll the dough into a big rectangle — even pressure keeps it the same thickness everywhere.`,
      { title: 'Laminating time', mood: 'cheer', ms: 8000 });
  }

  unmount() { this.guide.destroy(); this.hud.destroy(); this.root.remove(); }

  private goHome() {
    if (this.app.manager.transitioning) return;
    sfx.click();
    void this.app.manager.go('landing', { kicker: 'See you soon', title: 'Back to the bakery' });
  }
  private replay() {
    sfx.click();
    void this.app.manager.go('laminate', { kicker: 'Stage 3 of 4', title: 'Laminate & Shape', subtitle: 'Round two — flakier this time!' });
  }
  private next() {
    sfx.click();
    void this.app.manager.go('oven', {
      kicker: 'Stage 4 of 4', title: 'Oven Baking', subtitle: 'Bake them golden and flaky',
      icons: [decorSprite('oven'), panSprite(game.state.recipe.pan, false), panSprite(game.state.recipe.pan, true)],
    });
  }

  private layout() {
    this.fc.resize();
    this.W = this.fc.w; this.H = this.fc.h;
    this.s = clamp(Math.min(this.W / 1440, this.H / 900), 0.55, 1.3);
    this.cx = this.W * 0.46; this.cy = this.H * 0.55;
    this.tw = Math.min(520 * this.s, this.W * 0.42); this.th = Math.min(300 * this.s, this.H * 0.36);
  }

  // ================================================================= positions
  private home(t: 'pin' | 'butter' | 'wheel' | 'brush') {
    const { W, H } = this;
    return t === 'pin' ? { x: W * 0.15, y: H * 0.34 } : t === 'butter' ? { x: W * 0.15, y: H * 0.6 }
      : t === 'wheel' ? { x: W * 0.83, y: H * 0.3 } : { x: W * 0.77, y: H * 0.84 };
  }
  private bowlPos() { return { x: this.W * 0.68, y: this.H * 0.85 }; }
  private trayRect() { const s = this.s; return { x: this.W * 0.84, y: this.H * 0.57, w: 230 * s, h: 170 * s }; }
  private traySlot(i: number) {
    const r = this.trayRect();
    return { x: r.x + (i % 2 ? 0.25 : -0.25) * r.w, y: r.y + (i < 2 ? -0.22 : 0.22) * r.h };
  }
  private doughRect() { return { x: this.cx - this.dw / 2, y: this.cy - this.dh / 2, w: this.dw, h: this.dh }; }
  private overDough(x: number, y: number, pad = 30) {
    const d = this.doughRect();
    return x > d.x - pad && x < d.x + d.w + pad && y > d.y - pad && y < d.y + d.h + pad;
  }

  // ================================================================= interaction
  private candidates(): Candidate<Target>[] {
    const s = this.s, out: Candidate<Target>[] = [];
    const box = (x: number, y: number, hw: number, hh: number) => ({ cx: x, cy: y, hw, hh });
    if (this.chilling > 0) return out;
    if (this.step === 'roll' || (this.step === 'fold' && this.flapL >= 1 && this.flapR >= 1)) {
      const p = this.home('pin'); out.push({ item: 'pin', box: box(p.x, p.y, 110 * s, 30 * s) });
    }
    if (this.step === 'butter') { const p = this.home('butter'); out.push({ item: 'butter', box: box(p.x, p.y, 70 * s, 45 * s) }); }
    if (this.step === 'fold') {
      const d = this.doughRect();
      if (this.flapL < 1) out.push({ item: 'flapL', box: box(d.x + d.w / 6, this.cy, d.w / 6 + 14, d.h / 2) });
      else if (this.flapR < 1) out.push({ item: 'flapR', box: box(d.x + d.w * 5 / 6, this.cy, d.w / 6 + 14, d.h / 2) });
    }
    if (this.step === 'cut') { const p = this.home('wheel'); out.push({ item: 'wheel', box: box(p.x, p.y - 30 * s, 30 * s, 60 * s) }); }
    if (this.step === 'shape') {
      this.pieces.forEach((pc, i) => {
        if (pc.state !== 'cut') return;
        const b = this.pieceBounds(pc);
        out.push({ item: `piece${i}`, box: b });
      });
    }
    if (this.step === 'wash') { const p = this.home('brush'); out.push({ item: 'brush', box: box(p.x, p.y - 40 * s, 24 * s, 50 * s) }); }
    return out;
  }

  private grab(t: Target) {
    const input = this.app.input;
    this.held = t;
    this.grabX = this.lastX = input.x; this.grabY = this.lastY = input.y;
    this.picker.clear();
    sfx.grab();
    this.hud.hideCoach();
    if (t.startsWith('piece')) { const pc = this.pieces[Number(t.slice(5))]; pc.state = 'shaping'; }
  }

  private release(lost: boolean) {
    const t = this.held!;
    this.held = null;
    const input = this.app.input;
    if (t === 'butter') {
      const d = this.doughRect();
      if (!lost && Math.abs(input.x - this.cx) < d.w * 0.3 && Math.abs(input.y - this.cy) < d.h * 0.45) {
        this.butterIn = true;
        sfx.plop();
        this.fx.burst(this.cx, this.cy, { n: 10, shape: 'sparkle', speed: 220, size: 9 });
        this.completeStep('butter');
        this.step = 'fold';
        this.guide.say('Letter fold! Grab the left side of the dough and fold it over the butter, then fold the right side over the top.',
          { title: 'Butter’s in ✓', tone: 'good', mood: 'cheer', ms: 7000 });
      } else {
        sfx.release();
        this.guide.say('Lay the butter right in the middle third of the dough.', { tone: 'tip', mood: 'wow', ms: 3500 });
      }
    } else if (t === 'flapL' || t === 'flapR') {
      const key = t === 'flapL' ? 'flapL' : 'flapR';
      if (this[key] > 0.5 && !lost) this.finishFlap(key); else this[key] = 0;
    } else if (t.startsWith('piece')) {
      const pc = this.pieces[Number(t.slice(5))];
      if (pc.p >= 0.85 && !lost) this.shapeDone(pc); else { pc.state = 'cut'; pc.p = 0; }
    } else sfx.release();
  }

  private finishFlap(key: 'flapL' | 'flapR') {
    this[key] = 1;
    sfx.plop();
    if (key === 'flapL') return;
    // both thirds folded: the dough is now a third as wide and three times as layered
    this.turn++;
    this.layers *= 3;
    this.dw = this.dw / 3;
    this.rollFrom = { w: this.dw, h: this.dh };
    this.rollP = 0;
    this.list.setLabel('fold', `3. Fold ${this.turn}/${TURNS}`);
    this.fx.burst(this.cx, this.cy, { n: 14, shape: 'sparkle', speed: 260, size: 10 });
    const butterLayers = this.butterLayers();
    this.guide.say(this.turn === 1
      ? `That’s ${butterLayers} layers of butter! Now roll it back out into a rectangle.`
      : `${butterLayers} layers of butter! In the oven, the water in each butter layer turns to steam and puffs the layers apart — that’s what makes pastry flaky. Roll it out again!`,
    { title: `Fold ${this.turn} of ${TURNS}`, tone: 'good', mood: 'cheer', ms: 7000 });
  }

  private butterLayers() { return this.layers; }

  private chill() {
    if (this.chilling > 0 || !this.butterIn) return;
    sfx.click();
    this.chilling = 1.6;
    if (this.held) this.release(true);
    this.guide.say('Into the fridge! Cold butter stays in solid sheets instead of melting into the dough.', { title: 'Chilling…', tone: 'tip', mood: 'happy', ms: 3500 });
  }

  // ================================================================= step logic
  private updateRoll(dt: number) {
    const input = this.app.input;
    const dist = Math.hypot(input.x - this.lastX, input.y - this.lastY);
    if (this.overDough(input.x, input.y, 40) && dist > 0.5) {
      this.rollP = Math.min(1, this.rollP + dist / (this.tw * 2.4));
      const k = ease.outCubic(this.rollP);
      this.dw = lerp(this.rollFrom.w, this.tw, k);
      this.dh = lerp(this.rollFrom.h, this.th, k);
      if (Math.random() < 0.25) this.fx.burst(input.x, input.y, { n: 1, shape: 'puff', colors: [palette.white], speed: 40, gravity: -20, size: 9, life: 0.5 });
      if (this.butterIn) this.warmth += dist / (this.tw * 2.4) * WARM_PER_ROLL * 2;
      if (race.racing) race.reportFrac(this.stageFrac());
    }
    void dt;
    if (this.rollP >= 1) {
      this.held = null;
      sfx.correct();
      if (this.step === 'roll') {
        this.completeStep('roll');
        this.step = 'butter';
        this.guide.say('Lovely rectangle! Now lay the cold butter on the middle third of the dough.', { title: 'Rolled out ✓', tone: 'good', mood: 'cheer', ms: 6000 });
      } else if (this.turn >= TURNS) {
        this.completeStep('fold');
        this.startCut();
      } else {
        this.flapL = this.flapR = 0;
        this.guide.say('Fold it into thirds again — left side first, then the right.', { tone: 'tip', mood: 'happy', ms: 4500 });
      }
    }
  }

  private updateFlap(key: 'flapL' | 'flapR') {
    const input = this.app.input;
    const d = this.doughRect();
    const dx = key === 'flapL' ? input.x - this.grabX : this.grabX - input.x;
    this[key] = clamp(dx / (d.w * 0.6));
    if (this[key] >= 1) { this.held = null; this.finishFlap(key); }
  }

  private startCut() {
    this.step = 'cut';
    const d = this.doughRect();
    const L = (ax: number, ay: number, bx: number, by: number): CutLine => ({ a: [ax - this.cx, ay - this.cy], b: [bx - this.cx, by - this.cy], hits: Array(12).fill(false), done: false });
    this.lines = [];
    if (this.kind === 'croissant') {
      // zig-zag of triangles: alternate bottom/top vertices across the strip
      const v = (i: number) => [d.x + (i / 5) * d.w, i % 2 ? d.y : d.y + d.h] as const;
      for (let i = 0; i < 5; i++) { const [ax, ay] = v(i), [bx, by] = v(i + 1); this.lines.push(L(ax, ay, bx, by)); }
    } else if (this.kind === 'painAuChocolat') {
      for (const f of [0.25, 0.5, 0.75]) this.lines.push(L(d.x + d.w * f, d.y, d.x + d.w * f, d.y + d.h));
    } else {
      this.lines.push(L(d.x + d.w / 2, d.y, d.x + d.w / 2, d.y + d.h), L(d.x, d.y + d.h / 2, d.x + d.w, d.y + d.h / 2));
    }
    this.guide.say('Grab the pastry wheel and run it along every dotted line.', { title: `${this.butterLayers()} layers — perfect!`, tone: 'good', mood: 'cheer', ms: 5000 });
  }

  private updateCut() {
    const input = this.app.input;
    this.wheelSpin += Math.hypot(input.x - this.lastX, input.y - this.lastY) * 0.05;
    for (const ln of this.lines) {
      if (ln.done) continue;
      ln.hits.forEach((h, i) => {
        if (h) return;
        const k = (i + 0.5) / ln.hits.length;
        const px = this.cx + lerp(ln.a[0], ln.b[0], k), py = this.cy + lerp(ln.a[1], ln.b[1], k);
        if (Math.hypot(input.x - px, input.y - py) < 38 * this.s) ln.hits[i] = true;
      });
      if (ln.hits.filter(Boolean).length >= ln.hits.length * 0.8) { ln.done = true; sfx.tick(0.7); }
    }
    if (race.racing) race.reportFrac(this.stageFrac());
    if (this.lines.every((l) => l.done)) {
      this.held = null;
      sfx.correct();
      this.completeStep('cut');
      this.makePieces();
      this.step = 'shape';
      this.guide.say(TEXT[this.kind].shape, { title: 'All cut ✓', tone: 'good', mood: 'cheer', ms: 6000 });
    }
  }

  private makePieces() {
    const d = this.doughRect();
    const rel = (x: number, y: number): [number, number] => [x - this.cx, y - this.cy];
    const polys: [number, number][][] = [];
    if (this.kind === 'croissant') {
      const v = (i: number) => rel(d.x + (i / 5) * d.w, i % 2 ? d.y : d.y + d.h);
      for (let i = 0; i < 4; i++) polys.push([v(i), v(i + 1), v(i + 2)]);
    } else if (this.kind === 'painAuChocolat') {
      for (let i = 0; i < 4; i++) {
        const x0 = d.x + (i / 4) * d.w, x1 = d.x + ((i + 1) / 4) * d.w;
        polys.push([rel(x0, d.y), rel(x1, d.y), rel(x1, d.y + d.h), rel(x0, d.y + d.h)]);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const x0 = d.x + (i % 2) * d.w / 2, y0 = d.y + (i < 2 ? 0 : d.h / 2);
        polys.push([rel(x0, y0), rel(x0 + d.w / 2, y0), rel(x0 + d.w / 2, y0 + d.h / 2), rel(x0, y0 + d.h / 2)]);
      }
    }
    this.pieces = polys.map((poly) => ({ poly, state: 'cut', p: 0, x: 0, y: 0, fx: 0, fy: 0, fly: 0, gloss: 0 }));
  }

  private pieceCentre(pc: Piece) {
    const n = pc.poly.length;
    const mx = pc.poly.reduce((a, p) => a + p[0], 0) / n, my = pc.poly.reduce((a, p) => a + p[1], 0) / n;
    return { x: this.cx + mx * (1 + this.spread * 0.12), y: this.cy + my * (1 + this.spread * 0.12) };
  }
  private pieceBounds(pc: Piece) {
    const c = this.pieceCentre(pc);
    const xs = pc.poly.map((p) => p[0]), ys = pc.poly.map((p) => p[1]);
    return { cx: c.x, cy: c.y, hw: (Math.max(...xs) - Math.min(...xs)) / 2 * 0.8, hh: (Math.max(...ys) - Math.min(...ys)) / 2 * 0.8 };
  }

  private updateShape() {
    const input = this.app.input;
    const pc = this.pieces[Number(this.held!.slice(5))];
    const b = this.pieceBounds(pc);
    pc.p = clamp((this.grabY - input.y) / (b.hh * 1.6));
    if (pc.p >= 1) { this.held = null; this.shapeDone(pc); }
  }

  private shapeDone(pc: Piece) {
    pc.p = 1;
    pc.state = 'flying';
    const c = this.pieceCentre(pc);
    pc.fx = c.x; pc.fy = c.y; pc.fly = 0;
    sfx.plop();
    this.fx.burst(c.x, c.y, { n: 8, shape: 'sparkle', speed: 200, size: 8 });
    if (race.racing) race.reportFrac(this.stageFrac());
  }

  private updateWash(dt: number) {
    const input = this.app.input;
    const bowl = this.bowlPos();
    if (Math.hypot(input.x - bowl.x, input.y - bowl.y) < 50 * this.s) {
      if (!this.brushWet) { this.brushWet = true; sfx.tick(0.4); }
    }
    if (!this.brushWet) return;
    this.pieces.forEach((pc, i) => {
      const slot = this.traySlot(i);
      if (pc.gloss < 1 && Math.hypot(input.x - slot.x, input.y - slot.y) < 50 * this.s) {
        pc.gloss = Math.min(1, pc.gloss + dt * 2.2);
        if (Math.random() < 0.15) this.fx.burst(slot.x, slot.y, { n: 1, shape: 'sparkle', colors: [palette.yellow, palette.white], speed: 60, size: 6 });
        if (pc.gloss >= 1) sfx.tick(0.9);
      }
    });
    if (race.racing) race.reportFrac(this.stageFrac());
    if (this.pieces.every((pc) => pc.gloss >= 1)) {
      this.held = null;
      this.completeStep('wash');
      this.complete();
    }
  }

  private stageFrac() {
    const order: Step[] = ['roll', 'butter', 'fold', 'cut', 'shape', 'wash'];
    const i = order.indexOf(this.step);
    const inner = this.step === 'fold' ? (this.turn + (this.flapL + this.flapR) / 3 + this.rollP / 3) / TURNS
      : this.step === 'roll' ? this.rollP
      : this.step === 'cut' ? this.lines.filter((l) => l.done).length / Math.max(1, this.lines.length)
      : this.step === 'shape' ? this.pieces.filter((p) => p.state !== 'cut' && p.state !== 'shaping').length / 4
      : this.step === 'wash' ? this.pieces.reduce((a, p) => a + p.gloss, 0) / 4 : 0;
    return (i + clamp(inner)) / order.length;
  }

  private completeStep(id: Step) {
    this.list.setChecked(id, true);
    this.refresh(id);
  }

  private refresh(justDone?: Step) {
    const order: Step[] = ['roll', 'butter', 'fold', 'cut', 'shape', 'wash'];
    const doneIdx = justDone ? order.indexOf(justDone) : -1;
    const n = Math.max(doneIdx + 1, order.indexOf(this.step));
    this.list.setProgress(n);
    const next = order[Math.min(order.length - 1, Math.max(n, order.indexOf(this.step)))];
    this.list.setActive(this.phase === 'complete' ? null : next);
  }

  private flakiness() {
    return this.melts === 0 ? 'Super flaky' : this.melts === 1 ? 'Nice and flaky' : 'A bit bready';
  }

  private complete() {
    this.phase = 'complete';
    this.list.setActive(null);
    this.hud.hideCoach();
    this.chillBtn.hidden = true;
    const stars = starsFor(this.mistakes);
    game.set({ batter: { air: clamp(1 - this.melts * 0.25), toughness: 0 } });
    game.completeStage('mixing', { timeSec: this.playTime, mistakes: this.mistakes, stars });
    sfx.correct();
    setTimeout(() => { sfx.fanfare(); this.fx.rain(this.W, 160); }, 400);
    this.guide.say('Brushing on egg wash makes pastries bake up shiny and deep golden. Into the oven!', { title: 'Ready to bake ✓', tone: 'good', mood: 'cheer', ms: 0 });
    const m = this.mistakes;
    setTimeout(() => this.hud.showResult({
      ribbon: 'Pastry ready!', stars,
      verdict: m === 0 ? 'Cool hands, perfect layers — a real pâtissier!' : 'Lovely pastry! Keep that butter cold next time.',
      stats: [
        { value: fmtTime(this.playTime), label: 'time' },
        { value: String(this.layers), label: 'butter layers' },
        { value: this.flakiness(), label: 'texture' },
      ],
      items: [
        { img: dessertSprite(this.kind), name: TEXT[this.kind].how, caption: '4 shaped' },
        { img: panSprite(game.state.recipe.pan, false), name: 'On the tray', caption: 'Egg-washed' },
      ],
      next: { label: 'Next: Oven Baking', sub: 'Bake them golden', onClick: () => this.next() },
      onReplay: () => this.replay(), onHome: () => this.goHome(),
    }), 1500);
  }

  // ================================================================= frame
  update(dt: number) {
    this.t += dt;
    const input = this.app.input;
    if (this.fc.resize()) this.layout();
    if (this.phase === 'play') { this.playTime += dt; this.hud.setTimer(this.playTime); }

    // butter temperature
    if (this.butterIn && this.phase === 'play' && this.step !== 'shape' && this.step !== 'wash') {
      if (this.chilling > 0) {
        this.chilling -= dt;
        this.warmth = Math.max(0.05, this.warmth - dt * 0.8);
      } else this.warmth += dt * WARM_RATE;
      if (this.warmth > 0.72 && !this.warned) {
        this.warned = true;
        this.guide.say('The butter is getting warm! Press “Chill in fridge” before it melts into the dough.', { title: 'Too warm!', tone: 'oops', mood: 'wow', ms: 5000 });
      }
      if (this.warmth >= 1) {
        this.warmth = 0.45; this.melts++; this.mistakes++; this.warned = false;
        sfx.wrong();
        this.guide.say('Oh no — the butter melted into the dough, so some layers merged together. Chill it sooner to keep the layers separate!', { title: 'Butter melted', tone: 'oops', mood: 'oops', ms: 6500 });
      }
    }
    this.chillBtn.hidden = !(this.butterIn && this.phase === 'play' && this.step !== 'shape' && this.step !== 'wash');
    this.chillBtn.disabled = this.chilling > 0;

    if (this.phase === 'play') {
      if (!this.held) {
        const tgt = this.picker.update(this.candidates());
        if (tgt) this.grab(tgt);
      } else {
        input.hint = 'grab';
        const h = this.held;
        if (h === 'pin') this.updateRoll(dt);
        else if (h === 'flapL' || h === 'flapR') this.updateFlap(h);
        else if (h === 'wheel') this.updateCut();
        else if (h.startsWith('piece')) this.updateShape();
        else if (h === 'brush') this.updateWash(dt);
        else if (h === 'butter') {
          const d = this.doughRect();
          if (Math.abs(input.x - this.cx) < d.w * 0.3 && Math.abs(input.y - this.cy) < d.h * 0.45) input.hint = 'drop';
        }
        if (this.held && !input.down) this.release(input.lostRelease);
      }
    } else this.picker.clear();
    this.lastX = input.x; this.lastY = input.y;

    // pieces drift apart after cutting, then fly to the tray once shaped
    if (this.step === 'shape' || this.step === 'wash') this.spread = damp(this.spread, 1, 4, dt);
    this.pieces.forEach((pc, i) => {
      if (pc.state !== 'flying') return;
      pc.fly = Math.min(1, pc.fly + dt / 0.5);
      const slot = this.traySlot(i);
      pc.x = lerp(pc.fx, slot.x, ease.inOutSine(pc.fly)); pc.y = lerp(pc.fy, slot.y, ease.inOutSine(pc.fly)) - Math.sin(Math.PI * pc.fly) * 60;
      if (pc.fly >= 1) { pc.state = 'tray'; sfx.plop(); }
    });
    if (this.step === 'shape' && this.pieces.length && this.pieces.every((pc) => pc.state === 'tray')) {
      this.completeStep('shape');
      this.step = 'wash';
      this.guide.say(`${TEXT[this.kind].done} Last step: dip the brush in the egg wash and paint every pastry.`, { title: 'Shaped ✓', tone: 'good', mood: 'cheer', ms: 7500 });
    }
    this.fx.update(dt);
    this.render();
  }

  // ================================================================= render
  private render() {
    const ctx = this.fc.begin();
    const s = this.s, t = this.t;
    drawTopCounter(ctx, this.W, this.H, s, 0);
    // floured board
    ctx.save();
    rr(ctx, this.cx - this.tw * 0.62, this.cy - this.th * 0.72, this.tw * 1.24, this.th * 1.44, 26 * s);
    ctx.fillStyle = '#F3D9B5'; ctx.fill(); inkStroke(ctx, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 60; i++) {
      const x = this.cx + Math.sin(i * 12.9) * this.tw * 0.58, y = this.cy + Math.cos(i * 7.7) * this.th * 0.66;
      ctx.beginPath(); ctx.arc(x, y, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    this.drawTray(ctx);
    // egg wash bowl
    const bw = this.bowlPos();
    ctx.save(); ctx.translate(bw.x, bw.y); ctx.scale(s * 1.1, s * 1.1); drawEggWashBowl(ctx); ctx.restore();

    if (this.step !== 'shape' && this.step !== 'wash') this.drawDough(ctx);
    else this.drawPieces(ctx);

    // resting tools
    const hv = this.picker.hovered;
    const glow = (on: boolean, x: number, y: number, rx: number, ry: number) => {
      if (!on) return;
      ctx.save(); ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 4); ctx.fillStyle = palette.mint;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    };
    const needPin = this.step === 'roll' || (this.step === 'fold' && this.flapL >= 1 && this.flapR >= 1);
    if (this.held !== 'pin') {
      const p = this.home('pin');
      glow(needPin, p.x, p.y, 130 * s, 40 * s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); drawRollingPin(ctx); ctx.restore();
    }
    if (!this.butterIn && this.held !== 'butter') {
      const p = this.home('butter');
      glow(this.step === 'butter', p.x, p.y, 80 * s, 52 * s);
      ctx.save(); ctx.translate(p.x, p.y); drawButterSlab(ctx, this.tw / 3 * 0.75, this.th * 0.55); ctx.restore();
    }
    if (this.held !== 'wheel') {
      const p = this.home('wheel');
      glow(this.step === 'cut', p.x, p.y - 30 * s, 40 * s, 70 * s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); drawPastryWheel(ctx, 0); ctx.restore();
    }
    if (this.held !== 'brush') {
      const p = this.home('brush');
      glow(this.step === 'wash', p.x, p.y - 40 * s, 30 * s, 56 * s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); drawPastryBrush(ctx, false); ctx.restore();
    }

    // hover tag
    if (hv && !this.held && this.phase === 'play') {
      const c = this.candidates().find((x) => x.item === hv);
      const label = hv === 'pin' ? 'Rolling pin · roll' : hv === 'butter' ? 'Cold butter · lay on' : hv === 'flapL' ? 'Fold the left side →' : hv === 'flapR' ? '← Fold the right side'
        : hv === 'wheel' ? 'Pastry wheel · cut' : hv === 'brush' ? 'Brush · egg wash' : `${TEXT[this.kind].how} · drag up`;
      if (c) this.tag(ctx, label, c.box.cx, c.box.cy - c.box.hh - 22 * s);
    }

    // held tools
    const input = this.app.input;
    if (this.held === 'pin') { ctx.save(); ctx.translate(input.x, input.y); ctx.rotate(Math.PI / 2); ctx.scale(s, s); drawRollingPin(ctx); ctx.restore(); }
    if (this.held === 'butter') { ctx.save(); ctx.translate(input.x, input.y); drawButterSlab(ctx, this.tw / 3 * 0.85, this.th * 0.75); ctx.restore(); }
    if (this.held === 'wheel') { ctx.save(); ctx.translate(input.x, input.y); ctx.scale(s, s); drawPastryWheel(ctx, this.wheelSpin); ctx.restore(); }
    if (this.held === 'brush') { ctx.save(); ctx.translate(input.x, input.y); ctx.rotate(-0.4); ctx.scale(s, s); drawPastryBrush(ctx, this.brushWet); ctx.restore(); }

    // butter temperature meter + layers
    if (this.butterIn && this.phase === 'play' && this.step !== 'shape' && this.step !== 'wash') {
      ctx.save(); ctx.translate(this.W - 210 * s, 150 * s); ctx.scale(s, s);
      drawMeter(ctx, 0, 0, 170, this.warmth, this.chilling > 0 ? 'Chilling…' : 'Butter temperature', this.warmth > 0.72 ? palette.coral : palette.mintDeep);
      ctx.restore();
    }
    if (this.layers > 1 && this.step !== 'wash' && this.phase === 'play') this.tag(ctx, `${this.layers} butter layers`, this.cx, this.cy - this.th * 0.72 - 6 * s);
    if (this.chilling > 0) {
      ctx.fillStyle = `rgba(198,240,226,${0.35 * Math.min(1, this.chilling)})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }
    this.fx.draw(ctx);
  }

  private drawDough(ctx: CanvasRenderingContext2D) {
    const s = this.s;
    const d = this.doughRect();
    const third = d.w / 3;
    const doughCol = this.warmth > 0.72 ? '#F8E6B8' : DOUGH;
    // main sheet (middle when folding)
    const body = () => rr(ctx, d.x, d.y, d.w, d.h, Math.min(24 * s, d.h / 3));
    ctx.fillStyle = doughCol; body(); ctx.fill();
    if (this.butterIn) { // butter showing through the dough
      ctx.save(); body(); ctx.clip();
      ctx.fillStyle = 'rgba(255,231,160,0.55)';
      const bw = this.step === 'fold' && this.flapL + this.flapR < 2 && this.turn === 0 ? third * 0.9 : d.w * 0.92;
      ctx.fillRect(this.cx - bw / 2, d.y + d.h * 0.1, bw, d.h * 0.8);
      ctx.restore();
    }
    body(); inkStroke(ctx, 3);
    // layer lines along the edges once laminated
    if (this.layers > 1) {
      ctx.save(); body(); ctx.clip();
      ctx.strokeStyle = 'rgba(232,162,74,0.45)'; ctx.lineWidth = 1.4;
      const n = Math.min(8, Math.log(this.layers) / Math.log(3) * 2 + 1);
      for (let i = 1; i <= n; i++) { const y = d.y + (i / (n + 1)) * d.h; ctx.beginPath(); ctx.moveTo(d.x, y); ctx.lineTo(d.x + 14 * s, y); ctx.moveTo(d.x + d.w - 14 * s, y); ctx.lineTo(d.x + d.w, y); ctx.stroke(); }
      ctx.restore();
    }
    // fold guides & flaps
    if (this.step === 'fold' && (this.flapL < 1 || this.flapR < 1)) {
      ctx.setLineDash([8, 7]); ctx.strokeStyle = 'rgba(90,58,46,0.45)'; ctx.lineWidth = 2;
      for (const x of [d.x + third, d.x + 2 * third]) { ctx.beginPath(); ctx.moveTo(x, d.y + 6); ctx.lineTo(x, d.y + d.h - 6); ctx.stroke(); }
      ctx.setLineDash([]);
      this.drawFlap(ctx, d.x + third, -1, this.flapL, third, d);
      this.drawFlap(ctx, d.x + 2 * third, 1, this.flapR, third, d);
    }
    // rolling target outline
    if (this.held === 'pin' || (this.step === 'roll' && this.rollP < 1) || (this.step === 'fold' && this.flapL >= 1 && this.flapR >= 1)) {
      ctx.setLineDash([10, 8]); ctx.strokeStyle = palette.pinkDeep; ctx.lineWidth = 2.5;
      rr(ctx, this.cx - this.tw / 2, this.cy - this.th / 2, this.tw, this.th, 22 * s); ctx.stroke(); ctx.setLineDash([]);
    }
    // butter drop zone
    if (this.step === 'butter') {
      ctx.setLineDash([8, 6]); ctx.strokeStyle = palette.yellowDeep; ctx.lineWidth = 3;
      rr(ctx, this.cx - third / 2 + 4, d.y + d.h * 0.1, third - 8, d.h * 0.8, 10); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.step === 'cut') {
      for (const ln of this.lines) {
        ctx.save(); ctx.translate(this.cx, this.cy);
        ctx.beginPath(); ctx.moveTo(ln.a[0], ln.a[1]); ctx.lineTo(ln.b[0], ln.b[1]);
        if (ln.done) { ctx.strokeStyle = palette.ink; ctx.lineWidth = 3; ctx.stroke(); }
        else {
          ctx.setLineDash([7, 7]); ctx.strokeStyle = palette.pinkDeep; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
          ln.hits.forEach((h, i) => {
            if (!h) return;
            const k = (i + 0.5) / ln.hits.length;
            ctx.beginPath(); ctx.arc(lerp(ln.a[0], ln.b[0], k), lerp(ln.a[1], ln.b[1], k), 3, 0, Math.PI * 2); ctx.fillStyle = palette.ink; ctx.fill();
          });
        }
        ctx.restore();
      }
    }
  }

  /** A third of the dough flipping over the fold line (dir -1 = left flap, +1 = right). */
  private drawFlap(ctx: CanvasRenderingContext2D, foldX: number, dir: -1 | 1, p: number, third: number, d: { y: number; h: number }) {
    if (p <= 0.001) return;
    const c = Math.cos(p * Math.PI);
    const w = third * Math.abs(c);
    const x = c > 0 ? (dir < 0 ? foldX - w : foldX) : (dir < 0 ? foldX : foldX - w);
    ctx.save();
    rr(ctx, x, d.y - 4 * (1 - Math.abs(c)), w, d.h + 8 * (1 - Math.abs(c)), 14);
    ctx.fillStyle = c > 0 ? DOUGH : '#EFD3A6'; ctx.fill(); inkStroke(ctx, 3);
    ctx.restore();
  }

  private drawPieces(ctx: CanvasRenderingContext2D) {
    const s = this.s;
    this.pieces.forEach((pc) => {
      if (pc.state === 'tray' || pc.state === 'flying') return;
      const c = this.pieceCentre(pc);
      ctx.save(); ctx.translate(c.x, c.y);
      const k = 1 - pc.p * 0.55;
      const n = pc.poly.length;
      const mx = pc.poly.reduce((a, p) => a + p[0], 0) / n, my = pc.poly.reduce((a, p) => a + p[1], 0) / n;
      ctx.beginPath();
      pc.poly.forEach(([x, y], i) => { const px = (x - mx) * k, py = (y - my) * (1 - pc.p * 0.75); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.closePath();
      ctx.fillStyle = DOUGH; ctx.fill(); inkStroke(ctx, 2.8);
      if (pc.p > 0.15) {
        ctx.globalAlpha = pc.p;
        ctx.scale(s * 0.7 * pc.p + 0.01, s * 0.7 * pc.p + 0.01);
        drawPastry(ctx, this.kind, { color: DOUGH, rise: 0.2, face: false });
      }
      ctx.restore();
    });
  }

  private drawTray(ctx: CanvasRenderingContext2D) {
    const r = this.trayRect();
    rr(ctx, r.x - r.w / 2, r.y - r.h / 2, r.w, r.h, 12 * this.s);
    ctx.fillStyle = '#D9DEE6'; ctx.fill(); inkStroke(ctx, 3);
    rr(ctx, r.x - r.w / 2 + 8, r.y - r.h / 2 + 8, r.w - 16, r.h - 16, 8 * this.s);
    ctx.fillStyle = '#FFFDF6'; ctx.fill(); // baking paper
    for (let i = 0; i < 4; i++) {
      const pc = this.pieces[i];
      const slot = this.traySlot(i);
      if (!pc || pc.state !== 'tray') {
        ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(90,58,46,0.3)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(slot.x, slot.y, 40 * this.s, 24 * this.s, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    this.pieces.forEach((pc, i) => {
      if (pc.state !== 'tray' && pc.state !== 'flying') return;
      const pos = pc.state === 'tray' ? this.traySlot(i) : { x: pc.x, y: pc.y };
      ctx.save(); ctx.translate(pos.x, pos.y); ctx.scale(this.s * 0.62, this.s * 0.62);
      drawPastry(ctx, this.kind, { color: pc.gloss > 0 ? pastryColor(0.42) : DOUGH, rise: 0.3, gloss: pc.gloss, face: i === 3, mood: 'happy' });
      ctx.restore();
      if (pc.gloss >= 1) sparkle(ctx, pos.x + 28 * this.s, pos.y - 18 * this.s, 4 + Math.sin(this.t * 5 + i) * 2, palette.white);
    });
  }

  private tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
    ctx.font = '700 15px Fredoka, Nunito, sans-serif';
    const w = ctx.measureText(text).width + 26;
    const cx = clamp(x, w / 2 + 8, this.W - w / 2 - 8);
    ctx.save(); ctx.translate(cx, y);
    rr(ctx, -w / 2, -15, w, 30, 15);
    ctx.fillStyle = palette.white; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.fillStyle = palette.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  // ================================================================= debug (smoke tests)
  debug() {
    const d = this.doughRect();
    return {
      phase: this.phase, step: this.step, turn: this.turn, layers: this.layers, warmth: this.warmth, melts: this.melts,
      flapL: this.flapL, flapR: this.flapR, rollP: this.rollP, butterIn: this.butterIn,
      dough: { x: d.x, y: d.y, w: d.w, h: d.h, cx: this.cx, cy: this.cy },
      pin: this.home('pin'), butter: this.home('butter'), wheel: this.home('wheel'), brush: this.home('brush'), bowl: this.bowlPos(),
      lines: this.lines.map((l) => ({ a: [this.cx + l.a[0], this.cy + l.a[1]], b: [this.cx + l.b[0], this.cy + l.b[1]], done: l.done })),
      pieces: this.pieces.map((p, i) => ({ ...this.pieceBounds(p), state: p.state, gloss: p.gloss, slot: this.traySlot(i) })),
    };
  }
}
