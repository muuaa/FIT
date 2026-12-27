import { useLayoutEffect } from 'react';
import { accentOf, LOOK_COLORS, ownColor, shadeGround, shadeTop, useLook, type FullLook, type NamedColor } from '@/lib/look';
import { Pattern } from './Pattern';

/** A page's colours: the light at the top, and the soft dark ground it fades into. */
type Scene = [top: string, ground: string];

const teal: Scene = ['#17474a', '#1a262f'];
const green: Scene = ['#184a3c', '#1a272d'];
const lime: Scene = ['#36492c', '#1f272b'];
// Warm pages stand on violet: a brown or olive ground looks muddy.
const gold: Scene = ['#5a4129', '#262237'];
const orange: Scene = ['#603a2c', '#282138'];
const pink: Scene = ['#5f3147', '#2a2039'];
const rose: Scene = ['#543250', '#272236'];
const purple: Scene = ['#43355f', '#232238'];
const indigo: Scene = ['#343a63', '#1f2338'];
const blue: Scene = ['#23405f', '#1c2636'];
const sky: Scene = ['#164455', '#1a2733'];
const slate: Scene = ['#363a4c', '#20232f'];
const red: Scene = ['#5f323a', '#292035'];

/** Every page has the colour of the box or tile that opens it. The longest matching path wins. */
const SCENES: Record<string, Scene> = {
  '/islam': teal,
  '/us': pink,
  '/health': green,
  '/health/cycle': pink,
  '/life': purple,
  '/plan': indigo,
  '/train': orange,
  '/fuel': green,
  '/progress': blue,
  '/life/habits': lime,
  '/life/money': gold,
  '/life/sleep': indigo,
  '/life/mood': orange,
  '/life/journal': rose,
  '/life/todos': indigo,
  '/life/learning': indigo,
  '/life/lists': sky,
  '/life/bills': gold,
  '/life/meals': green,
  '/life/chores': teal,
  '/life/notes': orange,
  '/settings': slate,
};

/** One colour for every section, when that's what you chose. */
const ONE: Record<NamedColor, Scene> = { purple, blue, sky, teal, green, lime, gold, orange, red, pink, grey: slate };

/** Home's sky and land in your colour, when it doesn't follow the hour. */
export function colorSky(look: FullLook): Record<'top' | 'mid' | 'low' | 'land' | 'near', string> {
  const [top, near] = lookScene(look.color === 'sections' ? '/plan' : '/', look);
  const accent = accentOf(look) ?? LOOK_COLORS.purple.accent;
  const mix = (a: string, n: number, b: string) => `color-mix(in oklab, ${a} ${n}%, ${b})`;
  return { top, mid: mix(accent, 10, top), low: mix(accent, 34, top), land: mix(top, 55, near), near };
}

/** A page's colours in your look. */
export function lookScene(path: string, look: FullLook): Scene {
  const [top, ground] = look.color === 'sections' ? sceneFor(path) : look.color === 'own' ? ownColor(look.hue).scene : ONE[look.color];
  return [shadeTop(top, look.shade), shadeGround(ground, look.shade)];
}

function sceneFor(path: string): Scene {
  for (let p = path.replace(/\/+$/, ''); p; p = p.slice(0, p.lastIndexOf('/'))) if (SCENES[p]) return SCENES[p];
  return slate;
}

/**
 * What is above a page belongs to it, never a strip of its own: the phone's status bar and what shows if the
 * page is pulled down take the colour of its top, and the header paints the same `light` as the page behind it.
 */
export function paintTop(color: string, light: string) {
  document.documentElement.style.setProperty('--page-top', color);
  document.documentElement.style.setProperty('--page-light', light);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/**
 * The coloured ground behind every page except Home, which paints its own from the hour of the day.
 * `--ground` on the document also colours the sheets.
 */
export function PageGround({ path }: { path: string }) {
  const home = path === '/';
  const look = useLook();
  const accent = accentOf(look);
  const [top, ground] = lookScene(path, look);
  const light = `linear-gradient(180deg, ${top}, color-mix(in oklab, ${top} 38%, ${ground}) 55%, ${ground})`;
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--ground', home ? 'var(--home-ground, var(--color-bg))' : ground);
    if (!home) paintTop(top, light);
  }, [home, ground, top, light]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.shade = look.shade > 60 ? 'light' : 'dark';
    root.dataset.icons = look.icons;
    root.dataset.boxes = look.boxes;
    root.dataset.font = look.font;
    if (accent) root.style.setProperty('--color-accent', accent);
    else root.style.removeProperty('--color-accent');
  }, [look.shade, accent, look.icons, look.boxes, look.font]);
  if (home) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 lg:start-64" style={{ background: ground }} />
      {/* Stays at the top while the page scrolls, so the header can blend into it. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 h-[calc(var(--safe-top)+var(--band,240px))] lg:start-64"
        style={{ background: light }}
      >
        <Pattern of={look.pattern} strength={look.strength} />
      </div>
    </>
  );
}
