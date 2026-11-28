/**
 * Tiny synthesized sound kit (WebAudio, no asset files). Every sound is a short
 * soft tone so the game stays cozy rather than arcade-loud.
 */
type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number; slide?: number };

export type TrackId = 'lobby' | 'stage' | 'mixing';

const MUSIC_GAIN = 1;
/** Extra boost applied to every music note (the per-note gains in the songs are tiny). */
const MUSIC_BOOST = 4;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicNext = 0;
  private musicStep = 0;
  private track: TrackId | null = null;
  private swapTimer: number | null = null;
  muted = false;

  /** Must be called from a user gesture at least once (browser autoplay rules). */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.ctx.destination);
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = MUSIC_GAIN;
        this.musicBus.connect(this.master);
      } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.startMusic();
  }

  /** Resume after the tab comes back (some browsers suspend audio while hidden). */
  wake() {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stopMusic(); else this.startMusic();
  }

  /**
   * Pick the looping track (lobby on the landing screen, stage in-game). It keeps
   * looping until another track is chosen; switching crossfades between them.
   */
  music(track: TrackId) {
    if (track === this.track) return;
    const wasPlaying = this.musicTimer !== null;
    this.track = track;
    if (!wasPlaying || !this.ctx || !this.musicBus) {
      this.stopMusic();
      this.startMusic();
      return;
    }
    const bus = this.musicBus.gain;
    const now = this.ctx.currentTime;
    bus.cancelScheduledValues(now);
    bus.setValueAtTime(bus.value, now);
    bus.linearRampToValueAtTime(0.0001, now + 0.6);
    if (this.swapTimer !== null) clearTimeout(this.swapTimer);
    this.swapTimer = window.setTimeout(() => {
      this.swapTimer = null;
      this.stopMusic();
      this.startMusic();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      bus.cancelScheduledValues(t);
      bus.setValueAtTime(0.0001, t);
      bus.linearRampToValueAtTime(MUSIC_GAIN, t + 0.8);
    }, 650);
  }

  /** Looping background tune, scheduled ahead on the audio clock. */
  private startMusic() {
    if (this.muted || !this.ctx || !this.track || this.musicTimer !== null) return;
    this.musicNext = this.ctx.currentTime + 0.1;
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 100);
    this.scheduleMusic();
  }

  private stopMusic() {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic() {
    if (!this.ctx || !this.track) return;
    const { bpm, bars, voice } = TRACKS[this.track];
    const eighth = 60 / bpm / 2;
    const now = this.ctx.currentTime;
    // Background tabs throttle timers to ~1s, so look further ahead there to keep the loop gapless.
    const lookahead = document.hidden ? 2.5 : 0.4;
    // Fell far behind (tab frozen/suspended)? Resync instead of firing a burst of stale notes.
    if (this.musicNext < now - 0.25) this.musicNext = now + 0.05;
    while (this.musicNext < now + lookahead) {
      const step = this.musicStep % (bars.length * 8);
      voice(this, bars[Math.floor(step / 8)], step % 8, this.musicNext, eighth);
      this.musicNext += eighth;
      this.musicStep++;
    }
  }

  /** One music note on the music bus (used by the track voicings below). */
  note(f: number, start: number, d: number, gain: number, type: OscillatorType) {
    if (this.musicBus) this.tone(this.musicBus, f, start, d, gain * MUSIC_BOOST, type);
  }

  private tone(out: GainNode, f: number, start: number, d: number, gain: number, type: OscillatorType) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + d);
    osc.connect(g); g.connect(out);
    osc.start(start); osc.stop(start + d + 0.05);
  }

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

  pop() { this.play([{ f: 880, t: 0, d: 0.09, g: 0.18, type: 'sine', slide: 1.8 }]); }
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

// Note frequencies (Hz) for the music loops.
const N = {
  E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880,
};

/** One bar = chord + 8 eighth-note melody slots (0 = rest). */
type Bar = { chord: number[]; melody: number[] };
type Voice = (s: Sfx, bar: Bar, beat: number, t: number, eighth: number) => void;

/** In-stage tune: bouncy chords, bass and a music-box melody. C – Am – F – G. */
const STAGE: Bar[] = [
  { chord: [N.C4, N.E4, N.G4], melody: [N.E5, 0, N.G5, 0, N.E5, N.D5, N.C5, 0] },
  { chord: [N.A3, N.C4, N.E4], melody: [N.C5, 0, N.E5, 0, N.A4, 0, N.C5, 0] },
  { chord: [N.F4, N.A4, N.C5], melody: [N.A4, 0, N.C5, N.D5, N.C5, 0, N.A4, 0] },
  { chord: [N.G4, N.B4, N.D5], melody: [N.B4, 0, N.D5, 0, N.G4, 0, 0, 0] },
];
const stageVoice: Voice = (s, bar, beat, t, e) => {
  if (beat === 0) {
    for (const f of bar.chord) s.note(f, t, e * 8, 0.07, 'triangle');
    s.note(bar.chord[0] / 2, t, e * 3, 0.16, 'sine');
  }
  if (beat === 4) s.note(bar.chord[0] / 2, t, e * 3, 0.12, 'sine');
  const m = bar.melody[beat];
  if (m) s.note(m, t, e * 1.8, 0.11, 'sine');
};

/**
 * Lobby tune: classic upbeat menu loop — bouncy bass, off-beat chord stabs and a
 * catchy call-and-answer melody. C – G – Am – F, twice.
 */
const LOBBY: Bar[] = [
  { chord: [N.C4, N.E4, N.G4], melody: [N.E5, 0, N.E5, N.G5, 0, N.E5, N.D5, N.C5] },
  { chord: [N.B3, N.D4, N.G4], melody: [N.D5, 0, N.B4, 0, N.G4, 0, 0, 0] },
  { chord: [N.A3, N.C4, N.E4], melody: [N.C5, 0, N.C5, N.E5, 0, N.C5, N.B4, N.A4] },
  { chord: [N.A3, N.C4, N.F4], melody: [N.C5, 0, 0, 0, 0, 0, 0, 0] },
  { chord: [N.C4, N.E4, N.G4], melody: [N.E5, 0, N.E5, N.G5, 0, N.A5, N.G5, N.E5] },
  { chord: [N.B3, N.D4, N.G4], melody: [N.D5, 0, N.D5, N.E5, 0, N.D5, N.B4, N.G4] },
  { chord: [N.A3, N.C4, N.E4], melody: [N.A4, 0, N.C5, 0, N.E5, 0, N.D5, 0] },
  { chord: [N.A3, N.C4, N.F4], melody: [N.C5, 0, 0, 0, 0, 0, 0, 0] },
];
/** Bass root for each bar (C – G – Am – F). */
const LOBBY_BASS = [N.C4 / 2, N.G3 / 2, N.A3 / 2, N.F3 / 2];
const lobbyVoice: Voice = (s, bar, beat, t, e) => {
  const root = LOBBY_BASS[LOBBY.indexOf(bar) % 4];
  // Oom-pah bass: root on the beat, octave up on the "and" of 2 and 4.
  if (beat === 0 || beat === 4) s.note(root, t, e * 1.6, 0.18, 'sine');
  if (beat === 2 || beat === 6) s.note(root * 2, t, e * 1.4, 0.12, 'sine');
  // Short chord stabs on the off-beats.
  if (beat % 2 === 1) for (const f of bar.chord) s.note(f, t, e * 0.8, 0.045, 'triangle');
  const m = bar.melody[beat];
  if (m) s.note(m, t, e * 1.7, 0.12, 'triangle');
};

/**
 * Mixing tune: jaunty, swirly loop in F — the melody keeps circling around like a
 * whisk, over a bass on the beat and chord "chops" on the backbeat. F – Dm – Bb – C.
 */
const MIX: Bar[] = [
  { chord: [N.F4, N.A4, N.C5], melody: [N.C5, N.A4, N.F4, N.A4, N.C5, N.F5, N.C5, N.A4] },
  { chord: [N.D4, N.F4, N.A4], melody: [N.D5, N.A4, N.F4, N.A4, N.D5, N.F5, N.E5, N.D5] },
  { chord: [N.D4, N.F4, N.B4 * 0.9439], melody: [N.D5, 0, N.F5, 0, N.D5, N.C5, N.B4 * 0.9439, N.A4] },
  { chord: [N.E4, N.G4, N.C5], melody: [N.G4, 0, N.C5, 0, N.E5, 0, N.G5, 0] },
];
const MIX_BASS = [N.F3 / 2, N.D4 / 2, (N.B3 * 0.9439) / 2, N.C4 / 2];
const mixVoice: Voice = (s, bar, beat, t, e) => {
  const root = MIX_BASS[MIX.indexOf(bar)];
  if (beat === 0 || beat === 4) s.note(root, t, e * 1.5, 0.18, 'sine');
  if (beat === 3 || beat === 7) s.note(root * 1.5, t, e * 0.9, 0.08, 'sine'); // bass pickup on the fifth
  if (beat === 2 || beat === 6) for (const f of bar.chord) s.note(f, t, e * 0.7, 0.05, 'triangle');
  const m = bar.melody[beat];
  if (m) s.note(m, t, e * 1.1, 0.1, 'triangle');
};

const TRACKS: Record<TrackId, { bpm: number; bars: Bar[]; voice: Voice }> = {
  mixing: { bpm: 126, bars: MIX, voice: mixVoice },
  lobby: { bpm: 112, bars: LOBBY, voice: lobbyVoice },
  stage: { bpm: 92, bars: STAGE, voice: stageVoice },
};

export const sfx = new Sfx();
