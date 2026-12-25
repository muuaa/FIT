import type { CSSProperties } from 'react';

/** The finish of the app's icon tiles and boxes: lit from the top corner, with a soft glow of its own colour. */
export function gloss(color: string, glow = '0 8px 14px -10px'): CSSProperties {
  return {
    // The colour by itself, for the other icon styles in Settings › Appearance (index.css).
    ['--gloss' as string]: color,
    background: `linear-gradient(150deg, color-mix(in oklab, ${color} 62%, white), ${color} 65%)`,
    boxShadow: `${glow} ${color}, inset 0 1px 0 rgb(255 255 255 / 0.5)`,
    color: '#13141d',
  };
}
