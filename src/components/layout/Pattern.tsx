import type { LookPattern } from '@/types/db';

const art = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="1.1">${body}</svg>`)}")`;

const spark = (x: number, y: number, r: number) =>
  `<path fill="#fff" stroke="none" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
const dot = (x: number, y: number, r: number) => `<circle fill="#fff" stroke="none" cx="${x}" cy="${y}" r="${r}"/>`;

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
  waves: {
    image: art(120, 40, '<path stroke-width="1.6" d="M0 10Q15 -2 30 10T60 10T90 10T120 10M-30 30Q-15 18 0 30T30 30T60 30T90 30T120 30"/>'),
    opacity: 0.17,
    small: '58px',
  },
};

/** What's drawn behind the top of the pages (Settings › Appearance), fading out towards the content. */
export function Pattern({ of, small }: { of: LookPattern; small?: boolean }) {
  if (of === 'none' || !ART[of]) return null;
  return (
    <div
      aria-hidden
      className="absolute inset-0 [mask-image:linear-gradient(#000_25%,transparent)]"
      style={{ backgroundImage: ART[of].image, backgroundSize: small ? ART[of].small : undefined, opacity: ART[of].opacity * (small ? 1.4 : 1) }}
    />
  );
}
