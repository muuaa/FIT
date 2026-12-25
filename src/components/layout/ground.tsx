import { useLayoutEffect } from 'react';

/** A page's colours: the light at the top, and the near-black ground it fades into. */
type Scene = [top: string, ground: string];

const teal: Scene = ['#0a2a2b', '#0a0b11'];
const green: Scene = ['#0a2b22', '#0a0b11'];
const lime: Scene = ['#1f2c19', '#0a0b11'];
// Warm pages stand on violet: a brown or olive ground looks muddy.
const gold: Scene = ['#392918', '#0a0b11'];
const orange: Scene = ['#3b231b', '#0a0b11'];
const pink: Scene = ['#3a1f2b', '#0a0b11'];
const rose: Scene = ['#361e31', '#0a0b11'];
const purple: Scene = ['#291f3b', '#0a0b11'];
const indigo: Scene = ['#1f223e', '#0a0b11'];
const blue: Scene = ['#13263c', '#0a0b11'];
const sky: Scene = ['#062836', '#0a0b11'];
const slate: Scene = ['#232532', '#0a0b11'];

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
