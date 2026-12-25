/** Your own look: how dark the app is, and one colour for every section (or each section its own). */
import { useProfile } from '@/hooks/useProfile';
import type { Look, LookColor, LookShade } from '@/types/db';
import { usePartnerStore } from './partner';

export const DEFAULT_LOOK: Required<Look> = { shade: 'balanced', color: 'sections' };

const KEY = 'fit.look';
const read = (): Look => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Look;
  } catch {
    return {};
  }
};
// Kept on the phone too: the app opens in your colours before your data has loaded, and your look
// stays yours while you view your partner's side (their profile is loaded then).
let own: Look = read();

export function useLook(): Required<Look> {
  const { data: profile } = useProfile();
  const viewing = usePartnerStore((s) => s.viewing);
  if (profile && !viewing && JSON.stringify(profile.look ?? {}) !== JSON.stringify(own)) {
    own = profile.look ?? {};
    try {
      localStorage.setItem(KEY, JSON.stringify(own));
    } catch {
      /* full or blocked: the profile still has it */
    }
  }
  return { ...DEFAULT_LOOK, ...own };
}

/** The app's colour for each choice: the + button, Home's tab, links and today's date. */
export const LOOK_COLORS: Record<Exclude<LookColor, 'sections'>, { label: string; accent: string }> = {
  purple: { label: 'Purple', accent: '#a89bff' },
  blue: { label: 'Blue', accent: '#84b4ff' },
  teal: { label: 'Teal', accent: '#6fdcc8' },
  green: { label: 'Green', accent: '#8bdc9b' },
  pink: { label: 'Pink', accent: '#ff9eb5' },
  orange: { label: 'Orange', accent: '#ffb47e' },
};

const scale = (hex: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;

/** How much lighter or darker than balanced: the light at the top, the ground, and the big cards. */
const SHADES: Record<LookShade, [top: number, ground: number, card: number]> = {
  dark: [0.62, 0.5, 0.68],
  balanced: [1, 1, 1],
  light: [1.2, 1.36, 1.2],
};

export const shadeTop = (hex: string, s: LookShade) => scale(hex, SHADES[s][0]);
export const shadeGround = (hex: string, s: LookShade) => scale(hex, SHADES[s][1]);

/** The gradient of a page's big card, in your look: `from` and `to` are the section's own colours. */
export function cardLight(from: string, to: string, look: Required<Look>): string {
  const [a, b] = look.color === 'sections' ? [from, to] : CARDS[look.color];
  const k = SHADES[look.shade][2];
  return `linear-gradient(160deg, ${scale(a, k)} 0%, ${scale(b, k)} 100%)`;
}
const CARDS: Record<Exclude<LookColor, 'sections'>, [string, string]> = {
  purple: ['#51427a', '#352d5c'],
  blue: ['#27507c', '#213c60'],
  teal: ['#185a58', '#143f47'],
  green: ['#1d5846', '#173f37'],
  pink: ['#6e3853', '#43294f'],
  orange: ['#6e4333', '#472c43'],
};
