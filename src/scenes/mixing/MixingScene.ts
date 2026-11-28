import type { App } from '../../app';
import type { Scene } from '../../core/SceneManager';
import { game } from '../../core/GameState';
import { sfx } from '../../core/audio';
import { createFitCanvas, rr, type FitCanvas } from '../../core/canvas';
import { bakeFamily } from '../../data/recipes';
import { Particles } from '../../core/particles';
import { palette } from '../../core/palette';
import { clamp, damp, ease, lerp, Spring } from '../../core/math';
import { Picker, beginCarry, followCursor, type Candidate } from '../../core/interaction';
import { drawWhisk } from '../../art/props';
import {
  drawSpatula, drawTopBowlBack, drawTopBowlRim, batterPath, drawRimProgress, drawTempo, drawMeter, drawTopCounter,
  type TopBowl, type TempoZones,
} from '../../art/mixing';
import { decorSprite, panSprite } from '../../art/sprites';
import { blinkAmount, inkStroke, shape, sparkle, type Mood } from '../../art/style';
import { Guide } from '../../ui/Guide';
import { Checklist } from '../../ui/Checklist';
import { StageHud, fmtTime, starsFor } from '../../ui/StageHud';
import { el } from '../../ui/dom';
import { race } from '../../net/RaceSession';
import { INGREDIENTS } from '../../data/ingredients';
import { recipeLook, tinted } from '../../data/recipeLook';

type Phase = 'intro' | 'play' | 'complete';
type ToolId = 'whisk' | 'spatula';
type StepId = 'mix' | 'fold';

/** Minimum movement (in bowl radii) before a new stir direction is sampled — filters hand jitter. */
const STIR_MIN_STEP = 0.035;
/** Direction changes sharper than this (radians) are treated as jabs, not stirring. */
const STIR_MAX_TURN = 2.2;

interface MixStep {
  id: StepId; label: string; tool: ToolId; circles: number; zones: TempoZones;
  /** Progress multiplier when stirring below the green zone. */
  slowFactor: number;
  title: string; done: string;
}

const STEPS: MixStep[] = [
  {
    id: 'mix', label: 'Mix it up', tool: 'whisk', circles: 3, slowFactor: 0.5,
    zones: { lo: 1.2, hi: 6, danger: 8.6, max: 10 },
    title: 'Light and fluffy!',
    done: 'Whisking blends the butter, sugar and eggs and traps tiny air bubbles — see how the batter turned pale? That air is what makes a sponge light.',
  },
  {
    id: 'fold', label: 'Fold gently', tool: 'spatula', circles: 1.5, slowFactor: 0.8,
    zones: { lo: 0.5, hi: 2.8, danger: 4, max: 10 },
    title: 'Perfectly folded',
    done: 'Folding gently keeps the air in, and stopping as soon as the flour disappears keeps the gluten relaxed for a tender crumb.',
  },
];
/** Index of the final (fold) step. */
const FOLD = STEPS.length - 1;

interface Tool {
  id: ToolId;
  hx: number; hy: number; restRot: number;
  state: 'rest' | 'held' | 'returning';
  /** Head position while carried. */
  x: number; y: number; rot: number; grabDX: number; grabDY: number;
  hover: number; squash: Spring; fx: number; fy: number; fr: number; p: number;
}
interface Blob { r: number; th: number; size: number; kind: 'butter' | 'sugar' | 'yolk' | 'flour' | 'extra'; seed: number; color?: string; chunky?: boolean }
interface Splat { x: number; y: number; r: number; rot: number }

const HEAD = { whisk: 78, spatula: 98 };
const HOLD_ROT = -2.5;
const BASE0 = '#EFD9AE', BASE1 = '#F5D27C', BASE2 = '#FCEFD0';

function mixHex(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t)))).join(',')})`;
}

/**
 * Stage 3 — Circular Mixing. Stir in circles; speed matters. Teaches starting
 * slow, beating air in, and folding gently without over-mixing.
 */
export class MixingScene implements Scene {
  private root!: HTMLDivElement;
  private fc!: FitCanvas;
  private hud!: StageHud;
  private list!: Checklist;
  private guide!: Guide;
  private picker!: Picker<Tool>;
  private fx = new Particles();

  private phase: Phase = 'intro';
  private t = 0;
  private playTime = 0;
  private mistakes = 0;

  private tools: Tool[] = [];
  private held: Tool | null = null;
  private blobs: Blob[] = [];
  private splats: Splat[] = [];
  private trail: { u: number; v: number; t: number }[] = [];

  /** Batter colours: raw → combined → pale & fluffy, tinted by the recipe's extras (cocoa → brown). */
  private look = recipeLook(game.state.recipe);
  private base0 = tinted(BASE0, this.look);
  private base1 = tinted(BASE1, this.look);
  private base2 = tinted(BASE2, this.look, 0.9);

  private cur = 0;
  private progress = STEPS.map(() => 0);
  private overmix = 0;
  private overmixWarned = false;
  private foldFullWarned = false;
  private speed = 0;
  /** Heading of the last stir movement (radians) and where it was measured from. */
  private lastAng: number | null = null;
  private lastPt: { u: number; v: number } | null = null;
  private swirl = 0;
  private tickAcc = 0;
  private dangerT = 0;
  private eventCd = 0;
  private warnCd = 0;
  private slowT = 0;
  private outsideT = 0;
  private idleFullT = 0;
  private mood: Mood = 'happy';
  private moodT = 0;
  private bowlSquash = new Spring(0, 0, 300, 12);
  private coachT = 0;
  private grabbedOnce = false;
  private par = 0;

  /** Cookies only: after mixing, scoop balls of dough onto the baking sheet. */
  private cookie = bakeFamily(game.state.recipe) === 'cookie';
  private scooping = false;
  private shift = 0;
  private holdingDough = false;
  private balls: { slot: number; born: number }[] = [];
  private static readonly BALLS = 6;

  // layout
  private W = 0; private H = 0; private s = 1;
  private bowl: TopBowl = { cx: 0, cy: 0, R: 100, k: 0.72 };

  constructor(private app: App) {}

  // ================================================================= lifecycle
  mount(host: HTMLElement) {
    sfx.music('mixing');
    this.root = el('div', { class: 'mixing' });
    this.fc = createFitCanvas('game-canvas');
    this.root.append(this.fc.canvas);
    host.append(this.root);
    this.hud = new StageHud(this.root, { stage: 3, title: 'Circular Mixing', onHome: () => this.goHome() });
    this.list = new Checklist(this.root, 'Mixing steps', game.state.recipe.name,
      [...STEPS.map((st) => ({ id: st.id, img: decorSprite(st.tool), label: st.label })),
        ...(this.cookie ? [{ id: 'scoop', img: panSprite('sheet', false), label: 'Scoop & space' }] : [])], true);
    this.guide = new Guide(this.root);
    this.picker = new Picker<Tool>(this.app.input);
    this.app.cursor.showForPointer = true;
    this.app.cam.setPlacement('bottom-right');

    this.tools = [
      { id: 'whisk', hx: 0.17, hy: 0.63, restRot: -0.45 },
      { id: 'spatula', hx: 0.84, hy: 0.68, restRot: 0.4 },
    ].map((d) => ({ ...d, id: d.id as ToolId, state: 'rest' as const, x: 0, y: 0, rot: 0, grabDX: 0, grabDY: 0, hover: 0, squash: new Spring(0, 0, 380, 12), fx: 0, fy: 0, fr: 0, p: 0 }));
    this.seedBlobs();
    this.layout();
    this.refresh();
  }

  onRevealed() {
    this.phase = 'play';
    this.hud.showCoach(this.app.input.mode,
      '<b>Pinch</b> the whisk · stir in <b>circles</b> inside the bowl',
      '<b>Hold &amp; drag</b> the whisk in <b>circles</b> inside the bowl');
    this.coachT = 7;
    this.guide.say('Time to mix! Grab the whisk and stir in circles — keep the speed dial in the green.',
      { title: 'Let’s make batter', mood: 'cheer', ms: 8000 });
  }

  unmount() {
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
    void this.app.manager.go('oven', {
      kicker: 'Stage 4 of 4', title: 'Oven Baking', subtitle: 'Bake it golden',
      icons: [decorSprite('oven'), panSprite(game.state.recipe.pan, false), panSprite(game.state.recipe.pan, true)],
    });
  }

  private replay() {
    sfx.click();
    void this.app.manager.go('mixing', { kicker: 'Stage 3 of 4', title: 'Circular Mixing', subtitle: 'Round two — silky smooth this time!' });
  }

  private layout() {
    this.fc.resize();
    this.W = this.fc.w; this.H = this.fc.h;
    this.s = clamp(Math.min(this.W / 1440, this.H / 900), 0.55, 1.3);
    const R = Math.min(this.W * 0.25, this.H * 0.36) * 0.9 * (1 - this.shift * 0.18);
    this.bowl = { cx: this.W / 2 - this.shift * this.W * 0.2, cy: this.H * 0.55, R, k: 0.72 };
  }

  /** Lumps from whatever prep put in the bowl. */
  private seedBlobs() {
    const bowl = game.state.bowl.length ? game.state.bowl : [
      { id: 'butter', amount: 175 }, { id: 'sugar', amount: 175 }, { id: 'eggs', amount: 3 }, { id: 'flour', amount: 175 },
    ] as const;
    let seed = 1;
    const add = (kind: Blob['kind'], n: number, size: number, extra: Partial<Blob> = {}) => {
      for (let i = 0; i < n; i++) {
        seed++;
        this.blobs.push({ kind, r: 0.15 + ((seed * 0.618) % 1) * 0.7, th: seed * 2.4, size: size * (0.7 + ((seed * 0.37) % 1) * 0.6), seed, ...extra });
      }
    };
    for (const b of bowl) {
      if (b.id === 'butter') add('butter', 6, 0.13);
      if (b.id === 'sugar') add('sugar', 10, 0.05);
      if (b.id === 'eggs') add('yolk', Math.max(1, b.amount), 0.1);
      if (b.id === 'flour') add('flour', 5, 0.16);
      const c = INGREDIENTS[b.id]?.custom;
      if (c) {
        // Chips/berries stay visible as speckles; powders and liquids swirl in and vanish.
        if (c.kind === 'chunks') add('extra', 14, 0.045, { color: c.color, chunky: true });
        else add('extra', c.kind === 'powder' ? 5 : 3, c.kind === 'powder' ? 0.14 : 0.18, { color: c.color });
      }
    }
  }

  private step() { return STEPS[this.cur]; }

  // ================================================================= tools
  private restHead(t: Tool) {
    const ts = this.s * 1.25;
    const ax = t.hx * this.W, ay = t.hy * this.H;
    const h = HEAD[t.id] * ts;
    return { x: ax + Math.sin(t.restRot) * h, y: ay - Math.cos(t.restRot) * h };
  }

  private toolBox(t: Tool) {
    const ts = this.s * 1.25;
    const ax = t.hx * this.W, ay = t.hy * this.H;
    const m = 62 * ts;
    return { cx: ax + Math.sin(t.restRot) * m, cy: ay - Math.cos(t.restRot) * m, hw: 36 * ts, hh: 70 * ts };
  }

  private candidates(): Candidate<Tool>[] {
    return this.tools.filter((t) => t.state === 'rest').map((t) => ({ item: t, box: this.toolBox(t) }));
  }

  private grab(t: Tool) {
    const h = this.restHead(t);
    t.x = h.x; t.y = h.y;
    beginCarry(t, this.app.input);
    t.state = 'held';
    t.squash.kick(-6);
    this.held = t;
    this.picker.clear();
    this.lastAng = null; this.lastPt = null;
    sfx.grab();
    if (!this.grabbedOnce) { this.grabbedOnce = true; this.hud.hideCoach(); }
    const st = this.step();
    if (this.phase === 'play' && t.id !== st.tool) {
      this.guide.say(t.id === 'spatula'
        ? 'The spatula is for folding at the very end — grab the whisk for this part!'
        : 'The whisk is too rough for folding. Put it down and pick up the spatula.',
      { title: `Use the ${st.tool}`, tone: 'tip', mood: 'wow', ms: 5000 });
    }
  }

  private release(lost: boolean) {
    const t = this.held!;
    this.held = null;
    t.state = 'returning';
    t.fx = t.x; t.fy = t.y; t.fr = HOLD_ROT; t.p = 0;
    this.lastAng = null; this.lastPt = null;
    sfx.release();
    if (lost) this.guide.say('I lost sight of your hand, so I set the tool down.', { tone: 'tip', mood: 'wow', ms: 3500 });
    if (this.phase === 'play' && this.cur === FOLD && this.progress[FOLD] >= 1) this.finishFold();
  }

  // ================================================================= mixing logic
  private stir(dt: number) {
    const t = this.held!;
    const b = this.bowl;
    const u = (t.x - b.cx) / b.R, v = (t.y - b.cy) / (b.R * b.k);
    const r = Math.hypot(u, v);
    let d = 0;
    if (r < 0.95) {
      // Measure how much the direction of movement turns, not the angle around the
      // bowl's centre: one loop is a full 2π turn whatever its size or position, so
      // small circles anywhere in the bowl count as full stirs.
      if (!this.lastPt) this.lastPt = { u, v };
      const du = u - this.lastPt.u, dv = v - this.lastPt.v;
      if (Math.hypot(du, dv) > STIR_MIN_STEP) {
        const ang = Math.atan2(dv, du);
        if (this.lastAng !== null) {
          let dh = ang - this.lastAng;
          if (dh > Math.PI) dh -= Math.PI * 2;
          if (dh < -Math.PI) dh += Math.PI * 2;
          // A near-reversal is a back-and-forth jab, not part of a circle.
          if (Math.abs(dh) < STIR_MAX_TURN) d = dh;
        }
        this.lastAng = ang;
        this.lastPt = { u, v };
      }
      this.outsideT = 0;
      this.trail.push({ u, v, t: this.t });
    } else {
      this.lastAng = null; this.lastPt = null;
      this.outsideT += dt;
      if (this.outsideT > 2.2 && this.warnCd <= 0 && this.phase === 'play') {
        this.warnCd = 8;
        this.guide.say('Bring it into the bowl and stir round and round.', { title: 'Inside the bowl!', tone: 'tip', mood: 'wow', ms: 3500 });
      }
    }
    this.speed = damp(this.speed, Math.abs(d) / Math.max(dt, 1e-3), 6, dt);
    if (!d) return;
    const ad = Math.abs(d);
    this.swirl += d * 0.6;

    // Batter swirls more strongly near the tool.
    for (const bl of this.blobs) {
      const infl = 0.25 + 0.75 * Math.exp(-(((bl.r - r) / 0.3) ** 2));
      bl.th += d * infl;
    }
    this.tickAcc += ad;
    if (this.tickAcc > Math.PI / 2) { this.tickAcc = 0; sfx.tick(this.progress[this.cur]); }
    if (this.phase !== 'play') return;

    const st = this.step();
    const z = st.zones;
    if (t.id !== st.tool) {
      if (st.id === 'fold') {
        this.addOvermix(ad * 0.05);
        if (this.warnCd <= 0) { this.warnCd = 5; this.guide.say('Whisking now beats the air back out and builds gluten. Swap to the spatula!', { title: 'Too rough!', tone: 'oops', mood: 'oops', ms: 5000 }); }
      }
      return;
    }
    const sp = this.speed;
    const zf = sp < z.lo ? st.slowFactor : sp <= z.hi ? 1 : sp <= z.danger ? 0.6 : 0.3;

    // Danger zone events
    if (sp > z.danger) {
      this.dangerT += dt;
      if (this.dangerT > 0.25 && this.eventCd <= 0) this.dangerEvent(st);
    } else this.dangerT = 0;

    // Gentle nudges
    if (st.id === 'mix' && sp < z.lo) {
      this.slowT += dt;
      if (this.slowT > 3 && this.warnCd <= 0) { this.warnCd = 7; this.slowT = 0; this.guide.say('Faster! Brisk circles whip air into the batter — aim for the green.', { title: 'Speed it up', tone: 'tip', mood: 'wow', ms: 4000 }); }
    } else this.slowT = 0;

    if (st.id === 'fold') {
      if (this.progress[FOLD] >= 1) {
        this.addOvermix(ad * 0.045);
        if (!this.foldFullWarned) {
          this.foldFullWarned = true;
          this.guide.say('The flour streaks are gone — stop now and put the spatula down! Extra mixing makes a tough cake.', { title: 'Stop mixing!', tone: 'oops', mood: 'wow', ms: 6000 });
        }
        return;
      }
      if (sp > z.hi) this.addOvermix(ad * 0.03);
    }

    this.progress[this.cur] = Math.min(1, this.progress[this.cur] + (ad * zf) / (Math.PI * 2 * st.circles));
    if (race.racing) race.reportFrac((this.cur + this.progress[this.cur]) / STEPS.length);
    if (this.progress[this.cur] >= 1 && this.cur < FOLD) this.completeStep();
  }

  private dangerEvent(st: MixStep) {
    this.eventCd = 2.5;
    this.dangerT = 0;
    const b = this.bowl;
    this.bowlSquash.kick(8);
    this.mood = 'oops'; this.moodT = 2;
    if (st.id === 'mix') {
      this.mistakes++;
      sfx.wrong();
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = b.R * (1.25 + Math.random() * 0.35);
        this.splats.push({ x: b.cx + Math.cos(a) * dist, y: b.cy + Math.sin(a) * dist * b.k + 20, r: (10 + Math.random() * 12) * this.s, rot: Math.random() * 6 });
      }
      this.fx.burst(b.cx, b.cy, { n: 18, shape: 'dot', colors: [this.base1, this.base2], speed: 520, size: 10, gravity: 700 });
      this.guide.say('Splash! Batter on the counter. Keep it brisk but steady — stay in the green.', { title: 'Too fast!', tone: 'oops', mood: 'oops', ms: 6000 });
    } else {
      this.addOvermix(0.12);
      this.guide.say('Gently! Folding fast knocks the air out and stretches the gluten.', { title: 'Slow down', tone: 'oops', mood: 'oops', ms: 4500 });
    }
  }

  private addOvermix(v: number) {
    this.overmix = Math.min(1, this.overmix + v);
    if (this.overmix >= 1 && !this.overmixWarned) {
      this.overmixWarned = true;
      this.mistakes++;
      sfx.wrong();
      this.guide.say('Over-mixed — the gluten has gone stretchy, so this sponge will be a little chewy. Put the tool down!', { title: 'Too much mixing', tone: 'oops', mood: 'oops', ms: 6000 });
    }
  }

  private completeStep() {
    const st = this.step();
    this.list.setChecked(st.id, true);
    sfx.correct();
    this.mood = 'cheer'; this.moodT = 2;
    this.bowlSquash.kick(10);
    const b = this.bowl;
    this.fx.burst(b.cx, b.cy, { n: 22, shape: 'sparkle', speed: 340, size: 11, gravity: 200 });
    this.fx.burst(b.cx, b.cy, { n: 8, shape: 'heart', colors: [palette.pinkDeep, palette.pink], speed: 220, size: 9, gravity: -60, life: 1.1 });
    this.cur++;
    const next = this.step();
    let extra = '';
    if (next.tool !== st.tool) extra = ` Now put the ${st.tool} down and pick up the ${next.tool} to ${next.label.toLowerCase()}.`;
    else extra = ` Next: ${next.label.toLowerCase()}!`;
    this.guide.say(st.done + extra, { title: `${st.title} ✓`, tone: 'good', mood: 'cheer', ms: 9000 });
    this.refresh();
  }

  private finishFold() {
    if (this.phase !== 'play' || this.scooping) return;
    this.list.setChecked('fold', true);
    if (this.cookie) { this.startScoop(); return; }
    this.complete();
  }

  // ================================================================= cookie scooping
  private startScoop() {
    this.scooping = true;
    if (this.held) this.release(false);
    sfx.correct();
    this.list.setProgress(STEPS.length);
    this.list.setActive('scoop');
    this.guide.say('Cookie dough ready! Pinch the dough in the bowl and drop a ball on each spot of the baking sheet. Leave space between them — cookies spread out as they bake!',
      { title: 'Scoop & space', tone: 'good', mood: 'cheer', ms: 9000 });
  }

  private trayRect() { const s = this.s; return { x: this.W * 0.7, y: this.H * 0.56, w: 380 * s, h: 260 * s }; }
  private slotPos(i: number) {
    const r = this.trayRect();
    return { x: r.x + ((i % 3) - 1) * r.w * 0.31, y: r.y + (Math.floor(i / 3) - 0.5) * r.h * 0.46 };
  }
  private nearSlot(x: number, y: number) {
    let best = -1, bd = 75 * this.s;
    for (let i = 0; i < MixingScene.BALLS; i++) {
      const p = this.slotPos(i), d = Math.hypot(x - p.x, y - p.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  private updateScoop(dt: number) {
    const input = this.app.input;
    this.shift = damp(this.shift, 1, 4, dt);
    this.layout();
    if (this.phase !== 'play') return;
    const b = this.bowl;
    const inBowl = Math.hypot((input.x - b.cx) / b.R, (input.y - b.cy) / (b.R * b.k)) < 0.95;
    if (!this.holdingDough) {
      if (inBowl) input.hint = 'hover';
      if (input.justPressed && !input.consumed && inBowl) { this.holdingDough = true; sfx.grab(); }
      return;
    }
    const slot = this.nearSlot(input.x, input.y);
    const taken = slot >= 0 && this.balls.some((bl) => bl.slot === slot);
    input.hint = slot >= 0 && !taken ? 'drop' : 'grab';
    if (slot >= 0 && !taken) { const sp = this.slotPos(slot); input.setMagnet(sp.x, sp.y, input.usingHand ? 0.3 : 0); }
    if (input.down) return;
    this.holdingDough = false;
    if (slot >= 0 && !taken && !input.lostRelease) {
      this.balls.push({ slot, born: this.t });
      const sp = this.slotPos(slot);
      sfx.plop();
      this.fx.burst(sp.x, sp.y, { n: 6, shape: 'sparkle', speed: 160, size: 7, gravity: 150, life: 0.5 });
      if (race.racing) race.reportFrac((STEPS.length + this.balls.length / MixingScene.BALLS) / (STEPS.length + 1));
      if (this.balls.length >= MixingScene.BALLS) this.finishScoop();
    } else {
      sfx.release();
      if (taken) this.guide.say('That spot already has a cookie — give each one room to spread!', { tone: 'tip', mood: 'wow', ms: 3500 });
    }
  }

  private finishScoop() {
    this.list.setChecked('scoop', true);
    this.guide.say('Evenly spaced and all the same size, so they bake at the same speed. Perfect!', { title: 'Scooped ✓', tone: 'good', mood: 'cheer', ms: 5000 });
    this.complete();
  }

  private drawDoughBall(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
    const r = 30 * this.s * k;
    shape(ctx, () => { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2); }, this.base2, { shadeX: x + r * 0.3, hi: [x - r * 0.55, y - r * 0.6, r * 0.35, r * 0.18], line: 2.6 });
    const sp = this.look.speckles;
    if (sp.length) for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + x * 0.01, d = r * (0.25 + (i % 3) * 0.2);
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r * 0.13, r * 0.1, a, 0, Math.PI * 2);
      ctx.fillStyle = sp[i % sp.length]; ctx.fill();
    }
  }

  private drawScoop(ctx: CanvasRenderingContext2D) {
    const s = this.s, r = this.trayRect();
    ctx.save(); ctx.globalAlpha = clamp(this.shift * 1.4);
    rr(ctx, r.x - r.w / 2, r.y - r.h / 2, r.w, r.h, 14 * s); ctx.fillStyle = '#D9DEE6'; ctx.fill(); inkStroke(ctx, 3);
    rr(ctx, r.x - r.w / 2 + 10, r.y - r.h / 2 + 10, r.w - 20, r.h - 20, 8 * s); ctx.fillStyle = '#FFFDF6'; ctx.fill();
    for (let i = 0; i < MixingScene.BALLS; i++) {
      if (this.balls.some((b) => b.slot === i)) continue;
      const p = this.slotPos(i);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(90,58,46,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 30 * s, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const b of this.balls) {
      const p = this.slotPos(b.slot);
      const age = this.t - b.born;
      this.drawDoughBall(ctx, p.x, p.y, age < 0.3 ? 0.6 + (age / 0.3) * 0.4 : 1);
    }
    ctx.restore();
    if (this.holdingDough) { const input = this.app.input; this.drawDoughBall(ctx, input.x, input.y, 1.1); }
  }

  private refresh() {
    let n = 0;
    STEPS.forEach((_st, i) => { if (i < this.cur || (i === FOLD && this.phase === 'complete')) n++; });
    if (this.cookie && this.phase === 'complete') n = STEPS.length + 1;
    this.list.setProgress(n);
    this.list.setActive(this.phase === 'complete' ? null : this.step().id);
  }

  private texture() {
    return this.overmix < 0.35 ? 'Light & fluffy' : this.overmix < 1 ? 'Soft & tender' : 'A bit chewy';
  }

  private complete() {
    this.phase = 'complete';
    this.refresh();
    this.hud.hideCoach();
    const st = STEPS[FOLD];
    sfx.correct();
    const stars = starsFor(this.mistakes);
    game.set({ batter: { air: clamp(1 - this.overmix * 0.5), toughness: this.overmix } });
    game.completeStage('mixing', { timeSec: this.playTime, mistakes: this.mistakes, stars });
    this.guide.say(st.done, { title: `${st.title} ✓`, tone: 'good', mood: 'cheer', ms: 0 });
    setTimeout(() => { sfx.fanfare(); this.fx.rain(this.W, 160); }, 450);
    const m = this.mistakes;
    const tex = this.texture();
    setTimeout(() => this.hud.showResult({
      ribbon: 'Batter ready!', stars,
      verdict: m === 0 ? 'Silky smooth — a textbook batter!' : m <= 2 ? 'Lovely batter! Mind your speed next time.' : 'It’s batter! Speed control takes practice.',
      stats: [
        { value: fmtTime(this.playTime), label: 'time' },
        { value: tex, label: 'texture' },
        { value: String(m), label: m === 1 ? 'slip-up' : 'slip-ups' },
      ],
      items: [
        { img: decorSprite('whisk'), name: 'Mix', caption: 'Pale & airy' },
        { img: decorSprite('spatula'), name: 'Fold', caption: 'Streak-free' },
        ...(this.cookie ? [{ img: panSprite('sheet', false), name: 'Scoop', caption: `${MixingScene.BALLS} cookies` }] : []),
        { img: decorSprite('batter'), name: 'Batter', caption: tex },
      ],
      next: { label: 'Next: Oven Baking', sub: 'Into the oven!', onClick: () => this.next() },
      onReplay: () => this.replay(), onHome: () => this.goHome(),
    }), 1500);
  }

  // ================================================================= frame
  update(dt: number) {
    this.t += dt;
    const input = this.app.input;
    if (this.fc.resize()) this.layout();
    this.par = damp(this.par, input.visible ? input.x / this.W - 0.5 : 0, 3, dt);
    if (this.eventCd > 0) this.eventCd -= dt;
    if (this.warnCd > 0) this.warnCd -= dt;
    if (this.moodT > 0) this.moodT -= dt;

    if (this.phase === 'play') {
      this.playTime += dt;
      this.hud.setTimer(this.playTime);
      if (this.coachT > 0 && (this.coachT -= dt) <= 0) this.hud.hideCoach();
    }

    if (this.scooping) {
      this.updateScoop(dt);
      this.fx.update(dt);
      this.render(false);
      return;
    }

    let inBowl = false;
    if (this.held) {
      const t = this.held;
      followCursor(t, input, dt, this.t, 0);
      t.rot = 0;
      const b = this.bowl;
      inBowl = Math.hypot((t.x - b.cx) / b.R, (t.y - b.cy) / (b.R * b.k)) < 0.95;
      input.hint = inBowl ? 'drop' : 'grab';
      this.stir(dt);
      // Fold done + resting still for a moment also finishes (friendly for pinching hands).
      if (this.phase === 'play' && this.cur === FOLD && this.progress[FOLD] >= 1) {
        this.idleFullT = this.speed < 0.3 ? this.idleFullT + dt : 0;
        if (this.idleFullT > 1.4) this.finishFold();
      }
      if (!input.down) this.release(input.lostRelease);
    } else {
      this.speed = damp(this.speed, 0, 4, dt);
      if (this.phase === 'play') {
        const t = this.picker.update(this.candidates());
        if (t) this.grab(t);
      } else this.picker.clear();
    }
    if (this.phase === 'complete' && this.held) this.release(false);

    for (const t of this.tools) {
      t.squash.update(dt);
      t.hover = damp(t.hover, t === this.picker.hovered ? 1 : 0, 16, dt);
      if (t.state === 'returning') {
        t.p = Math.min(1, t.p + dt / 0.45);
        if (t.p >= 1) { t.state = 'rest'; t.squash.kick(8); }
      }
    }
    const cutoff = this.t - 0.55;
    while (this.trail.length && this.trail[0].t < cutoff) this.trail.shift();
    this.bowlSquash.update(dt);
    this.fx.update(dt);
    this.render(inBowl);
  }

  // ================================================================= render
  private render(inBowl: boolean) {
    const ctx = this.fc.begin();
    const t = this.t;
    const b = this.bowl;
    drawTopCounter(ctx, this.W, this.H, this.s, this.par);

    for (const sp of this.splats) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.rot);
      // a soft puddle plus a few droplets
      ctx.fillStyle = this.base1;
      ctx.beginPath(); ctx.ellipse(0, 0, sp.r, sp.r * 0.72, 0, 0, Math.PI * 2); ctx.fill(); inkStroke(ctx, 2.2);
      for (const [dx, dy, r] of [[1.5, -0.3, 0.32], [-1.3, 0.5, 0.24], [0.4, 1.2, 0.18]]) {
        ctx.beginPath(); ctx.arc(dx * sp.r, dy * sp.r, r * sp.r, 0, Math.PI * 2); ctx.fill(); inkStroke(ctx, 2);
      }
      ctx.beginPath(); ctx.ellipse(-sp.r * 0.3, -sp.r * 0.25, sp.r * 0.3, sp.r * 0.14, -0.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
      ctx.restore();
    }

    // Tools at rest (and returning)
    if (!this.scooping) for (const tool of this.tools) if (tool.state !== 'held') this.drawRestingTool(ctx, tool);

    // Bowl
    const sq = this.bowlSquash.x * 0.008;
    const mood: Mood = this.phase === 'complete' ? 'cheer' : this.moodT > 0 ? this.mood
      : this.speed > this.step().zones.danger ? 'oops' : inBowl && this.speed > this.step().zones.lo ? 'cheer' : inBowl ? 'wow' : 'happy';
    const sb: TopBowl = { ...b, R: b.R * (1 + sq) };
    drawTopBowlBack(ctx, sb, mood, blinkAmount(t, 2), inBowl ? 0.6 : 0);
    this.drawBatter(ctx, sb);
    drawTopBowlRim(ctx, sb);
    if (this.phase === 'play' && !this.scooping) drawRimProgress(ctx, sb, this.progress[this.cur], this.cur === FOLD ? palette.mintDeep : palette.pinkDeep);
    if (this.scooping) this.drawScoop(ctx);

    // Held tool
    if (this.held) this.drawHeldTool(ctx, this.held, inBowl);

    // Dial + meters
    if (this.phase === 'play' && !this.scooping) {
      const st = this.step();
      const z = st.zones;
      const sp = this.speed;
      const [hint, col] = !this.held ? ['Grab the ' + st.tool, palette.inkSoft]
        : sp < z.lo ? [st.id === 'mix' ? 'Faster!' : 'Keep stirring', palette.inkSoft]
        : sp <= z.hi ? ['Perfect!', palette.greenDeep]
        : sp <= z.danger ? ['Easy…', palette.yellowDeep] : ['Too fast!', palette.coralDeep];
      const gx = Math.min(this.W - 130 * this.s, b.cx + b.R + 200 * this.s), gy = this.H * 0.34;
      ctx.save(); ctx.translate(gx, gy); ctx.scale(this.s, this.s);
      drawTempo(ctx, 0, 0, 74, sp, z, `${st.label.toUpperCase()} · STIR SPEED`, hint, col);
      if (st.id === 'fold' || this.overmix > 0) drawMeter(ctx, -80, 92, 160, this.overmix, 'Toughness (gluten)', this.overmix > 0.6 ? palette.coral : palette.yellowDeep);
      ctx.restore();
    }
    this.fx.draw(ctx);
  }

  private drawBatter(ctx: CanvasRenderingContext2D, b: TopBowl) {
    const pm = this.progress[0];
    const p0 = Math.min(1, pm * 2), p1 = Math.max(0, pm * 2 - 1);
    const p2 = this.cur === FOLD || this.phase === 'complete' ? this.progress[FOLD] : 0;
    const rise = p1 * (1 - this.overmix * 0.4);
    ctx.save();
    batterPath(ctx, b, rise);
    const base = p0 < 1 ? mixHex(this.base0, this.base1, p0) : mixHex(this.base1, this.base2, p1);
    ctx.fillStyle = base; ctx.fill();
    ctx.clip();
    const Rb = b.R * (0.86 + rise * 0.06);
    const cy = b.cy + b.R * b.k * (0.08 - rise * 0.05);
    const P = (r: number, th: number) => ({ x: b.cx + Math.cos(th) * r * Rb, y: cy + Math.sin(th) * r * Rb * b.k });

    // swirl texture
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      for (let j = 0; j <= 40; j++) {
        const r = 0.12 + (j / 40) * 0.8;
        const th = this.swirl + i * (Math.PI / 2) + r * 3.2;
        const p = P(r, th);
        if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(201,139,76,0.16)'; ctx.lineWidth = 7 * this.s; ctx.stroke();
    }

    // lumps
    const chunk = (1 - 0.75 * p0) * (1 - 0.95 * p1);
    for (const bl of this.blobs) {
      const p = P(bl.r, bl.th);
      const sz = bl.size * b.R;
      switch (bl.kind) {
        case 'butter': {
          const s = sz * chunk;
          if (s < 6) break;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(bl.th);
          ctx.beginPath(); ctx.roundRect(-s / 2, -s * 0.4, s, s * 0.8, s * 0.25);
          ctx.fillStyle = palette.yellow; ctx.fill(); inkStroke(ctx, 2);
          ctx.restore();
          break;
        }
        case 'yolk': {
          const s = sz * (1 - p0 * 0.85) * (1 - p1);
          if (s < 5) break;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 1.5, s * 1.1, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
          ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.8, 0, Math.PI * 2); ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2);
          break;
        }
        case 'sugar': {
          const a = 1 - p0;
          if (a < 0.05) break;
          ctx.globalAlpha = a;
          sparkle(ctx, p.x, p.y, sz * 0.9, palette.white);
          ctx.globalAlpha = 1;
          break;
        }
        case 'extra': {
          if (bl.chunky) {
            const s = Math.max(4, sz);
            shape(ctx, () => { ctx.beginPath(); ctx.ellipse(p.x, p.y, s, s * 0.8, bl.th, 0, Math.PI * 2); }, bl.color!, { line: 1.6 });
            break;
          }
          const a = 1 - Math.min(1, p0 * 1.2);
          if (a < 0.04) break;
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, sz * (1 + p0), sz * 0.7 * (1 + p0), bl.th, 0, Math.PI * 2);
          ctx.fillStyle = bl.color!; ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'flour': {
          const a = 1 - p2;
          if (a < 0.03) break;
          const len = 0.2 + (p0 + p1) * 0.6;
          ctx.globalAlpha = a;
          ctx.beginPath();
          for (let j = 0; j <= 12; j++) {
            const q = P(bl.r, bl.th - len * (j / 12));
            if (j === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
          }
          ctx.strokeStyle = '#FFFDF6';
          ctx.lineWidth = sz * (1 - 0.65 * Math.min(1, p0 + p1 * 0.5));
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
      }
    }

    // air bubbles from beating
    const nb = Math.floor(p1 * 34 * (1 - this.overmix * 0.6));
    for (let i = 0; i < nb; i++) {
      const r = 0.1 + ((i * 0.618) % 1) * 0.78;
      const th = i * 2.4 + this.swirl * 0.4;
      const q = P(r, th);
      const pulse = 0.7 + 0.3 * Math.sin(this.t * 3 + i);
      ctx.beginPath(); ctx.arc(q.x, q.y, (2 + (i % 3)) * this.s * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(201,139,76,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // stir trail
    if (this.trail.length > 1) {
      ctx.beginPath();
      this.trail.forEach((pt, i) => {
        const x = b.cx + pt.u * b.R, y = b.cy + pt.v * b.R * b.k;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 20 * this.s; ctx.lineJoin = 'round'; ctx.stroke();
    }
    ctx.restore();
  }

  private drawTool(ctx: CanvasRenderingContext2D, id: ToolId) {
    if (id === 'whisk') drawWhisk(ctx); else drawSpatula(ctx);
  }

  private drawRestingTool(ctx: CanvasRenderingContext2D, tool: Tool) {
    const ts = this.s * 1.25;
    const ax = tool.hx * this.W, ay = tool.hy * this.H;
    const need = this.phase === 'play' && this.step().tool === tool.id && this.held?.id !== tool.id;
    let rot = tool.restRot, x = ax, y = ay;
    if (tool.state === 'returning') {
      const k = ease.outCubic(tool.p);
      const h = HEAD[tool.id] * ts;
      const r = lerp(tool.fr, tool.restRot, k);
      const hx = lerp(tool.fx, this.restHead(tool).x, k), hy = lerp(tool.fy, this.restHead(tool).y, k);
      rot = r; x = hx - Math.sin(r) * h; y = hy + Math.cos(r) * h;
    }
    const box = this.toolBox(tool);
    const glow = Math.max(tool.hover, need && tool.state === 'rest' ? 0.35 + 0.25 * Math.sin(this.t * 4) : 0);
    if (glow > 0.03 && tool.state === 'rest') {
      ctx.save(); ctx.globalAlpha = glow * 0.6; ctx.fillStyle = palette.mint;
      ctx.beginPath(); ctx.ellipse(box.cx, box.cy, box.hw + 26, box.hh + 20, tool.restRot, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // shadow
    ctx.fillStyle = 'rgba(90,58,46,0.12)';
    ctx.beginPath(); ctx.ellipse(box.cx + 10, box.cy + 14, box.hw * 0.7, box.hh * 0.9, rot, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(ts * (1 + tool.squash.x * 0.01), ts * (1 - tool.squash.x * 0.01));
    this.drawTool(ctx, tool.id);
    ctx.restore();
    if (tool === this.picker.hovered && this.phase === 'play') {
      this.tagAt(ctx, tool.id === 'whisk' ? 'Whisk · grab' : 'Spatula · grab', box.cx, box.cy - box.hh - 20);
    }
  }

  private drawHeldTool(ctx: CanvasRenderingContext2D, tool: Tool, inBowl: boolean) {
    const ts = this.s * 1.25;
    const h = HEAD[tool.id] * ts;
    const wob = inBowl ? Math.sin(this.swirl * 2) * 0.12 : 0;
    const r = HOLD_ROT + wob;
    if (inBowl) {
      ctx.beginPath(); ctx.ellipse(tool.x, tool.y + 6, 30 * ts, 16 * ts, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
      ctx.strokeStyle = 'rgba(201,139,76,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    }
    const ax = tool.x - Math.sin(r) * h, ay = tool.y + Math.cos(r) * h;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(r); ctx.scale(ts, ts);
    this.drawTool(ctx, tool.id);
    ctx.restore();
  }

  private tagAt(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
    ctx.font = '700 15px Fredoka, Nunito, sans-serif';
    const w = ctx.measureText(text).width + 26;
    const cx = clamp(x, w / 2 + 8, this.W - w / 2 - 8);
    ctx.save(); ctx.translate(cx, y);
    ctx.beginPath(); ctx.roundRect(-w / 2, -15, w, 30, 15);
    ctx.fillStyle = palette.white; ctx.fill(); inkStroke(ctx, 2.4);
    ctx.fillStyle = palette.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  // ================================================================= debug (smoke tests)
  debug() {
    return {
      phase: this.phase, cur: this.cur, step: this.step().id, progress: [...this.progress], mistakes: this.mistakes,
      overmix: this.overmix, speed: this.speed, held: this.held?.id ?? null,
      scooping: this.scooping, balls: this.balls.length, slots: Array.from({ length: MixingScene.BALLS }, (_, i) => this.slotPos(i)),
      bowl: { ...this.bowl },
      tools: Object.fromEntries(this.tools.map((t) => { const b = this.toolBox(t); return [t.id, { x: b.cx, y: b.cy }]; })),
    };
  }
}
