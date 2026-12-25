import { useLayoutEffect } from 'react';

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

function sceneFor(path: string): Scene {
  for (let p = path.replace(/\/+$/, ''); p; p = p.slice(0, p.lastIndexOf('/'))) if (SCENES[p]) return SCENES[p];
  return slate;
}

/**
 * What is above a page takes the colour of its top, never a black strip: the phone's status bar, the header
 * once you scroll, and what shows if the page is pulled down.
 */
export function paintTop(color: string) {
  document.documentElement.style.setProperty('--page-top', color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/**
 * The coloured ground behind every page except Home, which paints its own from the hour of the day.
 * `--ground` on the document also colours the sheets.
 */
export function PageGround({ path }: { path: string }) {
  const home = path === '/';
  const [top, ground] = sceneFor(path);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--ground', home ? 'var(--home-ground, var(--color-bg))' : ground);
    if (!home) paintTop(top);
  }, [home, ground, top]);
  if (home) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 lg:start-64" style={{ background: ground }} />
      {/* Scrolls away with the page, like the sky on Home. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+var(--band,240px))] lg:start-64"
        style={{ background: `linear-gradient(180deg, ${top}, color-mix(in oklab, ${top} 38%, ${ground}) 55%, ${ground})` }}
      />
    </>
  );
}
