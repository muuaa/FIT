/** Your own look: how light the app is, its colour, what's drawn behind the pages, and how icons are painted. */
import { create } from 'zustand';
import { useProfile } from '@/hooks/useProfile';
import type { Look, LookColor } from '@/types/db';
import { usePartnerStore } from './partner';

/** A look with every choice made. `shade` runs from 0 (almost black) over 50 (balanced) to 100 (lighter). */
export interface FullLook extends Required<Omit<Look, 'shade'>> {
  shade: number;
}

export const DEFAULT_LOOK: FullLook = {
  shade: 50,
  color: 'sections',
  hue: 285,
  pattern: 'none',
  strength: 'faint',
  icons: 'glossy',
  boxes: 'glass',
  font: 'standard',
  sky: 'hour',
};

const NAMED = { dark: 0, balanced: 50, light: 100 };

export function fullLook(l: Look = {}): FullLook {
  const shade = typeof l.shade === 'string' ? NAMED[l.shade] : l.shade;
  // A choice this version doesn't know (saved by a newer one) falls back to the usual.
  const color = l.color && (l.color === 'sections' || l.color === 'own' || l.color in LOOK_COLORS) ? l.color : DEFAULT_LOOK.color;
  // The wheel only counts when it's the one in use, so two looks that show the same are the same.
  const hue = color === 'own' ? (l.hue ?? DEFAULT_LOOK.hue) : DEFAULT_LOOK.hue;
  return { ...DEFAULT_LOOK, ...l, color, hue, shade: Math.min(100, Math.max(0, shade ?? DEFAULT_LOOK.shade)) };
}

export const sameLook = (a: FullLook, b: FullLook) => (Object.keys(DEFAULT_LOOK) as (keyof FullLook)[]).every((k) => a[k] === b[k]);

export type NamedColor = Exclude<LookColor, 'sections' | 'own'>;

/** The app's colour for each choice: the + button, Home's tab, links and today's date. */
export const LOOK_COLORS: Record<NamedColor, { label: string; accent: string }> = {
  purple: { label: 'Purple', accent: '#a89bff' },
  blue: { label: 'Blue', accent: '#84b4ff' },
  sky: { label: 'Sky', accent: '#7fd3f7' },
  teal: { label: 'Teal', accent: '#6fdcc8' },
  green: { label: 'Green', accent: '#8bdc9b' },
  lime: { label: 'Lime', accent: '#c3e67e' },
  gold: { label: 'Gold', accent: '#f6cf76' },
  orange: { label: 'Orange', accent: '#ffb47e' },
  red: { label: 'Red', accent: '#ff9a94' },
  pink: { label: 'Pink', accent: '#ff9eb5' },
  grey: { label: 'Grey', accent: '#c5cbdb' },
};

/** Looks that are ready to wear: every choice made for you. */
export const READY_LOOKS: { name: string; look: FullLook }[] = (
  [
    { name: 'Better', look: {} },
    { name: 'Midnight', look: { shade: 12, color: 'blue', pattern: 'stars', icons: 'soft', sky: 'color' } },
    { name: 'Ocean', look: { shade: 55, color: 'sky', pattern: 'waves', sky: 'color' } },
    { name: 'Andalus', look: { color: 'teal', pattern: 'mosaic' } },
    { name: 'Garden', look: { shade: 60, color: 'green', icons: 'soft' } },
    { name: 'Rose', look: { shade: 60, color: 'pink', pattern: 'stars', sky: 'color' } },
    { name: 'Sunset', look: { shade: 55, color: 'orange', pattern: 'waves', sky: 'color' } },
    { name: 'Lavender', look: { shade: 75, color: 'purple', icons: 'soft', sky: 'color' } },
    { name: 'Tatreez', look: { color: 'red', pattern: 'tatreez', strength: 'clear', boxes: 'solid', sky: 'color' } },
    { name: 'Olive', look: { shade: 55, color: 'lime', pattern: 'leaves', icons: 'soft', font: 'classic', sky: 'color' } },
    { name: 'Moonlight', look: { shade: 35, color: 'grey', pattern: 'moons', icons: 'line', boxes: 'line', sky: 'color' } },
    { name: 'Sweet', look: { shade: 70, color: 'own', hue: 340, pattern: 'hearts', font: 'rounded', sky: 'color' } },
  ] as { name: string; look: Look }[]
).map(({ name, look }) => ({ name, look: fullLook(look) }));

const KEY = 'fit.look';
const read = (): Look => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Look | null) ?? {};
  } catch {
    return {};
  }
};
// Kept on the phone too: the app opens in your colours before your data has loaded, and your look
// stays yours while you view your partner's side (their profile is loaded then).
let own: Look = read();

/** What you're trying right now, until it's saved: a drag of the slider shows at once and saves once. */
export const useTryLook = create<{ trying: FullLook | null }>(() => ({ trying: null }));

export function useLook(): FullLook {
  const { data: profile } = useProfile();
  const viewing = usePartnerStore((s) => s.viewing);
  const trying = useTryLook((s) => s.trying);
  if (profile && !viewing && JSON.stringify(profile.look ?? {}) !== JSON.stringify(own)) {
    own = profile.look ?? {};
    try {
      localStorage.setItem(KEY, JSON.stringify(own));
    } catch {
      /* full or blocked: the profile still has it */
    }
  }
  return trying ?? fullLook(own);
}

const scale = (hex: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;

/** A value between its almost black, balanced and lighter settings. */
export const atShade = (shade: number, [dark, balanced, light]: [number, number, number]) =>
  shade <= 50 ? dark + ((balanced - dark) * shade) / 50 : balanced + ((light - balanced) * (shade - 50)) / 50;

export const shadeTop = (hex: string, shade: number) => scale(hex, atShade(shade, [0.62, 1, 1.2]));
export const shadeGround = (hex: string, shade: number) => scale(hex, atShade(shade, [0.5, 1, 1.36]));

/** The gradient of a page's big card, in your look: `from` and `to` are the section's own colours. */
export function cardLight(from: string, to: string, look: FullLook): string {
  const [a, b] = look.color === 'sections' ? [from, to] : look.color === 'own' ? ownColor(look.hue).card : CARDS[look.color];
  const k = atShade(look.shade, [0.68, 1, 1.2]);
  return `linear-gradient(160deg, ${scale(a, k)} 0%, ${scale(b, k)} 100%)`;
}
const CARDS: Record<NamedColor, [string, string]> = {
  purple: ['#51427a', '#352d5c'],
  blue: ['#27507c', '#213c60'],
  sky: ['#1c5268', '#1b3d54'],
  teal: ['#185a58', '#143f47'],
  green: ['#1d5846', '#173f37'],
  lime: ['#3e5731', '#28413a'],
  gold: ['#684d2c', '#42304a'],
  orange: ['#6e4333', '#472c43'],
  red: ['#6e3840', '#452844'],
  pink: ['#6e3853', '#43294f'],
  grey: ['#444a60', '#2f3447'],
};

/** A colour from the wheel, as #rrggbb: lightness 0 to 1, strength, and hue in degrees (OKLCH, so every hue looks equally bright). */
function wheel(l: number, c: number, hue: number): string {
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  return labHex(l, a, b);
}
function labHex(l: number, a: number, b: number): string {
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z]
    .map((v) => (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * v ** (1 / 2.4) - 0.055))
    .map((v) => Math.min(255, Math.round(v * 255)).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Everything the app needs from one colour of the wheel, as light and as strong as the named ones. */
export function ownColor(hue: number): { accent: string; scene: [string, string]; card: [string, string] } {
  // Warm colours stand on violet, like the app's own warm pages: brown ground looks muddy. Easing in and out of it.
  const away = Math.abs(((hue - 40 + 540) % 360) - 180); // 0 to 180 from orange
  const violet = Math.min(1, Math.max(0, (95 - away) / 45));
  const ground = (l: number, c: number) => {
    const at = (h: number, k: number) => [c * k * Math.cos((h * Math.PI) / 180), c * k * Math.sin((h * Math.PI) / 180)];
    const [a1, b1] = at(hue, 1 - violet);
    const [a2, b2] = at(296, violet);
    return labHex(l, a1 + a2, b1 + b2);
  };
  return { accent: wheel(0.81, 0.11, hue), scene: [wheel(0.375, 0.062, hue), ground(0.265, 0.034)], card: [wheel(0.43, 0.075, hue), ground(0.34, 0.058)] };
}

/** The app's own colour in a look; none when each section keeps its own. */
export const accentOf = (look: FullLook): string | null =>
  look.color === 'sections' ? null : look.color === 'own' ? ownColor(look.hue).accent : LOOK_COLORS[look.color].accent;

export const colorName = (look: FullLook) =>
  look.color === 'sections' ? 'Each section its own' : look.color === 'own' ? 'Your own colour' : LOOK_COLORS[look.color].label;
