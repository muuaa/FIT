import type { Look, LookPattern } from '@/types/db';

const art = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="1.1">${body}</svg>`)}")`;

const spark = (x: number, y: number, r: number) =>
  `<path fill="#fff" stroke="none" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
const dot = (x: number, y: number, r: number) => `<circle fill="#fff" stroke="none" cx="${x}" cy="${y}" r="${r}"/>`;

const moon = (x: number, y: number, r: number) =>
  `<path fill="#fff" stroke="none" d="M${x + r * 0.35} ${y - r}A${r} ${r} 0 1 0 ${x + r} ${y + r * 0.45}A${r * 0.8} ${r * 0.8} 0 1 1 ${x + r * 0.35} ${y - r}Z"/>`;
const heart = (x: number, y: number, k: number, turn: number) =>
  `<path stroke-width="1.5" transform="translate(${x} ${y}) rotate(${turn}) scale(${k})" d="M0 11C-14 1-12-10-5-10-2-10 0-7 0-5 0-7 2-10 5-10 12-10 14 1 0 11Z"/>`;
const sprig = (x: number, y: number, turn: number) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 20V-14"/>${[-6, 3, 12].map((h) => `<path d="M0 ${h}Q3 ${h - 9} 11 ${h - 10}Q10 ${h - 2} 0 ${h}ZM0 ${h}Q-3 ${h - 9}-11 ${h - 10}Q-10 ${h - 2} 0 ${h}Z"/>`).join('')}<path d="M0-13Q-5-19 0-26Q5-19 0-13Z"/></g>`;
// One quarter of the stitched square, mirrored both ways (x = a stitch).
const STITCH = ['x........', '.....xx..', '....xxx..', '...xxx..x', '..xxx..xx', '.xxx..xx.', '.xx..xx..', '....xx..x', '...x...xx'];
function stitches(s: number): string {
  let d = '';
  for (let r = 0; r < 18; r++)
    for (let c = 0; c < 18; c++) {
      if (STITCH[r < 9 ? r : 17 - r][c < 9 ? c : 17 - c] === 'x') d += `M${c * s + 1} ${r * s + 1}l${s - 2} ${s - 2}m0-${s - 2}l-${s - 2} ${s - 2}`;
    }
  return `<path stroke-width="1.3" d="${d}"/>`;
}

const ART: Record<Exclude<LookPattern, 'none'>, { image: string; opacity: number; small: string }> = {
  stars: {
    image: art(
      180,
      150,
      spark(28, 34, 9) + spark(122, 18, 6) + spark(152, 92, 10) + spark(74, 104, 7) + [[60, 22, 1.4], [92, 58, 1.8], [14, 84, 1.5], [170, 42, 1.4], [112, 128, 1.6], [40, 136, 1.4], [136, 60, 1.2], [52, 70, 1.2]].map(([x, y, r]) => dot(x, y, r)).join(''),
    ),
    opacity: 0.32,
    small: '76px',
  },
  // Eight-pointed stars, joined at their points.
  mosaic: {
    image: art(
      60,
      60,
      '<rect x="15" y="15" width="30" height="30"/><rect x="15" y="15" width="30" height="30" transform="rotate(45 30 30)"/><path d="M30 0V8.8M30 51.2V60M0 30H8.8M51.2 30H60M0 0L15 15M60 0L45 15M0 60L15 45M60 60L45 45"/><circle cx="30" cy="30" r="6"/>',
    ),
    opacity: 0.16,
    small: '34px',
  },
  moons: {
    image: art(
      170,
      140,
      moon(34, 36, 13) + moon(124, 24, 8) + moon(98, 98, 15) + spark(76, 48, 5) + spark(152, 76, 6) + spark(36, 108, 5) + [[60, 14, 1.3], [146, 120, 1.5], [12, 72, 1.4], [64, 124, 1.2], [112, 60, 1.2]].map(([x, y, r]) => dot(x, y, r)).join(''),
    ),
    opacity: 0.26,
    small: '72px',
  },
  // Cross-stitch: an eight-petalled star in small crosses, with a diamond between the stars.
  tatreez: { image: art(108, 108, stitches(6)), opacity: 0.2, small: '50px' },
  leaves: {
    image: art(120, 120, sprig(30, 34, -35) + sprig(92, 26, 40) + sprig(62, 86, 12) + sprig(112, 100, -60) + sprig(8, 96, 75)),
    opacity: 0.22,
    small: '58px',
  },
  hearts: {
    image: art(130, 120, heart(28, 28, 1, -14) + heart(92, 20, 0.6, 12) + heart(108, 74, 1.1, 10) + heart(56, 72, 0.7, -8) + heart(20, 100, 0.55, 16) + heart(74, 108, 0.5, -12)),
    opacity: 0.24,
    small: '62px',
  },
  waves: {
    image: art(120, 40, '<path stroke-width="1.6" d="M0 10Q15 -2 30 10T60 10T90 10T120 10M-30 30Q-15 18 0 30T30 30T60 30T90 30T120 30"/>'),
    opacity: 0.17,
    small: '58px',
  },
};

/** What's drawn behind the top of the pages (Settings › Appearance), fading out towards the content. */
export function Pattern({ of, strength, small }: { of: LookPattern; strength?: Look['strength']; small?: boolean }) {
  if (of === 'none' || !ART[of]) return null;
  return (
    <div
      aria-hidden
      className="absolute inset-0 [mask-image:linear-gradient(#000_25%,transparent)]"
      style={{ backgroundImage: ART[of].image, backgroundSize: small ? ART[of].small : undefined, opacity: ART[of].opacity * (small ? 1.4 : 1) * (strength === 'clear' ? 1.5 : 1) }}
    />
  );
}
