import { useLayoutEffect } from 'react';

/** A page's colours: its sky at the top and at the horizon, the far hill, and the ground the page stands on. */
type Scene = [top: string, low: string, hill: string, ground: string];

const teal: Scene = ['#02544d', '#0f8379', '#03443f', '#012b27'];
const green: Scene = ['#035637', '#118659', '#04462c', '#012d1a'];
const lime: Scene = ['#0e4f45', '#5d8a35', '#17423a', '#0d2a29'];
// Warm pages: a sunset over violet land, as on Home (a brown or olive ground looks muddy).
const gold: Scene = ['#51306a', '#bb7f33', '#482b58', '#281a38'];
const orange: Scene = ['#5b2f66', '#c4693f', '#4f2a50', '#2c1a35'];
const pink: Scene = ['#6b2d5c', '#bf5a78', '#56274a', '#311a33'];
const rose: Scene = ['#5f3069', '#b0588f', '#4d2853', '#2d1a35'];
const purple: Scene = ['#54357a', '#805cb1', '#432d60', '#2a1c3e'];
const indigo: Scene = ['#383f84', '#5e68bd', '#2f3568', '#1d2143'];
const blue: Scene = ['#0c4a7d', '#3275b4', '#143c62', '#0b263f'];
const sky: Scene = ['#054f68', '#057da2', '#014156', '#002938'];
const slate: Scene = ['#424561', '#6b6e91', '#37394d', '#222331'];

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
  const [top, low, hill, ground] = sceneFor(path);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--ground', home ? 'var(--home-ground, var(--color-bg))' : ground);
    if (!home) paintStatusBar(top);
  }, [home, ground, top]);
  if (home) return null;
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 lg:start-64"
        style={{ background: `linear-gradient(180deg, ${ground} 45%, color-mix(in oklab, ${ground} 60%, var(--color-bg)))` }}
      />
      {/* Scrolls away with the page, like the sky on Home. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+var(--band,158px))] overflow-hidden lg:start-64">
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${top}, ${low} 88%)` }} />
        <svg viewBox="0 0 360 80" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-10 w-full">
          <path d="M0 30C46 4 96 6 150 22S268 34 360 4V80H0Z" fill={hill} />
          <path d="M0 44C60 22 120 40 184 50S300 34 360 44V80H0Z" fill={ground} />
        </svg>
      </div>
    </>
  );
}
