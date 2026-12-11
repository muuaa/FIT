/** Sleep page: when this phone's Health Connect isn't bringing sleep into your account, say why and fix it in one tap. */
import { Activity, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { claimHealth, connectHealth, healthApps, healthOwner, healthStatus, isMyHealth, fromHealth, lastHealthSync, openHealthSettings, readHealth, syncHealth } from '@/lib/health';
import { nativeAppVersion } from '@/lib/push';
import { locale, t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { toast } from '@/stores/toastStore';
import { whenText } from '@/components/ui/When';
import { addDays, parseISODate } from '@/lib/date';
import type { SleepLog } from '@/types/db';

export function HealthLink({ hasRecent }: { hasRecent: boolean }) {
  const viewing = usePartnerStore((s) => s.viewing);
  const [status, setStatus] = useState(() => healthStatus());
  const [mine, setMine] = useState(() => isMyHealth());
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<number | null>(null);
  const [report, setReport] = useState<string | null>(null);
  if (viewing || hasRecent) return null;
  const on = status === 'granted' || status === 'partial';

  // Reads Health Connect directly and says what's there, so it's clear where the sleep stops.
  const check = async () => {
    setBusy(true);
    try {
      const days = await readHealth(30);
      const nights = days.filter((d) => d.sleep).length;
      const last = days.filter((d) => d.sleep).map((d) => d.date).sort().pop();
      const apps = healthApps();
      setReport(
        nights
          ? t('Health Connect has {n} night(s) of sleep in the last 30 days (latest {d}).', { n: nights, d: last ?? '' }) + (apps?.length ? ' ' + t('From: {apps}', { apps: apps.join(', ') }) : '')
          : status === 'partial'
            ? t('Health Connect gave no sleep. Sleep permission may be off for this app: tap Health Connect settings and allow Sleep.')
            : t('Health Connect has no sleep at all for the last 30 days. Your watch or health app isn’t sharing sleep with Health Connect yet.'),
      );
      if (nights && mine) await sync();
    } catch (e) {
      setReport(e instanceof Error ? e.message : t('Couldn’t read Health Connect'));
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncHealth(30);
      setChecked(r.sleep);
      toast.success(r.sleep ? t('Brought in {n} night(s) from Health Connect', { n: r.sleep }) : t('Everything is up to date'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Couldn’t read Health Connect'));
    } finally {
      setBusy(false);
    }
  };
  const useMine = async () => {
    claimHealth();
    setMine(true);
    await sync();
  };
  const connect = async () => {
    const s = await connectHealth();
    setStatus(s);
    setMine(isMyHealth());
    if (s === 'granted' || s === 'partial') await sync();
    else toast.info(t('Allow sleep in Health Connect to bring it in.'));
  };

  let text: string;
  let action: { label: string; on: () => Promise<void> } | null;
  if (status === 'web') {
    text = nativeAppVersion() > 0
      ? t('This version of the Android app can’t read Health Connect. Install the latest app to bring in your sleep.')
      : t('No sleep in the last few days. Sleep comes in automatically only in the Android app (from Health Connect). Here you can log a night by hand.');
    action = null;
  } else if (status === 'unsupported') {
    text = t('No sleep in the last few days. This phone has no Health Connect (it needs Android 14 or newer), so sleep can only be logged by hand.');
    action = null;
  } else if (!on) {
    text = t('Connect Health Connect to bring in your sleep from your watch or health app automatically.');
    action = { label: t('Connect Health Connect'), on: connect };
  } else if (!mine) {
    text = healthOwner()
      ? t('Health Connect on this phone is linked to the other account, so your sleep isn’t coming in.')
      : t('Health Connect is on, but this phone isn’t linked to your account yet, so your sleep isn’t coming in.');
    action = { label: t('This is my phone: use it for me'), on: useMine };
  } else {
    text = status === 'partial'
      ? t('No sleep in the last few days. Some Health Connect permissions are off for this app: check that Sleep is allowed.')
      : t('No sleep in the last few days. Health Connect is linked, but no sleep is coming from it.');
    action = { label: checked === null ? t('Check what Health Connect has') : t('Check again'), on: async () => { setChecked(0); await check(); } };
  }
  const native = status !== 'web' && status !== 'unsupported';

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
      <div className="flex items-start gap-3">
        <Activity size={18} className="mt-0.5 shrink-0 text-health" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-2">{text}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {action && (
              <Button size="sm" variant="primary" accent="var(--color-health)" disabled={busy} onClick={() => void action.on()}>
                {busy && <Loader2 size={14} className="animate-spin" />} {action.label}
              </Button>
            )}
            {native && on && (
              <button type="button" onClick={openHealthSettings} className="press inline-flex h-9 items-center rounded-xl px-3 text-sm font-semibold text-ink-2">
                {t('Health Connect settings')}
              </button>
            )}
            <Link to="/settings" className="press inline-flex h-9 items-center rounded-xl px-3 text-sm font-semibold text-ink-2">
              {t('Settings')}
            </Link>
          </div>
          {report && <p className="mt-3 rounded-2xl bg-white/[0.05] px-3 py-2.5 text-sm text-ink">{report}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * When sleep is coming in: one line with when it last synced, from which app, which recent nights are
 * missing, and a Sync now button. Only on the phone that's linked to you.
 */
export function SleepSyncLine({ logs, today }: { logs: SleepLog[]; today: string }) {
  const viewing = usePartnerStore((s) => s.viewing);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const last = lastHealthSync(); // read fresh: the automatic sync may have run since
  const status = healthStatus();
  if (viewing || (status !== 'granted' && status !== 'partial') || !isMyHealth()) return null;
  const recent = logs.filter((l) => l.date >= addDays(today, -30) && fromHealth(l));
  const apps = [...new Set(recent.map((l) => l.app).filter(Boolean))];
  const have = new Set(logs.map((l) => l.date));
  const missing = Array.from({ length: 6 }, (_, i) => addDays(today, -1 - i)).filter((d) => !have.has(d)).reverse();
  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncHealth(30);
      setTick((n) => n + 1);
      toast.success(r.sleep ? t('Brought in {n} night(s) from Health Connect', { n: r.sleep }) : t('Everything is up to date'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Couldn’t read Health Connect'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-white/[0.035] px-3.5 py-2.5">
      <Activity size={15} className="shrink-0 text-health" />
      <div className="min-w-0 flex-1 text-xs text-ink-3">
        <div className="text-ink-2">
          {last ? t('Synced {when}', { when: whenText(new Date(last).toISOString(), today) }) : t('Not synced yet')}
          {' · '}
          {t('{n} nights', { n: recent.length })}
          {apps.length > 0 && ` ${t('from {apps}', { apps: apps.join(', ') })}`}
        </div>
        {missing.length > 0 && (
          <div>
            {t('No sleep came in for {nights}.', { nights: missing.map((d) => parseISODate(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric' })).join(', ') })}
          </div>
        )}
      </div>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void sync()}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {t('Sync now')}
      </Button>
    </div>
  );
}
