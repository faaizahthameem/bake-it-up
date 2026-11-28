import { el, animate, wait } from '../ui/dom';
import { sfx } from './audio';
import { palette } from './palette';

export interface Scene {
  /** Build DOM / canvas into `host`. */
  mount(host: HTMLElement): void;
  /** Per-frame tick (input has already been updated). */
  update(dt: number, now: number): void;
  /** Called once the transition curtain has fully lifted. */
  onRevealed?(): void;
  unmount(): void;
}

export interface TransitionCard {
  kicker?: string;
  title: string;
  subtitle?: string;
  /** Image URLs shown as a little parade on the card. */
  icons?: string[];
}

export type SceneFactory = () => Scene;

/**
 * Owns the active scene, the main loop hook and the frosting-drip transition
 * between stages. Later stages just register another factory.
 */
export class SceneManager {
  current: Scene | null = null;
  currentKey = '';
  private sceneHost: HTMLDivElement;
  private curtain: HTMLDivElement;
  private busy = false;
  /** Called whenever a new scene is mounted (multiplayer progress uses this). */
  onChange: ((key: string) => void) | null = null;

  constructor(parent: HTMLElement, private factories: Record<string, SceneFactory>) {
    this.sceneHost = el('div', { class: 'scene-host' });
    this.curtain = buildCurtain();
    parent.append(this.sceneHost, this.curtain);
  }

  get transitioning() { return this.busy; }

  async go(key: string, card?: TransitionCard) {
    if (this.busy) return;
    const factory = this.factories[key];
    if (!factory) throw new Error(`Unknown scene: ${key}`);
    this.busy = true;

    if (!this.current || !card) {
      this.swap(key, factory);
      this.busy = false;
      this.current?.onRevealed?.();
      return;
    }

    sfx.whoosh();
    const [back, front] = this.curtain.querySelectorAll<SVGElement>('.drip');
    const cardEl = this.curtain.querySelector('.curtain-card') as HTMLDivElement;
    fillCard(cardEl, card);
    this.curtain.classList.add('active');
    const down: Keyframe[] = [{ transform: 'translateY(-135%)' }, { transform: 'translateY(0%)' }];
    const easing = 'cubic-bezier(.7,0,.25,1)';
    void animate(back, down, { duration: 620, easing });
    await animate(front, down, { duration: 620, easing, delay: 90 });

    this.swap(key, factory);
    cardEl.classList.add('show');
    await wait(1350);
    cardEl.classList.remove('show');
    await wait(180);

    const up: Keyframe[] = [{ transform: 'translateY(0%)' }, { transform: 'translateY(-135%)' }];
    void animate(front, up, { duration: 650, easing });
    await animate(back, up, { duration: 650, easing, delay: 100 });
    this.curtain.classList.remove('active');
    this.busy = false;
    this.current?.onRevealed?.();
  }

  private swap(key: string, factory: SceneFactory) {
    this.current?.unmount();
    this.sceneHost.replaceChildren();
    this.current = factory();
    this.currentKey = key;
    this.current.mount(this.sceneHost);
    this.onChange?.(key);
  }

  update(dt: number, now: number) { this.current?.update(dt, now); }
}

function dripPath(seed: number): string {
  let s = seed;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const base = 800;
  let d = `M0,0 H1000 V${base}`;
  let x = 1000;
  while (x > 0) {
    const gap = 30 + rand() * 70;
    const w = 26 + rand() * 40;
    const len = 50 + rand() * 150;
    x -= gap;
    if (x - w < 0) break;
    d += ` L${x},${base} C${x},${base + len * 0.6} ${x},${base + len} ${x - w / 2},${base + len}`;
    d += ` C${x - w},${base + len} ${x - w},${base + len * 0.6} ${x - w},${base}`;
    x -= w;
  }
  d += ` L0,${base} Z`;
  return d;
}

function buildCurtain(): HTMLDivElement {
  const svg = (cls: string, fill: string, seed: number) =>
    `<svg class="drip ${cls}" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
       <path d="${dripPath(seed)}" fill="${fill}" stroke="${palette.ink}" stroke-width="5" vector-effect="non-scaling-stroke"/>
     </svg>`;
  return el('div', {
    class: 'curtain',
    html: `${svg('drip-back', palette.mint, 7)}${svg('drip-front', palette.pink, 3)}
      <div class="curtain-card"><div class="cc-kicker"></div><h2 class="cc-title"></h2><p class="cc-sub"></p><div class="cc-icons"></div></div>`,
  });
}

function fillCard(card: HTMLElement, c: TransitionCard) {
  (card.querySelector('.cc-kicker') as HTMLElement).textContent = c.kicker ?? '';
  (card.querySelector('.cc-title') as HTMLElement).textContent = c.title;
  (card.querySelector('.cc-sub') as HTMLElement).textContent = c.subtitle ?? '';
  const icons = card.querySelector('.cc-icons') as HTMLElement;
  icons.replaceChildren(...(c.icons ?? []).map((src, i) => {
    const img = el('img', { src, alt: '' });
    img.style.animationDelay = `${0.15 + i * 0.08}s`;
    return img;
  }));
}
