import { palette } from '../core/palette';

/** House illustration style: cocoa outlines, soft shading, kawaii faces. */

export type Mood = 'happy' | 'wow' | 'smirk' | 'oops' | 'cheer' | 'sleepy';

export interface ArtOpts {
  /** seconds — drives idle animation (blinking, bobbing) */
  t?: number;
  mood?: Mood;
  /** 0..1 — eyes closing */
  blink?: number;
  /** Draw without serving props (e.g. butter without its plate). */
  bare?: boolean;
}

export const LINE = 3;

export function inkStroke(ctx: CanvasRenderingContext2D, w = LINE, color: string = palette.ink) {
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/**
 * Fills a shape, adds right-side shade and a left highlight inside it, then outlines it.
 * `path` must build a fresh path each call.
 */
export function shape(
  ctx: CanvasRenderingContext2D,
  path: () => void,
  fill: string,
  opts: { shadeX?: number; shade?: string; hi?: [number, number, number, number]; line?: number } = {},
) {
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  if (opts.shadeX !== undefined || opts.hi) {
    ctx.save();
    path();
    ctx.clip();
    if (opts.shadeX !== undefined) {
      ctx.fillStyle = opts.shade ?? 'rgba(90,58,46,0.11)';
      ctx.fillRect(opts.shadeX, -1000, 2000, 2000);
    }
    if (opts.hi) {
      const [x, y, w, h] = opts.hi;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, w / 2);
      ctx.fill();
    }
    ctx.restore();
  }
  path();
  inkStroke(ctx, opts.line ?? LINE);
}

export function blinkAmount(t: number, seed = 0): number {
  // Blink for ~0.14s roughly every 3.4s, desynchronised by seed.
  const p = (t + seed * 1.37) % 3.4;
  return p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : 0;
}

export function face(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, mood: Mood = 'happy', blink = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // blush
  ctx.fillStyle = palette.blush;
  ctx.globalAlpha = 0.75;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * 14, 5, 5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.ink;
  ctx.strokeStyle = palette.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.4;

  // eyes
  if (mood === 'cheer' || mood === 'sleepy') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (mood === 'cheer') ctx.arc(side * 8, 1, 3.4, Math.PI * 1.1, Math.PI * 1.9);
      else ctx.arc(side * 8, -1, 3, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else {
    const open = 1 - blink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (open < 0.25) {
        ctx.moveTo(side * 8 - 3, 0); ctx.lineTo(side * 8 + 3, 0); ctx.stroke();
      } else {
        const r = mood === 'wow' ? 3.4 : 2.9;
        ctx.ellipse(side * 8, 0, r, r * open, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(side * 8 - 1, -1.1, 0.95, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = palette.ink;
      }
    }
  }
  if (mood === 'oops') {
    // worried brows
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 5, -7); ctx.lineTo(side * 11, -9 + 2); ctx.stroke();
    }
  }

  // mouth
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  switch (mood) {
    case 'wow':
      ctx.ellipse(0, 6, 2.6, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'smirk':
      ctx.moveTo(-3.5, 5); ctx.quadraticCurveTo(1, 8.5, 5, 3.5); ctx.stroke();
      break;
    case 'oops':
      ctx.moveTo(-4, 7); ctx.quadraticCurveTo(-2, 4.5, 0, 6.5); ctx.quadraticCurveTo(2, 8.5, 4, 6); ctx.stroke();
      break;
    case 'cheer':
      ctx.moveTo(-4.5, 4); ctx.quadraticCurveTo(0, 11, 4.5, 4); ctx.closePath();
      ctx.fillStyle = palette.coralDeep; ctx.fill(); ctx.stroke();
      break;
    default:
      ctx.arc(0, 3.5, 3.6, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  ctx.restore();
}

export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string = palette.white) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? r : r * 0.3;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string = palette.ink, weight = 700) {
  ctx.font = `${weight} ${size}px Fredoka, Nunito, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
