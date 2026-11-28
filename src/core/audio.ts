/**
 * Tiny synthesized sound kit (WebAudio, no asset files). Every sound is a short
 * soft tone so the game stays cozy rather than arcade-loud.
 */
type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number; slide?: number };

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Must be called from a user gesture at least once (browser autoplay rules). */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.ctx.destination);
      } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean) { this.muted = m; }

  private play(notes: Note[]) {
    if (this.muted || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = n.type ?? 'sine';
      const start = now + n.t;
      osc.frequency.setValueAtTime(n.f, start);
      if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.f * n.slide, start + n.d);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(n.g ?? 0.5, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
      osc.connect(g); g.connect(this.master);
      osc.start(start); osc.stop(start + n.d + 0.05);
    }
  }

  hover() { this.play([{ f: 1320, t: 0, d: 0.05, g: 0.06, type: 'triangle' }]); }
  click() { this.play([{ f: 660, t: 0, d: 0.08, g: 0.25, type: 'triangle', slide: 1.5 }]); }
  grab() { this.play([{ f: 420, t: 0, d: 0.12, g: 0.35, type: 'sine', slide: 2.2 }]); }
  release() { this.play([{ f: 520, t: 0, d: 0.1, g: 0.2, type: 'sine', slide: 0.6 }]); }
  plop() {
    this.play([
      { f: 300, t: 0, d: 0.14, g: 0.45, type: 'sine', slide: 0.5 },
      { f: 900, t: 0.03, d: 0.08, g: 0.12, type: 'triangle' },
    ]);
  }
  correct() {
    this.play([
      { f: 784, t: 0, d: 0.16, g: 0.3, type: 'triangle' },
      { f: 1046, t: 0.09, d: 0.22, g: 0.3, type: 'triangle' },
      { f: 1568, t: 0.18, d: 0.3, g: 0.12, type: 'sine' },
    ]);
  }
  wrong() {
    this.play([
      { f: 330, t: 0, d: 0.16, g: 0.3, type: 'triangle', slide: 0.85 },
      { f: 262, t: 0.13, d: 0.24, g: 0.3, type: 'triangle', slide: 0.85 },
    ]);
  }
  crack() {
    this.play([
      { f: 1900, t: 0, d: 0.03, g: 0.3, type: 'square', slide: 0.4 },
      { f: 1200, t: 0.035, d: 0.04, g: 0.22, type: 'square', slide: 0.4 },
      { f: 220, t: 0.09, d: 0.16, g: 0.35, type: 'sine', slide: 0.6 },
    ]);
  }
  /** Very soft tick while pouring, pitched by how full the measure is. */
  tick(progress: number) { this.play([{ f: 900 + progress * 700, t: 0, d: 0.035, g: 0.05, type: 'triangle' }]); }
  ding() {
    this.play([
      { f: 1568, t: 0, d: 0.9, g: 0.32, type: 'sine' },
      { f: 3136, t: 0, d: 0.5, g: 0.06, type: 'sine' },
    ]);
  }
  alarm() {
    this.play([
      { f: 2093, t: 0, d: 0.12, g: 0.16, type: 'square' },
      { f: 2093, t: 0.2, d: 0.12, g: 0.16, type: 'square' },
    ]);
  }
  click2() { this.play([{ f: 1400, t: 0, d: 0.02, g: 0.12, type: 'square' }]); }
  undo() { this.play([{ f: 880, t: 0, d: 0.16, g: 0.25, type: 'triangle', slide: 0.5 }]); }
  whoosh() { this.play([{ f: 180, t: 0, d: 0.45, g: 0.18, type: 'sawtooth', slide: 4 }]); }
  fanfare() {
    const seq = [523, 659, 784, 1046, 784, 1046, 1318];
    this.play(seq.map((f, i) => ({ f, t: i * 0.1, d: i === seq.length - 1 ? 0.6 : 0.16, g: 0.28, type: 'triangle' as const })));
  }
}

export const sfx = new Sfx();
