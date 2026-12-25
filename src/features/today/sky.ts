/** The colours of the sky through the day, and how high the sun is, from today's real times. */
import type { Times } from '@/lib/prayerTimes';
import { atShade } from '@/lib/look';

type RGB = [number, number, number];
interface Stop {
  at: number;
  /** Sky at the top, the middle and the horizon; far land, near land; the sun. */
  c: [string, string, string, string, string, string];
  night: number;
}

const MIN = 60_000;
const NIGHT: Stop['c'] = ['#20244f', '#242958', '#2a2b62', '#191b40', '#10112a', '#fff1c9'];

function stops(t: Times): Stop[] {
  const at = (d: Date, m = 0) => d.getTime() + m * MIN;
  return [
    { at: at(t.fajr, -30), c: NIGHT, night: 1 },
    { at: at(t.fajr, 25), c: ['#262a60', '#43407f', '#b06f93', '#33284f', '#1b1735', '#ffe3b0'], night: 0.6 },
    { at: at(t.sunrise), c: ['#30408f', '#9a6fa8', '#ffb98a', '#543a63', '#2a2042', '#fff0c4'], night: 0 },
    { at: at(t.sunrise, 75), c: ['#1f56a4', '#3a7abd', '#b9d3e2', '#2c5276', '#19304a', '#fffbe6'], night: 0 },
    { at: at(t.dhuhr), c: ['#1b51a0', '#3575bd', '#9ecbe8', '#285378', '#17304a', '#fffdf0'], night: 0 },
    { at: Math.max(at(t.dhuhr, 60), at(t.asr)), c: ['#28509c', '#5f78b8', '#efc79c', '#48476c', '#26263f', '#fff6d8'], night: 0 },
    { at: at(t.maghrib, -12), c: ['#2a2a66', '#8f5a9e', '#ffb47c', '#4d315f', '#251a3a', '#fff0c8'], night: 0 },
    { at: at(t.maghrib, 28), c: ['#262a60', '#463a7c', '#b5658a', '#2d2350', '#181430', '#ffd9a0'], night: 0.5 },
    { at: at(t.isha, 15), c: NIGHT, night: 1 },
  ].sort((a, b) => a.at - b.at) as Stop[];
}

const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
/** The app's soft dark, and how much of each colour is left over it: a calm sky on dark land. */
const DARK: [RGB, RGB, RGB] = [[14, 15, 24], [27, 30, 45], [37, 41, 61]];
const KEEP: [number, number, number][] = [[0.46, 0.62, 0.74], [0.46, 0.62, 0.72], [0.46, 0.6, 0.68], [0.34, 0.48, 0.58], [0.16, 0.3, 0.36], [1, 1, 1]];
const mix = (a: string, b: string, k: number, dark: RGB, keep: number) => {
  const y = rgb(b);
  return `rgb(${rgb(a).map((v, i) => Math.round(dark[i] + (v + (y[i] - v) * k - dark[i]) * keep)).join(' ')})`;
};

export function skyAt(now: Date, times: Times, shade: number) {
  const list = stops(times);
  const n = now.getTime();
  const i = list.findIndex((s) => s.at > n);
  const a = i < 0 ? list[list.length - 1] : list[Math.max(0, i - 1)];
  const b = i < 0 ? a : list[i];
  const k = b.at > a.at ? Math.min(1, Math.max(0, (n - a.at) / (b.at - a.at))) : 0;
  const dark = [0, 1, 2].map((c) => atShade(shade, [DARK[0][c], DARK[1][c], DARK[2][c]])) as RGB;
  const [top, mid, low, land, near, sun] = a.c.map((c, j) => mix(c, b.c[j], k, dark, atShade(shade, KEEP[j])));
  return { top, mid, low, land, near, sun, night: a.night + (b.night - a.night) * k };
}

/** The sun's height: 1 at noon, 0 on the horizon (sunrise and Maghrib), below 0 at night. */
export function sunHeight(at: number, times: Times): number {
  const noon = times.dhuhr.getTime();
  const half = at < noon ? noon - times.sunrise.getTime() : times.maghrib.getTime() - noon;
  return Math.cos(Math.min(Math.PI, ((Math.abs(at - noon) / half) * Math.PI) / 2));
}
