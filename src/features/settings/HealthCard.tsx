/** Settings: connect Health Connect (Samsung Health, Huawei Health via Health Sync, others) and switch on cycle tracking. */
import { Activity, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { claimHealth, connectHealth, healthApps, healthOwner, healthStatus, isMyHealth, lastHealthSync, openHealthSettings, syncHealth, type HealthStatus } from '@/lib/health';
import { t } from '@/lib/i18n';
import { toast } from '@/stores/toastStore';

export function HealthCard() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const [status, setStatus] = useState<HealthStatus>(() => healthStatus());
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(lastHealthSync());
  const [mine, setMine] = useState(isMyHealth());
  const [apps, setApps] = useState(healthApps());
  useEffect(() => {
    const again = () => setStatus(healthStatus());
    window.addEventListener('btresume', again);
    return () => window.removeEventListener('btresume', again);
  }, []);
  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncHealth(30);
      setLast(lastHealthSync());
      setApps(healthApps());
      const n = r.steps + r.sleep + r.weight + r.period;
      toast.success(n ? t('Updated {n} day(s) from Health Connect', { n }) : t('Everything is up to date'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Couldn’t read Health Connect'));
    } finally {
      setBusy(false);
    }
  };
  const connect = async () => {
    const s = await connectHealth();
    setStatus(s);
    if (s === 'granted' || s === 'partial') await sync();
    else toast.info(t('Allow the data in Health Connect to bring it in.'));
  };
  const on = status === 'granted' || status === 'partial';
  const takeOver = async () => {
    claimHealth();
    setMine(true);
    await sync();
  };
  return (
    <Card title={t('Health Connect')} icon={Activity} accent="var(--color-health)">
      <p className="text-sm text-ink-2">{t('Bring in steps, sleep (with stages and heart rate), weight and period days from Samsung Health, Huawei Health and other health apps, automatically.')}</p>
      {status === 'web' ? (
        <p className="mt-3 rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm text-ink-3">{t('This works in the Android app.')}</p>
      ) : status === 'unsupported' ? (
        <p className="mt-3 rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm text-ink-3">{t('This phone needs Android 14 or newer for Health Connect.')}</p>
      ) : on && !mine ? (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
          <p className="text-sm text-ink-2">
            {healthOwner()
              ? t('Health Connect on this phone is linked to the other account, so its sleep and steps don’t come into yours.')
              : t('Health Connect is on for this phone, but it isn’t linked to an account yet, so nothing is synced.')}
          </p>
          <p className="mt-1 text-xs text-ink-3">{t('Only tap this on your own phone: this phone’s health data (its watch, its sleep) will then go into this account.')}</p>
          <Button variant="secondary" block className="mt-2" onClick={() => void takeOver()}>
            {t('This is my phone: use it for me')}
          </Button>
        </div>
      ) : on ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-health">
            {status === 'partial' ? t('Connected (some data types are off)') : t('Connected')}
            {last > 0 && <span className="ms-1 text-xs text-ink-3">· {t('last synced {time}', { time: new Date(last).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }) })}</span>}
          </p>
          {apps.length > 0 && <p className="text-xs text-ink-3">{t('Data coming from: {apps}', { apps: apps.join(', ') })}</p>}
          {status === 'partial' && (
            <Button variant="secondary" block onClick={() => void connect()}>
              {t('Allow the rest (e.g. heart rate during sleep)')}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" accent="var(--color-health)" disabled={busy} onClick={() => void sync()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {t('Sync now')}
            </Button>
            <Button variant="secondary" onClick={openHealthSettings}>
              <ExternalLink size={16} /> {t('Manage')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="primary" accent="var(--color-health)" block className="mt-3" onClick={() => void connect()}>
          {t('Connect Health Connect')}
        </Button>
      )}
      {status !== 'web' && (
        <details className="mt-3 rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm text-ink-2">
          <summary className="cursor-pointer font-semibold text-ink">{t('How to set it up')}</summary>
          <p className="mt-2">
            <strong>{t('Samsung Health')}:</strong> {t('open Samsung Health → Settings → Health Connect, and allow it to share steps, sleep, heart rate, weight and cycle tracking.')}
          </p>
          <p className="mt-2">
            <strong>{t('Huawei Health')}:</strong> {t('Huawei Health doesn’t share with Health Connect by itself. Install “Health Sync” from the Play Store, choose Huawei Health as the source and Health Connect as the destination, and turn on steps, sleep, heart rate, weight and menstruation. It then comes here too.')}
          </p>
          <p className="mt-2 text-xs text-ink-3">{t('Days you log yourself are never overwritten.')}</p>
        </details>
      )}
      <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.035] px-3 py-2.5">
        <span>
          <span className="block text-sm font-medium">{t('Track my cycle')}</span>
          <span className="block text-xs text-ink-3">{t('Period days and the next period, on the Health tab.')}</span>
        </span>
        <Toggle checked={Boolean(profile?.track_cycle)} onChange={(v) => update.mutate({ track_cycle: v })} label={t('Track my cycle')} accent="var(--color-cardio)" />
      </label>
    </Card>
  );
}
