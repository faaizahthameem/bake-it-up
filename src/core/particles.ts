import { palette } from './palette';

type Shape = 'confetti' | 'sparkle' | 'dot' | 'heart' | 'puff';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number;
  size: number; rot: number; vr: number;
  color: string; shape: Shape; gravity: number; drag: number;
}

const CONFETTI = [palette.pinkDeep, palette.mintDeep, palette.yellowDeep, palette.purpleDeep, palette.greenDeep, palette.pink];

/** Lightweight canvas particle system for sparkles, confetti and dust puffs. */
export class Particles {
  private list: Particle[] = [];

  get count() { return this.list.length; }

  burst(x: number, y: number, opts: {
    n?: number; shape?: Shape; colors?: readonly string[]; speed?: number; spread?: number;
    angle?: number; gravity?: number; size?: number; life?: number; drag?: number;
  } = {}) {
    const n = opts.n ?? 14;
    const colors = opts.colors ?? CONFETTI;
    const speed = opts.speed ?? 260;
    const spread = opts.spread ?? Math.PI * 2;
    const angle = opts.angle ?? -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const s = speed * (0.45 + Math.random() * 0.75);
      const life = (opts.life ?? 0.9) * (0.7 + Math.random() * 0.6);
      this.list.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life, maxLife: life,
        size: (opts.size ?? 7) * (0.6 + Math.random() * 0.8),
        rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 12,
        color: colors[(Math.random() * colors.length) | 0],
        shape: opts.shape ?? 'confetti',
        gravity: opts.gravity ?? 520,
        drag: opts.drag ?? 1.6,
      });
    }
  }

  /** Big celebratory shower from the top of the screen. */
  rain(w: number, n = 140) {
    for (let i = 0; i < n; i++) {
      const life = 2.6 + Math.random() * 1.6;
      this.list.push({
        x: Math.random() * w, y: -20 - Math.random() * 260,
        vx: (Math.random() - 0.5) * 120, vy: 80 + Math.random() * 160,
        life, maxLife: life, size: 7 + Math.random() * 7,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
        color: CONFETTI[(Math.random() * CONFETTI.length) | 0],
        shape: Math.random() < 0.15 ? 'heart' : 'confetti', gravity: 90, drag: 0.4,
      });
    }
  }

  update(dt: number) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) { l[i] = l[l.length - 1]; l.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.list) {
      const t = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2.2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const s = p.size;
      switch (p.shape) {
        case 'confetti':
          ctx.scale(1, Math.abs(Math.sin(p.rot * 1.7)) * 0.8 + 0.2);
          ctx.fillRect(-s / 2, -s / 3, s, s * 0.66);
          break;
        case 'sparkle': {
          const r = s * (0.5 + t * 0.5);
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rr = i % 2 === 0 ? r : r * 0.32;
            const a = (i / 8) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill();
          break;
        }
        case 'heart':
          ctx.beginPath();
          ctx.moveTo(0, s * 0.35);
          ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.4, -s, 0, -s * 0.4);
          ctx.bezierCurveTo(s * 0.4, -s, s, -s * 0.3, 0, s * 0.35);
          ctx.fill();
          break;
        case 'puff':
          ctx.globalAlpha *= 0.55;
          ctx.beginPath(); ctx.arc(0, 0, s * (1.6 - t * 0.6), 0, Math.PI * 2); ctx.fill();
          break;
        default:
          ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  clear() { this.list.length = 0; }
}
