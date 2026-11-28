import { palette } from '../palette';
import type { InputController } from './InputController';

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

/**
 * Mirrored webcam bubble with live hand-landmark skeleton and a status pill.
 * Lives above all scenes; hidden automatically when not in hand mode.
 */
export class WebcamPreview {
  readonly el: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private status: HTMLDivElement;
  private lastStatus = '';

  constructor(private input: InputController, parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'cam';
    this.el.dataset.ui = '';
    this.el.innerHTML = `<div class="cam-frame"></div><div class="cam-status"></div>`;
    const frame = this.el.querySelector('.cam-frame') as HTMLDivElement;
    const video = input.tracker.video;
    video.className = 'cam-video';
    frame.appendChild(video);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cam-overlay';
    this.canvas.width = 320; this.canvas.height = 240;
    frame.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.status = this.el.querySelector('.cam-status') as HTMLDivElement;
    parent.appendChild(this.el);
  }

  /** Lets a scene dock the preview in a different corner. */
  setPlacement(p: 'top-right' | 'bottom-right' | 'hidden') { this.el.dataset.place = p; }

  render() {
    const { input } = this;
    const t = input.tracker;
    const active = input.mode === 'hand' && t.status !== 'idle';
    this.el.classList.toggle('on', active);
    if (!active) return;

    let s: string, tone: string;
    if (t.status === 'loading') { s = 'Waking up the camera…'; tone = 'wait'; }
    else if (t.status === 'error') { s = 'Camera unavailable'; tone = 'bad'; }
    else if (!input.handPresent) { s = 'Show me your hand ✋'; tone = 'wait'; }
    else if (input.handLost) { s = 'Hold still — finding you'; tone = 'wait'; }
    else if (input.down) { s = 'Pinched! Holding'; tone = 'pinch'; }
    else { s = 'Tracking · pinch to grab'; tone = 'good'; }
    const key = s + tone;
    if (key !== this.lastStatus) {
      this.status.textContent = s;
      this.status.dataset.tone = tone;
      this.lastStatus = key;
    }

    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    const f = t.latest;
    if (!f) return;
    const pts = f.landmarks.map((p) => ({ x: (1 - p.x) * W, y: p.y * H }));
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    for (const [a, b] of CONNECTIONS) {
      ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke();
    }
    for (let i = 0; i < pts.length; i++) {
      const tip = i === 4 || i === 8;
      ctx.fillStyle = tip ? palette.pinkDeep : palette.mintDeep;
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, tip ? 6 : 3.5, 0, Math.PI * 2); ctx.fill();
    }
    // Pinch bridge
    ctx.strokeStyle = input.down ? palette.pinkDeep : 'rgba(255,255,255,0.6)';
    ctx.lineWidth = input.down ? 5 : 2;
    ctx.setLineDash(input.down ? [] : [4, 5]);
    ctx.beginPath(); ctx.moveTo(pts[4].x, pts[4].y); ctx.lineTo(pts[8].x, pts[8].y); ctx.stroke();
    ctx.setLineDash([]);
  }
}
