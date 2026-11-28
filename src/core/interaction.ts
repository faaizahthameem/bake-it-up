import type { InputController } from './input/InputController';
import { sfx } from './audio';
import { clamp, damp } from './math';

/**
 * Shared grab-and-drag behaviour for every stage: forgiving hit-testing with
 * magnetic reach for hands, hover stickiness, and springy cursor following.
 */
export interface Box { cx: number; cy: number; hw: number; hh: number }
export interface Candidate<T> { item: T; box: Box; /** negative = preferred */ bonus?: number }

export class Picker<T> {
  hovered: T | null = null;
  private lastSound: T | null = null;

  constructor(private input: InputController) {}

  /** Best candidate near (px, py), or null. */
  find(px: number, py: number, cands: Candidate<T>[]): T | null {
    // Forgiving targets for every input: an invisible margin around each object,
    // a "reach" within which the nearest object still counts, and a minimum size
    // so small things (knobs, handles, toppings) aren't fiddly.
    const src = this.input.source;
    const pad = src === 'hand' ? 30 : src === 'touch' ? 20 : 12;
    const reach = src === 'hand' ? 84 : src === 'touch' ? 40 : 24;
    const minHalf = src === 'hand' ? 34 : src === 'touch' ? 28 : 20;
    let best: T | null = null;
    let bestScore = Infinity;
    for (const { item, box: raw, bonus = 0 } of cands) {
      const b = { ...raw, hw: Math.max(raw.hw, minHalf), hh: Math.max(raw.hh, minHalf) };
      const dx = Math.abs(px - b.cx), dy = Math.abs(py - b.cy);
      let score: number;
      if (dx < b.hw + pad && dy < b.hh + pad) score = Math.hypot(dx / (b.hw + 1), dy / (b.hh + 1));
      else if (reach && Math.hypot(Math.max(0, dx - b.hw), Math.max(0, dy - b.hh)) < reach) score = 3 + Math.hypot(dx, dy) / 100;
      else continue;
      score += bonus;
      if (item === this.hovered) score -= 0.35; // stickiness: resists flicker between neighbours
      if (score < bestScore) { bestScore = score; best = item; }
    }
    return best;
  }

  /**
   * Per-frame hover pass: updates `hovered`, cursor hint, magnet and hover sound.
   * Returns the item to grab if the player pressed this frame.
   */
  update(cands: Candidate<T>[], enabled = true): T | null {
    const input = this.input;
    const t = enabled && input.visible && !input.overDom ? this.find(input.x, input.y, cands) : null;
    if (t !== this.hovered) {
      this.hovered = t;
      if (t && t !== this.lastSound) { sfx.hover(); this.lastSound = t; }
    }
    if (this.hovered) {
      const c = cands.find((c) => c.item === this.hovered)!;
      input.hint = 'hover';
      input.setMagnet(c.box.cx, c.box.cy, input.usingHand ? 0.42 : 0);
    }
    if (enabled && input.justPressed && !input.consumed) {
      return this.find(input.pressX, input.pressY, cands) ?? this.hovered;
    }
    return null;
  }

  clear() { this.hovered = null; }
}

/** Anything that can be carried by the cursor. Positions are the body's anchor point. */
export interface Carried { x: number; y: number; rot: number; grabDX: number; grabDY: number }

export function beginCarry(body: Carried, input: InputController) {
  body.grabDX = body.x - input.x;
  body.grabDY = body.y - input.y;
  body.rot = 0;
}

/**
 * Smoothly follows the cursor. The initial grab offset eases toward `anchorDY`
 * (e.g. half the height for bottom-anchored art) so items settle under the
 * cursor without jumping. Adds velocity tilt for a tactile feel.
 * Returns horizontal velocity (px/s).
 */
export function followCursor(body: Carried, input: InputController, dt: number, t: number, anchorDY: number, extraRot = 0): number {
  body.grabDX = damp(body.grabDX, 0, 7, dt);
  body.grabDY = damp(body.grabDY, anchorDY, 7, dt);
  const px = body.x;
  body.x = damp(body.x, input.x + body.grabDX, 24, dt);
  body.y = damp(body.y, input.y + body.grabDY, 24, dt);
  const vx = (body.x - px) / Math.max(dt, 1e-3);
  body.rot = damp(body.rot, clamp(vx * 0.0011, -0.5, 0.5) + Math.sin(t * 7) * 0.03 + extraRot, 12, dt);
  return vx;
}
