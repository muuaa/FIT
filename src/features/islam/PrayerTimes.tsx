/**
 * Prayer times on the Islam page: today's times and the next prayer, and where you pray (a city,
 * or your location) with the calculation method. The prayer day runs Fajr to Fajr.
 */
import { Bell, ChevronRight, Loader2, LocateFixed, MapPin, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { addDays, calendarToday } from '@/lib/date';
import { t } from '@/lib/i18n';
import { PRAYERS } from '@/lib/islam';
import { DEFAULT_METHOD, METHODS, prayerTimes, type PrayerPlace, type Times } from '@/lib/prayerTimes';
import { toast } from '@/stores/toastStore';

const ACCENT = 'var(--color-islam)';
export const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Today's prayer times (for the prayer day) and the next prayer, if a place is set. */
export function usePrayerTimes(day: string) {
  const { data: profile } = useProfile();
  const place = profile?.prayer_place ?? null;
  const method = profile?.prayer_method ?? DEFAULT_METHOD;
  const hanafi = Boolean(profile?.asr_hanafi);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (!place) return { place: null, times: null, next: null, fajrEnds: null };
  const times = prayerTimes(day, place, method, hanafi);
  const tomorrow = prayerTimes(addDays(day, 1), place, method, hanafi);
  const order = PRAYERS.map((p) => ({ key: p.key, label: p.label, at: times[p.key as keyof Times] }));
  const next = order.find((p) => p.at > now) ?? { key: 'fajr', label: 'Fajr', at: tomorrow.fajr };
  return { place, times, next: { ...next, inMin: Math.max(0, Math.round((next.at.getTime() - now.getTime()) / 60_000)) }, fajrEnds: tomorrow.fajr };
}

const inText = (min: number) => (min >= 60 ? t('{h}h {m}m', { h: Math.floor(min / 60), m: min % 60 }) : t('{m} min', { m: min }));

/** One line under the prayers: the next prayer, or that it's still last night's prayers until Fajr. */
export function NextPrayer({ day }: { day: string }) {
  const { next, place } = usePrayerTimes(day);
  const real = calendarToday();
  const stillYesterday = day !== real;
  if (!place)
    return stillYesterday ? <p className="mt-2 text-center text-xs text-ink-3">{t('Still yesterday’s prayers until Fajr.')}</p> : null;
  return (
    <p className="mt-2 text-center text-xs text-ink-3">
      {stillYesterday && <>{t('Still yesterday’s prayers until Fajr.')} </>}
      {next && t('Next: {prayer} at {time} (in {in})', { prayer: t(next.label), time: clock(next.at), in: inText(next.inMin) })}
    </p>
  );
}

interface Hit {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

/** Where you pray and how times are worked out. */
export function PrayerSettings() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const place = profile?.prayer_place ?? null;
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#prayer-settings') window.setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
  }, [hash]);
  const save = (p: PrayerPlace) => {
    update.mutate({ prayer_place: p });
    setHits(null);
    setQ('');
    toast.success(t('Prayer times set for {place}', { place: p.name }));
  };
  const search = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&format=json&language=en&name=${encodeURIComponent(q.trim())}`);
      const j = (await r.json()) as { results?: Hit[] };
      setHits(j.results ?? []);
    } catch {
      toast.error(t('Couldn’t search. Check your connection.'));
    } finally {
      setBusy(false);
    }
  };
  const locate = () => {
    if (!navigator.geolocation) return toast.error(t('Location isn’t available here: search your city instead.'));
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        save({ name: t('My location'), lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000 });
      },
      () => {
        setBusy(false);
        toast.error(t('Location isn’t available here: search your city instead.'));
      },
      { timeout: 15_000, maximumAge: 600_000 },
    );
  };
  return (
    <div ref={box} id="prayer-settings" className="scroll-mt-4">
    <Card title={t('Prayer times')} icon={MapPin} accent={ACCENT}>
      <p className="text-sm text-ink-2">
        {place ? t('Times for {place}.', { place: place.name }) : t('Set your city to see prayer times. The prayer day runs from Fajr to Fajr, so prayers after midnight count for the day before.')}
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="min-w-0 flex-1">
          <Field label={t('City')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('e.g. Amman')} />
        </div>
        <Button type="submit" variant="secondary" className="mt-6 shrink-0" disabled={busy || !q.trim()} aria-label={t('Search')}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
        </Button>
      </form>
      {hits && (
        <ul className="mt-2 divide-y divide-white/[0.05] rounded-2xl bg-white/[0.035]">
          {hits.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-3">{t('No places found.')}</li>}
          {hits.map((h) => (
            <li key={`${h.latitude},${h.longitude}`}>
              <button type="button" className="press w-full px-3 py-2.5 text-start" onClick={() => save({ name: h.name, lat: h.latitude, lng: h.longitude })}>
                <span className="block text-sm font-medium">{h.name}</span>
                <span className="block text-xs text-ink-3">{[h.admin1, h.country].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="ghost" block className="mt-2" disabled={busy} onClick={locate}>
        <LocateFixed size={16} /> {t('Use my location')}
      </Button>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">{t('Calculation method')}</span>
        <select
          className="h-12 w-full rounded-2xl border border-line bg-surface-2 px-3 text-ink outline-none"
          value={profile?.prayer_method ?? DEFAULT_METHOD}
          onChange={(e) => update.mutate({ prayer_method: e.target.value })}
        >
          {Object.entries(METHODS).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-medium">{t('Hanafi Asr')}</span>
          <span className="block text-xs text-ink-3">{t('Later Asr (shadow twice the length)')}</span>
        </span>
        <Toggle checked={Boolean(profile?.asr_hanafi)} onChange={(v) => update.mutate({ asr_hanafi: v })} label={t('Hanafi Asr')} accent={ACCENT} />
      </label>
      <p className="mt-3 text-[11px] text-ink-3">{t('Worked out on your phone; may differ by a minute or two from your mosque.')}</p>
      <Link to="/settings/reminders" className="press mt-3 flex items-center gap-3 rounded-2xl bg-white/[0.035] px-3 py-3">
        <Bell size={16} style={{ color: ACCENT }} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{t('Prayer & azkar reminders')}</span>
          <span className="block text-xs text-ink-3">{t('Adhan times, morning and evening azkar, Friday')}</span>
        </span>
        <ChevronRight size={16} className="text-ink-3 rtl:rotate-180" />
      </Link>
    </Card>
    </div>
  );
}
