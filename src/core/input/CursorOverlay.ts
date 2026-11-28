import { createFitCanvas, type FitCanvas } from '../canvas';
import { palette } from '../palette';
import { lerp, damp } from '../math';
import type { InputController } from './InputController';

/**
 * Top-most canvas that draws the shared "pinch claw" cursor. Two little
 * fingers close together as the player pinches, so the gesture is readable
 * at a glance for both hand and mouse play.
 */
export class CursorOverlay {
  private fc: FitCanvas;
  /** Show the custom cursor for mouse/touch too (in-game). Hand always shows. */
  showForPointer = false;
  private trail: { x: number; y: number; a: number }[] = [];
  private hoverAmt = 0;
  private t = 0;

  constructor(private input: InputController, parent: HTMLElement) {
    this.fc = createFitCanvas('cursor-layer');
    parent.appendChild(this.fc.canvas);
    this.fc.resize();
    addEventListener('resize', () => this.fc.resize());
  }

  render(dt: number) {
    const { input } = this;
    this.t += dt;
    const ctx = this.fc.begin();
    const isHand = input.source === 'hand';
    document.body.classList.toggle('hide-native-cursor', this.showForPointer && input.source === 'mouse');
    if (!input.visible || (!isHand && !this.showForPointer)) { this.trail.length = 0; return; }

    const x = input.sx, y = input.sy;
    const hot = input.hint !== 'idle';
    this.hoverAmt = damp(this.hoverAmt, hot ? 1 : 0, 14, dt);

    // Soft trail for hand mode — makes tracking feel fluid.
    if (isHand) {
      this.trail.push({ x, y, a: 1 });
      if (this.trail.length > 10) this.trail.shift();
      for (let i = 0; i < this.trail.length; i++) {
        const p = this.trail[i];
        const k = i / this.trail.length;
        ctx.fillStyle = `rgba(238, 143, 171, ${k * 0.18})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4 + k * 8, 0, Math.PI * 2); ctx.fill();
      }
    }

    const scale = isHand ? 1 : 0.78;
    const pinch = input.pinchAmount;
    const r = lerp(24, 15, pinch) * (1 + this.hoverAmt * 0.18) * scale;

    ctx.save();
    ctx.translate(x, y);

    // Hover / drop glow
    if (this.hoverAmt > 0.02) {
      const glow = input.hint === 'drop' ? palette.greenDeep : palette.mintDeep;
      ctx.globalAlpha = this.hoverAmt * (0.35 + Math.sin(this.t * 7) * 0.1);
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, r + 12 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (input.handLost) {
      // Searching state: dashed spinning ring + label.
      ctx.rotate(this.t * 3);
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.inkSoft;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(-this.t * 3);
      this.label(ctx, 'Looking for your hand…', 44);
      ctx.restore();
      return;
    }

    // Body
    ctx.fillStyle = pinch > 0.7 ? palette.pink : 'rgba(255,255,255,0.55)';
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Two "fingers" that close as you pinch
    const open = (1 - pinch) * 0.9 + 0.15;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4 * scale;
    ctx.strokeStyle = palette.pinkDeep;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      const a0 = -Math.PI / 2 + side * open;
      ctx.arc(0, 0, r * 0.5, a0 - 0.45, a0 + 0.45);
      ctx.stroke();
    }
    ctx.fillStyle = palette.ink;
    ctx.beginPath(); ctx.arc(0, 0, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  private label(ctx: CanvasRenderingContext2D, text: string, dy: number) {
    ctx.font = '700 13px Nunito, sans-serif';
    const w = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(255,248,236,0.95)';
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-w / 2, dy - 13, w, 26, 13);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, dy + 1);
  }
}
