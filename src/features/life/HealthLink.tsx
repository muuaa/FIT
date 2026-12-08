/** Sleep page: when this phone's Health Connect isn't bringing sleep into your account, say why and fix it in one tap. */
import { Activity, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { claimHealth, connectHealth, healthOwner, healthStatus, isMyHealth, syncHealth } from '@/lib/health';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { toast } from '@/stores/toastStore';

export function HealthLink({ hasRecent }: { hasRecent: boolean }) {
  const viewing = usePartnerStore((s) => s.viewing);
  const [status, setStatus] = useState(() => healthStatus());
  const [mine, setMine] = useState(() => isMyHealth());
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<number | null>(null);
  if (viewing || status === 'web' || status === 'unsupported') return null;
  const on = status === 'granted' || status === 'partial';
  if (on && mine && hasRecent) return null;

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
  if (!on) {
    text = t('Connect Health Connect to bring in your sleep from your watch or health app automatically.');
    action = { label: t('Connect Health Connect'), on: connect };
  } else if (!mine) {
    text = healthOwner()
      ? t('Health Connect on this phone is linked to the other account, so your sleep isn’t coming in.')
      : t('Health Connect is on, but this phone isn’t linked to your account yet, so your sleep isn’t coming in.');
    action = { label: t('This is my phone: use it for me'), on: useMine };
  } else if (checked === 0 || !hasRecent) {
    text = t('No recent sleep found in Health Connect. Make sure your health app shares sleep with Health Connect (see How to set it up in Settings).');
    action = checked === 0 ? null : { label: t('Sync now'), on: sync };
  } else return null;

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
            <Link to="/settings" className="press inline-flex h-9 items-center rounded-xl px-3 text-sm font-semibold text-ink-2">
              {t('Settings')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
