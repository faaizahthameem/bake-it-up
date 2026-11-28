/**
 * BakeItUp design tokens — the single source of truth for colour.
 *
 * Canvas art reads these directly, and `applyPaletteToCSS()` mirrors them onto
 * :root as CSS custom properties (e.g. `--pink`, `--mint-deep`) so DOM UI and
 * canvas illustrations always match. Swap values here to re-theme everything.
 */
export const palette = {
  // Core pastel family
  pink: '#F9C6D3',
  pinkDeep: '#EE8FAB',
  pinkLight: '#FDE4EA',
  green: '#BFE3A9',
  greenDeep: '#7DBE6A',
  mint: '#C6F0E2',
  mintDeep: '#7ACDB3',
  yellow: '#FFE7A0',
  yellowDeep: '#F6C552',
  purple: '#DCCBF6',
  purpleDeep: '#A88BDD',

  // Neutrals (warm, bakery-cream)
  cream: '#FFF8EC',
  creamDeep: '#FBEBD3',
  crust: '#E9B97A',
  crustDeep: '#C98B4C',

  // Ink — the cocoa outline used on every illustration
  ink: '#5A3A2E',
  inkSoft: '#8C6A5B',
  inkFaint: 'rgba(90, 58, 46, 0.14)',

  // Feedback accents
  coral: '#F28B7D',
  coralDeep: '#DF6656',
  blush: '#F7A3B5',
  white: '#FFFFFF',
} as const;

export type PaletteKey = keyof typeof palette;

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

export function applyPaletteToCSS(root: HTMLElement = document.documentElement): void {
  for (const [key, value] of Object.entries(palette)) {
    root.style.setProperty(`--${kebab(key)}`, value);
  }
}
