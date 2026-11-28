import { el } from './dom';
import { race } from '../net/RaceSession';

export interface ChecklistEntry { id: string; img: string; label: string }

const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * The taped paper note at the top of the screen — shopping list in Stage 1,
 * recipe steps in Stage 2, and so on.
 */
export class Checklist {
  readonly root: HTMLDivElement;
  private rows = new Map<string, HTMLLIElement>();
  private bar: HTMLElement;
  private count: HTMLElement;

  constructor(parent: HTMLElement, kicker: string, title: string, entries: ChecklistEntry[], numbered = false) {
    const list = el('ul', { class: 'sl-items' });
    entries.forEach((e, i) => {
      const li = el('li', { class: 'sl-item', 'data-id': e.id },
        el('span', { class: 'sl-thumb' }, el('img', { src: e.img, alt: '' })),
        el('span', { class: 'sl-name' }, numbered ? `${i + 1}. ${e.label}` : e.label),
        el('span', { class: 'sl-check', html: CHECK }));
      this.rows.set(e.id, li);
      list.append(li);
    });
    this.bar = el('i');
    this.count = el('span', { class: 'sl-count' }, `0/${entries.length}`);
    this.root = el('div', { class: 'shoplist', 'data-ui': '' },
      el('div', { class: 'sl-tape' }),
      el('div', { class: 'sl-head' }, el('span', { class: 'sl-kicker' }, kicker), el('span', { class: 'sl-recipe' }, title)),
      list,
      el('div', { class: 'sl-progress' }, el('div', { class: 'sl-bar' }, this.bar), this.count));
    parent.append(this.root);
  }

  setChecked(id: string, on: boolean) {
    const li = this.rows.get(id);
    if (!li || li.classList.contains('done') === on) return;
    li.classList.toggle('done', on);
    li.classList.remove('pop');
    void li.offsetWidth;
    if (on) li.classList.add('pop');
  }

  /** Highlights the step the player should do next. */
  setActive(id: string | null) {
    for (const [k, li] of this.rows) li.classList.toggle('active', k === id);
    const label = id ? this.rows.get(id)?.querySelector('.sl-name')?.textContent ?? '' : '';
    race.setStatusLabel(label);
  }

  setLabel(id: string, text: string) {
    const name = this.rows.get(id)?.querySelector('.sl-name');
    if (name) name.textContent = text;
  }

  nudge(id: string) {
    const li = this.rows.get(id);
    if (!li) return;
    li.classList.remove('nudge'); void li.offsetWidth; li.classList.add('nudge');
  }

  setProgress(n: number) {
    const total = this.rows.size;
    this.bar.style.width = `${(n / total) * 100}%`;
    this.count.textContent = `${n}/${total}`;
    race.reportFrac(n / total, `${n}/${total} ticked off`);
  }
}
