import { HandTracker } from './HandTracker';
import { OneEuro, clamp, damp, dist } from '../math';
import type { ControlMode } from '../GameState';
import { sfx } from '../audio';

export type InputSource = 'mouse' | 'touch' | 'hand';
export type CursorHint = 'idle' | 'hover' | 'grab' | 'drop';

interface Magnet { x: number; y: number; strength: number }

/** Elements that a pinch can "click". Mouse/touch use native clicks. */
const PINCHABLE = 'button:not(:disabled), [data-pinchable]';
/** Elements that should swallow presses so the game world doesn't also react. */
const UI_BLOCK = 'button, a, input, label, [data-pinchable], [data-ui]';

// Pinch tuning (ratio = thumb–index distance / palm length)
// Loose enough that a casual pinch counts; the gap between ON/OFF stops flicker.
const PINCH_ON = 0.36;
const PINCH_OFF = 0.52;
/** Fingers closer than this (but not yet pinched) put the cursor in slow precision mode. */
const PINCH_SLOW = 0.56;
/** After a hand release, hold the cursor still this long so opening the fingers doesn't drag it. */
const RELEASE_STEADY_MS = 180;
/** Hand cursor snaps to a pinchable button this close (px) even if not exactly over it. */
const DOM_REACH = 38;
/** Dialog-like containers: while over one, only its buttons are candidates. */
const MODAL = '.result-wrap, .rb-overlay, .leave-pop, .countdown, .photo-wrap';
const PINCH_ON_FRAMES = 2;
const PINCH_OFF_FRAMES = 3;
// Dropout tuning (ms)
const COAST_MS = 250;   // invisible grace: nothing changes
const LOST_MS = 1400;   // after this, a held object is let go
// Webcam active region — users needn't reach the frame edges.
const REGION = { x0: 0.12, x1: 0.88, y0: 0.1, y1: 0.75 };

/**
 * One cursor for every control method. Scenes read `x/y`, `down`,
 * `justPressed` / `justReleased` and never care whether a hand, mouse or
 * finger produced them.
 */
export class InputController {
  readonly tracker = new HandTracker();
  mode: ControlMode = 'mouse';

  /** Filtered cursor in CSS px — use for hit-testing. */
  x = innerWidth / 2;
  y = innerHeight / 2;
  /** Displayed cursor (after magnetic snapping). */
  sx = this.x;
  sy = this.y;
  down = false;
  justPressed = false;
  justReleased = false;
  /** Where the press began, compensated for pinch-onset drift. */
  pressX = 0;
  pressY = 0;
  /** True when the current press was claimed by a DOM control. */
  consumed = false;
  source: InputSource = 'mouse';
  visible = false;
  /** Hand is temporarily missing but we're still holding on to state. */
  handLost = false;
  handPresent = false;
  /** The last release happened because tracking dropped out (not intentional). */
  lostRelease = false;
  /** 0 = open hand, 1 = fully pinched (drives cursor squish). */
  pinchAmount = 0;
  /** Set by scenes each frame to style the cursor. */
  hint: CursorHint = 'idle';

  private magnet: Magnet | null = null;
  private fx = new OneEuro(0.75, 0.005);
  private fy = new OneEuro(0.75, 0.005);
  private steadyUntil = 0;
  private lastF: { x: number; y: number } | null = null;
  private domPressAt = { x: 0, y: 0 };
  private history: { t: number; x: number; y: number }[] = [];
  private pointerQueue: ('down' | 'up')[] = [];
  private pointerPos = { x: this.x, y: this.y, t: -1e9, type: 'mouse' as InputSource, inside: true };
  private pointerDownBlocked = false;
  private handDown = false;
  private onFrames = 0;
  private offFrames = 0;
  private lastHandSeen = -1e9;
  private domHover: Element | null = null;
  private domPressed: Element | null = null;
  private now = 0;

  constructor() {
    addEventListener('pointermove', this.onMove, { passive: true });
    addEventListener('pointerdown', this.onDown);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    document.addEventListener('pointerleave', () => { this.pointerPos.inside = false; });
    document.addEventListener('pointerenter', () => { this.pointerPos.inside = true; });
  }

  get usingHand() { return this.source === 'hand'; }

  async setMode(mode: ControlMode): Promise<void> {
    this.mode = mode;
    if (mode === 'hand') {
      await this.tracker.start();
    } else {
      this.tracker.stop();
      if (this.source === 'hand') this.source = 'mouse';
    }
  }

  /** Scenes call this each frame to gently pull the visible cursor toward a target. */
  setMagnet(x: number, y: number, strength = 0.5) {
    if (!this.magnet || strength > this.magnet.strength) this.magnet = { x, y, strength };
  }

  // ---------------------------------------------------------------- pointer
  private onMove = (e: PointerEvent) => {
    this.pointerPos.x = e.clientX;
    this.pointerPos.y = e.clientY;
    this.pointerPos.t = performance.now();
    this.pointerPos.type = e.pointerType === 'touch' ? 'touch' : 'mouse';
    this.pointerPos.inside = true;
  };
  private onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.onMove(e);
    this.pointerDownBlocked = !!(e.target as Element | null)?.closest?.(UI_BLOCK);
    this.pointerQueue.push('down');
  };
  private onUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.pointerQueue.push('up');
  };

  // ---------------------------------------------------------------- frame
  update(dt: number, now: number) {
    this.now = now;
    this.justPressed = false;
    this.justReleased = false;
    this.hint = 'idle';
    this.magnet = null;

    const W = innerWidth, H = innerHeight;
    let handRaw: { x: number; y: number } | null = null;

    // --- Hand tracking ------------------------------------------------------
    if (this.mode === 'hand' && this.tracker.status === 'ready') {
      const fresh = this.tracker.poll(now);
      const f = this.tracker.latest;
      if (fresh && f) {
        this.lastHandSeen = now;
        const lm = f.landmarks;
        const mx = 1 - (lm[4].x + lm[8].x) / 2; // mirror so it feels like a reflection
        const my = (lm[4].y + lm[8].y) / 2;
        handRaw = {
          x: clamp((mx - REGION.x0) / (REGION.x1 - REGION.x0)) * W,
          y: clamp((my - REGION.y0) / (REGION.y1 - REGION.y0)) * H,
        };
        this.updatePinch(f.pinchRatio);
      }
      const gap = now - this.lastHandSeen;
      this.handPresent = gap < LOST_MS;
      this.handLost = gap >= COAST_MS && gap < LOST_MS;
    } else {
      this.handPresent = false;
      this.handLost = false;
    }

    // --- Source arbitration -------------------------------------------------
    const pointerRecent = now - this.pointerPos.t < 900;
    const prevSource = this.source;
    if (this.source === 'hand' && this.handDown) {
      // Never steal an active pinch.
    } else if (this.pointerQueue.length || (this.down && this.source !== 'hand')) {
      this.source = this.pointerPos.type;
    } else if (handRaw && !pointerRecent) {
      this.source = 'hand';
    } else if (pointerRecent) {
      this.source = this.pointerPos.type;
    }
    if (prevSource !== this.source) {
      if (this.down) this.release(false);
      if (this.source === 'hand' && handRaw) { this.fx.reset(handRaw.x); this.fy.reset(handRaw.y); this.lastF = null; }
    }

    // --- Position + buttons -------------------------------------------------
    let wantDown = this.down;
    if (this.source === 'hand') {
      if (handRaw) {
        const fx = this.fx.filter(handRaw.x, dt), fy = this.fy.filter(handRaw.y, dt);
        // Precision assist: as the fingers close for a pinch the cursor slows right down,
        // so the pinch itself doesn't drag it off a small target. Dragging (pinched) and
        // normal pointing move at full speed.
        const ratio = this.tracker.latest?.pinchRatio ?? 1;
        const closing = this.handDown ? 0 : clamp((PINCH_SLOW - ratio) / (PINCH_SLOW - PINCH_ON));
        const steady = now < this.steadyUntil;
        const gain = steady ? 0.1 : 1 - closing * 0.8;
        // Scale the hand's movement (not the distance to it) so slow mode really is slow…
        if (this.lastF) { this.x += (fx - this.lastF.x) * gain; this.y += (fy - this.lastF.y) * gain; }
        else { this.x = fx; this.y = fy; }
        this.lastF = { x: fx, y: fy };
        // …then glide back onto the true hand position once the fingers relax.
        if (closing < 0.05 && !steady) { this.x = damp(this.x, fx, 5, dt); this.y = damp(this.y, fy, 5, dt); }
      }
      this.visible = this.handPresent;
      if (this.handPresent) wantDown = this.handDown;
      else if (this.down) { this.release(true); wantDown = false; }
      this.pinchAmount = damp(this.pinchAmount, this.handDown ? 1 : this.tracker.latest ? clamp((0.62 - this.tracker.latest.pinchRatio) / 0.32) * 0.6 : 0, 22, dt);
    } else {
      this.x = this.pointerPos.x;
      this.y = this.pointerPos.y;
      this.visible = this.source === 'touch' ? this.down || this.pointerQueue.length > 0 : this.pointerPos.inside && this.pointerPos.t > 0;
      const ev = this.pointerQueue.shift();
      if (ev === 'down') wantDown = true;
      else if (ev === 'up') wantDown = false;
      this.pinchAmount = damp(this.pinchAmount, wantDown ? 1 : 0, 25, dt);
    }

    this.history.push({ t: now, x: this.x, y: this.y });
    while (this.history.length > 12) this.history.shift();

    if (wantDown && !this.down) this.press();
    else if (!wantDown && this.down) this.release(false);

    if (this.source === 'hand') this.updateDomHover();
    else this.clearDomHover();
  }

  /** Call after the scene updated: resolves the displayed cursor with magnetism. */
  postUpdate(dt: number) {
    let tx = this.x, ty = this.y;
    if (this.magnet) {
      const s = clamp(this.magnet.strength, 0, 0.9);
      tx = this.x + (this.magnet.x - this.x) * s;
      ty = this.y + (this.magnet.y - this.y) * s;
    }
    const teleport = dist(this.sx, this.sy, tx, ty) > 400 && this.source !== 'hand';
    this.sx = teleport ? tx : damp(this.sx, tx, 28, dt);
    this.sy = teleport ? ty : damp(this.sy, ty, 28, dt);
  }

  private updatePinch(ratio: number) {
    if (!this.handDown) {
      this.onFrames = ratio < PINCH_ON ? this.onFrames + 1 : 0;
      if (this.onFrames >= PINCH_ON_FRAMES) { this.handDown = true; this.offFrames = 0; }
    } else {
      this.offFrames = ratio > PINCH_OFF ? this.offFrames + 1 : 0;
      if (this.offFrames >= PINCH_OFF_FRAMES) { this.handDown = false; this.onFrames = 0; }
    }
  }

  private press() {
    this.down = true;
    this.justPressed = true;
    this.lostRelease = false;
    // Pinching drags the fingertips; use where the cursor was ~90ms ago.
    const target = this.now - (this.source === 'hand' ? 90 : 0);
    let p = this.history[this.history.length - 1] ?? { x: this.x, y: this.y };
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.history[i].t <= target) { p = this.history[i]; break; }
    }
    this.pressX = p.x; this.pressY = p.y;

    if (this.source === 'hand') {
      this.consumed = !!this.domHover;
      if (this.domHover) { this.domPressed = this.domHover; this.domPressed.classList.add('hand-press'); this.domPressAt = { x: this.x, y: this.y }; }
    } else {
      this.consumed = this.pointerDownBlocked;
    }
  }

  private release(lost: boolean) {
    this.down = false;
    this.justReleased = true;
    this.lostRelease = lost;
    this.handDown = false;
    if (this.source === 'hand') this.steadyUntil = this.now + RELEASE_STEADY_MS;
    if (this.domPressed) {
      const el = this.domPressed;
      el.classList.remove('hand-press');
      this.domPressed = null;
      // Opening the fingers wobbles the cursor, so a release still counts as a click
      // unless the hand clearly moved away from the button.
      const stayed = el === this.domHover || dist(this.x, this.y, this.domPressAt.x, this.domPressAt.y) < 90;
      if (!lost && stayed && el.isConnected && !(el as HTMLButtonElement).disabled) (el as HTMLElement).click();
    }
  }

  private updateDomHover() {
    let el: Element | null = null;
    if (this.visible) {
      const hit = document.elementFromPoint(this.x, this.y);
      el = hit?.closest(PINCHABLE) ?? null;
      // Keep hovering the button you're pressing even if the pinch nudged the cursor.
      if (!el && this.domPressed?.isConnected) el = this.domPressed;
      // Inside a dialog only its own buttons count; elsewhere any visible button nearby.
      if (!el) el = this.nearestPinchable(this.x, this.y, hit?.closest(MODAL) ?? undefined);
    }
    if (el !== this.domHover) {
      this.domHover?.classList.remove('hand-hover');
      el?.classList.add('hand-hover');
      if (el) sfx.hover();
      this.domHover = el;
    }
    if (el) {
      const r = el.getBoundingClientRect();
      this.setMagnet(r.left + r.width / 2, r.top + r.height / 2, r.width < 260 ? 0.35 : 0.12);
      this.hint = 'hover';
    }
  }

  /** Closest visible, top-most pinchable control within DOM_REACH px (small buttons are hard to hit by hand). */
  private nearestPinchable(x: number, y: number, within?: Element): Element | null {
    let best: Element | null = null, bd = DOM_REACH;
    const scope = within ?? document;
    for (const el of scope.querySelectorAll(PINCHABLE)) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
      const d = Math.hypot(dx, dy);
      if (d >= bd) continue;
      // must actually be visible (not hidden under a dialog or overlay)
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top?.closest(PINCHABLE) !== el) continue;
      bd = d; best = el;
    }
    return best;
  }

  private clearDomHover() {
    this.domHover?.classList.remove('hand-hover');
    this.domHover = null;
  }

  /** True while a hand cursor hovers a pinchable DOM control. */
  get overDom() { return !!this.domHover; }
}

export const input = new InputController();
