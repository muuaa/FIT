/**
 * Prayer times worked out on the phone from a place (latitude/longitude) and a calculation method,
 * with the standard sun-position formulas (the same maths prayer-time apps use). Times can differ
 * by a minute or two from your local mosque's timetable.
 */
import { addDays, calendarToday, parseISODate } from './date';

export interface PrayerPlace {
  name: string;
  lat: number;
  lng: number;
}

/** Fajr angle, and Isha as an angle or as minutes after Maghrib. */
export const METHODS: Record<string, { label: string; fajr: number; isha: number | { min: number } }> = {
  mwl: { label: 'Muslim World League', fajr: 18, isha: 17 },
  makkah: { label: 'Umm al-Qura (Makkah)', fajr: 18.5, isha: { min: 90 } },
  egypt: { label: 'Egyptian Authority', fajr: 19.5, isha: 17.5 },
  karachi: { label: 'Karachi (Islamic Sciences)', fajr: 18, isha: 18 },
  isna: { label: 'ISNA (North America)', fajr: 15, isha: 15 },
  dubai: { label: 'Dubai', fajr: 18.2, isha: 18.2 },
  kuwait: { label: 'Kuwait', fajr: 18, isha: 17.5 },
  qatar: { label: 'Qatar', fajr: 18, isha: { min: 90 } },
  turkey: { label: 'Turkey (Diyanet)', fajr: 18, isha: 17 },
  jafari: { label: 'Shia Ithna-Ashari (Jafari)', fajr: 16, isha: 14 },
};
export const DEFAULT_METHOD = 'mwl';

export type TimeKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type Times = Record<TimeKey, Date>;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const sin = (d: number) => Math.sin(rad(d));
const cos = (d: number) => Math.cos(rad(d));
const tan = (d: number) => Math.tan(rad(d));
const arcsin = (x: number) => deg(Math.asin(x));
const arccos = (x: number) => deg(Math.acos(x));
const arctan2 = (y: number, x: number) => deg(Math.atan2(y, x));
const arccot = (x: number) => deg(Math.atan(1 / x));
const fix = (a: number, b: number) => {
  const r = a - b * Math.floor(a / b);
  return r < 0 ? r + b : r;
};

function julian(y: number, m: number, d: number) {
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sun(jd: number) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = arctan2(cos(e) * sin(L), cos(L)) / 15;
  return { decl: arcsin(sin(e) * sin(L)), eqt: q / 15 - fix(RA, 24) };
}

/** Prayer times on a date (YYYY-MM-DD) at a place, in this phone's time zone. */
export function prayerTimes(date: string, place: PrayerPlace, methodKey = DEFAULT_METHOD, hanafi = false): Times {
  const method = METHODS[methodKey] ?? METHODS[DEFAULT_METHOD];
  const [y, m, d] = date.split('-').map(Number);
  const lat = place.lat;
  const jDate = julian(y, m, d) - place.lng / (15 * 24);
  const midDay = (t: number) => fix(12 - sun(jDate + t).eqt, 24);
  const angleTime = (angle: number, t: number, ccw: boolean) => {
    const decl = sun(jDate + t).decl;
    const v = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
    if (v < -1 || v > 1) return NaN; // the sun never gets that low today
    const h = arccos(v) / 15;
    return midDay(t) + (ccw ? -h : h);
  };
  const asrAt = (factor: number, t: number) => {
    const decl = sun(jDate + t).decl;
    return angleTime(-arccot(factor + tan(Math.abs(lat - decl))), t, false);
  };
  // First guesses (hours), refined once, as day fractions.
  const g = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, isha: 18 };
  const p = (h: number) => h / 24;
  const fajr = angleTime(method.fajr, p(g.fajr), true);
  const sunrise = angleTime(0.833, p(g.sunrise), true);
  const dhuhr = midDay(p(g.dhuhr));
  const asr = asrAt(hanafi ? 2 : 1, p(g.asr));
  const sunset = angleTime(0.833, p(g.sunset), false);
  let isha = typeof method.isha === 'number' ? angleTime(method.isha, p(g.isha), false) : sunset + method.isha.min / 60;
  let fajrH = fajr;
  // High latitudes (short summer nights): Fajr and Isha no further from the night's edges than a
  // share of the night set by their angle (the "angle-based" rule most apps use).
  const night = 24 - (sunset - sunrise);
  const fajrMax = (method.fajr / 60) * night;
  if (!Number.isFinite(fajrH) || sunrise - fajrH > fajrMax) fajrH = sunrise - fajrMax;
  if (typeof method.isha === 'number') {
    const ishaMax = (method.isha / 60) * night;
    if (!Number.isFinite(isha) || isha - sunset > ishaMax) isha = sunset + ishaMax;
  }

  // To this phone's clock on that date.
  const base = parseISODate(date);
  const tz = -new Date(y, m - 1, d, 12).getTimezoneOffset() / 60;
  const at = (h: number) => {
    const local = h + tz - place.lng / 15;
    return new Date(base.getTime() + Math.round(local * 60) * 60_000);
  };
  return {
    fajr: at(fajrH),
    sunrise: at(sunrise),
    dhuhr: at(dhuhr + 1 / 60), // a minute after the sun's highest point
    asr: at(asr),
    maghrib: at(sunset),
    isha: at(isha),
  };
}

/** Until Fajr it's still the previous day's prayers; this is the fallback time with no place set. */
const FALLBACK_FAJR_H = 5;

/**
 * The prayer day: from Fajr to the next Fajr, so prayers prayed after midnight (a late Isha,
 * Qiyam, Witr) count for the day you're still in.
 */
export function prayerDay(now: Date, place: PrayerPlace | null | undefined, method?: string, hanafi?: boolean): string {
  const real = calendarToday();
  const fajr = place ? prayerTimes(real, place, method, hanafi).fajr : new Date(parseISODate(real).getTime() + FALLBACK_FAJR_H * 3_600_000);
  return now < fajr ? addDays(real, -1) : real;
}
