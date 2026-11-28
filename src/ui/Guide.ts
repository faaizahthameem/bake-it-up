import { mascotSprite } from '../art/sprites';
import type { Mood } from '../art/style';
import { el } from './dom';

export type Tone = 'tip' | 'good' | 'oops';

/**
 * Chef Bun + speech bubble. The single voice for instructions and
 * educational feedback, so we don't need toasts or extra panels.
 */
export class Guide {
  readonly root: HTMLDivElement;
  private img: HTMLImageElement;
  private bubble: HTMLDivElement;
  private title: HTMLDivElement;
  private body: HTMLDivElement;
  private hideTimer = 0;

  constructor(parent: HTMLElement) {
    this.img = el('img', { class: 'guide-chef', alt: 'Chef Bun', src: mascotSprite('happy') });
    this.title = el('div', { class: 'guide-title' });
    this.body = el('div', { class: 'guide-body' });
    this.bubble = el('div', { class: 'guide-bubble' }, this.title, this.body);
    this.root = el('div', { class: 'guide', 'data-ui': '' }, this.img, this.bubble);
    parent.appendChild(this.root);
  }

  say(text: string, o: { title?: string; tone?: Tone; mood?: Mood; ms?: number } = {}) {
    this.title.textContent = o.title ?? '';
    this.title.hidden = !o.title;
    this.body.textContent = text;
    this.bubble.dataset.tone = o.tone ?? 'tip';
    this.img.src = mascotSprite(o.mood ?? 'happy');
    this.bubble.classList.remove('show');
    this.img.classList.remove('hop');
    void this.bubble.offsetWidth; // restart CSS animation
    this.bubble.classList.add('show');
    this.img.classList.add('hop');
    clearTimeout(this.hideTimer);
    if (o.ms !== 0) this.hideTimer = window.setTimeout(() => this.quiet(), o.ms ?? 6500);
  }

  quiet() {
    this.bubble.classList.remove('show');
    this.img.src = mascotSprite('happy');
  }

  destroy() { clearTimeout(this.hideTimer); this.root.remove(); }
}
