export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** Frame-rate independent exponential smoothing. `rate` ≈ 1/seconds-to-settle. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

export const ease = {
  linear: (t: number) => t,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inCubic: (t: number) => t * t * t,
  outQuint: (t: number) => 1 - Math.pow(1 - t, 5),
  outBack: (t: number) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t: number) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
};

/** Damped spring for tactile, bouncy motion. */
export class Spring {
  v = 0;
  constructor(public x = 0, public target = 0, public stiffness = 260, public damping = 18) {}
  update(dt: number) {
    const f = (this.target - this.x) * this.stiffness - this.v * this.damping;
    this.v += f * dt;
    this.x += this.v * dt;
    return this.x;
  }
  kick(v: number) { this.v += v; }
  snap(x: number) { this.x = this.target = x; this.v = 0; }
}

/**
 * One Euro filter (Casiez et al.) — removes hand-tracking jitter when the hand
 * is still while staying responsive during fast motion.
 */
export class OneEuro {
  private xPrev: number | null = null;
  private dxPrev = 0;
  constructor(public minCutoff = 1.2, public beta = 0.012, public dCutoff = 1.0) {}
  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  reset(x?: number) { this.xPrev = x ?? null; this.dxPrev = 0; }
  filter(x: number, dt: number) {
    if (this.xPrev === null || dt <= 0) { this.xPrev = x; return x; }
    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = lerp(this.dxPrev, dx, aD);
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = lerp(this.xPrev, x, a);
    this.xPrev = xHat; this.dxPrev = dxHat;
    return xHat;
  }
}

/** Deterministic PRNG so shelf layouts are stable per seed. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
