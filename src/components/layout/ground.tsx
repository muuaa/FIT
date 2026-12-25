import { useLayoutEffect } from 'react';

/** A page's colours: the light at the top, and the soft dark ground it fades into. */
type Scene = [top: string, ground: string];

const teal: Scene = ['#1c5559', '#233440'];
const green: Scene = ['#1d5948', '#23353d'];
const lime: Scene = ['#415835', '#2a353a'];
// Warm pages stand on violet: a brown or olive ground looks muddy.
const gold: Scene = ['#6c4e31', '#342e4b'];
const orange: Scene = ['#734635', '#362d4c'];
const pink: Scene = ['#723b55', '#392c4e'];
const rose: Scene = ['#653c60', '#352e49'];
const purple: Scene = ['#504072', '#302e4c'];
const indigo: Scene = ['#3e4677', '#2a304c'];
const blue: Scene = ['#2a4d72', '#263449'];
const sky: Scene = ['#1a5266', '#233545'];
const slate: Scene = ['#41465b', '#2c3040'];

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

/** The phone's status bar continues the top of the page instead of sitting on it as a black strip. */
export function paintStatusBar(color: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/**
 * The coloured ground behind every page except Home, which paints its own from the hour of the day.
 * `--ground` on the document also colours the header once you scroll, and the sheets.
 */
export function PageGround({ path }: { path: string }) {
  const home = path === '/';
  const [top, ground] = sceneFor(path);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--ground', home ? 'var(--home-ground, var(--color-bg))' : ground);
    if (!home) paintStatusBar(top);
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
