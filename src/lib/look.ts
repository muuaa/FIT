/** Your own look: how light the app is, its colour, what's drawn behind the pages, and how icons are painted. */
import { create } from 'zustand';
import { useProfile } from '@/hooks/useProfile';
import type { Look, LookColor } from '@/types/db';
import { usePartnerStore } from './partner';

/** A look with every choice made. `shade` runs from 0 (almost black) over 50 (balanced) to 100 (lighter). */
export interface FullLook extends Required<Omit<Look, 'shade'>> {
  shade: number;
}

export const DEFAULT_LOOK: FullLook = { shade: 50, color: 'sections', pattern: 'none', icons: 'glossy', sky: 'hour' };

const NAMED = { dark: 0, balanced: 50, light: 100 };

export function fullLook(l: Look = {}): FullLook {
  const shade = typeof l.shade === 'string' ? NAMED[l.shade] : l.shade;
  // A choice this version doesn't know (saved by a newer one) falls back to the usual.
  const color = l.color && (l.color === 'sections' || l.color in LOOK_COLORS) ? l.color : DEFAULT_LOOK.color;
  return { ...DEFAULT_LOOK, ...l, color, shade: Math.min(100, Math.max(0, shade ?? DEFAULT_LOOK.shade)) };
}

export const sameLook = (a: FullLook, b: FullLook) => (Object.keys(DEFAULT_LOOK) as (keyof FullLook)[]).every((k) => a[k] === b[k]);

/** The app's colour for each choice: the + button, Home's tab, links and today's date. */
export const LOOK_COLORS: Record<Exclude<LookColor, 'sections'>, { label: string; accent: string }> = {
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
export const READY_LOOKS: { name: string; look: FullLook }[] = [
  { name: 'Better', look: DEFAULT_LOOK },
  { name: 'Midnight', look: { shade: 12, color: 'blue', pattern: 'stars', icons: 'soft', sky: 'color' } },
  { name: 'Ocean', look: { shade: 55, color: 'sky', pattern: 'waves', icons: 'glossy', sky: 'color' } },
  { name: 'Andalus', look: { shade: 50, color: 'teal', pattern: 'mosaic', icons: 'glossy', sky: 'hour' } },
  { name: 'Garden', look: { shade: 60, color: 'green', pattern: 'none', icons: 'soft', sky: 'hour' } },
  { name: 'Rose', look: { shade: 60, color: 'pink', pattern: 'stars', icons: 'glossy', sky: 'color' } },
  { name: 'Sunset', look: { shade: 55, color: 'orange', pattern: 'waves', icons: 'glossy', sky: 'color' } },
  { name: 'Lavender', look: { shade: 75, color: 'purple', pattern: 'none', icons: 'soft', sky: 'color' } },
];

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
  const [a, b] = look.color === 'sections' ? [from, to] : CARDS[look.color];
  const k = atShade(look.shade, [0.68, 1, 1.2]);
  return `linear-gradient(160deg, ${scale(a, k)} 0%, ${scale(b, k)} 100%)`;
}
const CARDS: Record<Exclude<LookColor, 'sections'>, [string, string]> = {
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
