import { el } from './dom';
import { race } from '../net/RaceSession';
import type { ControlMode } from '../core/GameState';

const ICON_UNDO = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10a6 6 0 010 12h-3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const ICON_HOME = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" stroke-linejoin="round"/></svg>';

export interface StageHudOpts {
  stage: number;
  title: string;
  /** Override the pill badge (default "Stage N"). */
  badge?: string;
  /** Hide the timer pill (creative stages). */
  timer?: boolean;
  undoLabel?: string;
  onHome(): void;
  /** Omit for stages without an undo action. */
  onUndo?(): void;
}

export interface ResultOpts {
  ribbon: string;
  stars: number;
  verdict: string;
  stats: { value: string; label: string }[];
  items: { img: string; name: string; caption: string }[];
  next: { label: string; sub?: string; onClick?: () => void };
  onReplay(): void;
  onHome(): void;
}

/**
 * Chrome shared by every gameplay stage: home button + stage pill, timer,
 * an Undo button, a centre coach hint and the end-of-stage results card.
 */
export class StageHud {
  readonly root: HTMLDivElement;
  private timer: HTMLElement;
  private undo: HTMLButtonElement;
  private coach: HTMLDivElement;

  constructor(parent: HTMLElement, o: StageHudOpts) {
    const home = el('button', { class: 'icon-btn home-btn', type: 'button', 'aria-label': 'Back to menu', html: ICON_HOME });
    home.addEventListener('click', () => (race.racing ? this.confirmLeave(o) : o.onHome()));
    this.timer = el('span', {}, '0:00');
    this.undo = el('button', { class: 'undo-btn', type: 'button', 'aria-label': 'Undo', html: `${ICON_UNDO}<span>${o.undoLabel ?? 'Undo'}</span>` });
    this.undo.disabled = true;
    this.undo.addEventListener('click', () => o.onUndo?.());
    this.undo.hidden = !o.onUndo;
    this.coach = el('div', { class: 'coach', 'aria-live': 'polite' });
    this.root = el('div', { class: 'stage-hud' },
      el('div', { class: 'hud-top-left' }, home,
        el('div', { class: 'stage-pill', 'data-ui': '' }, el('b', {}, o.badge ?? `Stage ${o.stage}`), el('span', {}, o.title))),
      o.timer === false ? null : el('div', { class: 'hud-top-right' },
        el('div', { class: 'timer-pill', 'data-ui': '' }, el('span', { class: 'tp-icon', html: ICON_CLOCK }), this.timer)),
      this.undo,
      this.coach);
    parent.append(this.root);
  }

  /** In a race the clock shows total race time, so everyone compares the same number. */
  setTimer(sec: number) { this.timer.textContent = fmtTime(race.racing ? race.raceTime : sec); }

  private confirmLeave(o: StageHudOpts) {
    if (this.root.querySelector('.leave-pop')) return;
    const stay = el('button', { class: 'btn-soft', type: 'button' }, 'Keep baking');
    const go = el('button', { class: 'btn-soft danger', type: 'button' }, 'Leave race');
    const pop = el('div', { class: 'leave-pop', 'data-ui': '' }, el('b', {}, 'Leave the Bake-Off?'), el('small', {}, 'Your friends will see you left.'), el('div', { class: 'rc-actions' }, stay, go));
    stay.addEventListener('click', () => pop.remove());
    go.addEventListener('click', () => { pop.remove(); race.leave(); o.onHome(); });
    this.root.append(pop);
  }

  setUndo(enabled: boolean, urgent = false) {
    this.undo.disabled = !enabled;
    this.undo.classList.toggle('urgent', urgent && enabled);
  }

  placeUndo(x: number, y: number) {
    this.undo.style.left = `${x}px`;
    this.undo.style.top = `${y}px`;
  }

  /** Shows the animated "how to" pill, tailored to the control mode. */
  showCoach(mode: ControlMode, handHTML: string, mouseHTML: string) {
    this.coach.innerHTML = mode === 'hand'
      ? `<div class="coach-anim hand"><i></i><i></i></div><div>${handHTML}</div>`
      : `<div class="coach-anim mouse"><i></i></div><div>${mouseHTML}</div>`;
    this.coach.classList.add('show');
  }
  hideCoach() { this.coach.classList.remove('show'); }

  showResult(r: ResultOpts) {
    const stars = el('div', { class: 'rc-stars' });
    for (let i = 0; i < 3; i++) {
      const st = el('span', { class: `rc-star ${i < r.stars ? 'on' : ''}`, html: STAR });
      st.style.animationDelay = `${0.35 + i * 0.18}s`;
      stars.append(st);
    }
    const basket = el('ul', { class: 'rc-basket' });
    r.items.forEach((it, i) => {
      const li = el('li', {}, el('img', { src: it.img, alt: '' }), el('b', {}, it.name), el('small', {}, it.caption));
      li.style.animationDelay = `${0.8 + i * 0.1}s`;
      basket.append(li);
    });
    const replay = el('button', { class: 'btn-soft', type: 'button', ...(race.racing ? { hidden: '' } : {}) }, 'Play again');
    replay.addEventListener('click', () => r.onReplay());
    const menu = el('button', { class: 'btn-soft', type: 'button', ...(race.racing ? { hidden: '' } : {}) }, 'Main menu');
    menu.addEventListener('click', () => r.onHome());
    const next = el('button', { class: r.next.onClick ? 'btn-next ready' : 'btn-next', type: 'button' },
      el('span', {}, r.next.label), r.next.sub ? el('small', {}, r.next.sub) : null);
    if (r.next.onClick) next.addEventListener('click', r.next.onClick);
    else next.disabled = true;

    const stats = el('div', { class: 'rc-stats' });
    for (const s of r.stats) stats.append(el('div', {}, el('b', {}, s.value), el('small', {}, s.label)));

    const card = el('div', { class: 'result-card', role: 'dialog', 'aria-label': 'Stage complete' },
      el('div', { class: 'rc-ribbon' }, r.ribbon),
      stars,
      el('p', { class: 'rc-verdict' }, r.verdict),
      stats,
      basket,
      el('div', { class: 'rc-actions' }, menu, replay, next));
    this.root.append(el('div', { class: 'result-wrap', 'data-ui': '' }, card));
  }

  destroy() { this.root.remove(); }
}

export function fmtTime(sec: number) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function starsFor(mistakes: number): 1 | 2 | 3 {
  return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}
