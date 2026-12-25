/** Update notices: a newer app to download (or a required one), or a refresh after a website update. */
import { useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { appUpdate, dismissUpdate, downloadUpdate, needsReinstall, useUpdates } from '@/lib/updates';

export function UpdateNotice() {
  const s = useUpdates();
  const kind = appUpdate(s);
  const reinstall = needsReinstall(s);
  const [steps, setSteps] = useState(false);
  const update = () => {
    downloadUpdate();
    if (reinstall) setSteps(true);
  };
  const stepsSheet = (
    <Sheet open={steps} onClose={() => setSteps(false)} title={t('A one-time reinstall')}>
      <p className="text-sm text-ink-2">{t('This version can’t install over the old one, so this time it’s: uninstall, then install. Everything you’ve saved stays in your account.')}</p>
      <ol className="mt-3 list-decimal space-y-2 ps-5 text-sm">
        <li>{t('Wait for Better.apk to finish downloading.')}</li>
        <li>{t('Uninstall Better: press and hold its icon, then Uninstall.')}</li>
        <li>{t('Open Better.apk from your notifications or the Downloads folder, and tap Install.')}</li>
        <li>{t('Open Better, sign in, allow notifications and add your widgets again.')}</li>
      </ol>
      <Button variant="primary" block className="mt-4" onClick={downloadUpdate}>
        <Download size={18} /> {t('Download again')}
      </Button>
    </Sheet>
  );
  if (kind === 'required' && s.latest)
    return (
      // Above everything, except its own reinstall steps (an ordinary sheet).
      <div className={cn('fixed inset-0 grid place-items-center bg-bg/95 p-6', steps ? 'z-[45]' : 'z-[70]')} role="dialog" aria-label={t('Update required')}>
        <div className="glass-strong w-full max-w-sm rounded-[28px] p-6 text-center">
          <Sparkles size={28} className="mx-auto text-accent" />
          <h2 className="mt-3 text-xl font-bold">{t('Update required')}</h2>
          <p className="mt-2 text-sm text-ink-2">{t('Version {v} is needed to keep everything working. It only takes a moment.', { v: s.latest.version })}</p>
          {s.latest.notes && <p className="mt-2 text-xs text-ink-3">{s.latest.notes}</p>}
          <Button variant="primary" size="lg" block className="mt-5" onClick={update}>
            <Download size={18} /> {t('Download update')}
          </Button>
          <p className="mt-3 text-xs text-ink-3">
            {reinstall ? t('This time you uninstall the old app first, then install the new one.') : t('When it’s downloaded, tap it and choose Update.')}
          </p>
        </div>
        {stepsSheet}
      </div>
    );
  if (kind === 'available' && s.latest)
    return (
      <>
      {stepsSheet}
      <Banner>
        <Sparkles size={18} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{t('New version {v} is available', { v: s.latest.version })}</div>
          {s.latest.notes && <div className="truncate text-xs text-ink-3">{s.latest.notes}</div>}
        </div>
        <Button size="sm" variant="primary" onClick={update}>
          {t('Update')}
        </Button>
        <IconButton label={t('Later')} className="size-8" onClick={dismissUpdate}>
          <X size={16} />
        </IconButton>
      </Banner>
      </>
    );
  if (steps) return stepsSheet; // still showing the steps after the banner was dismissed
  if (s.webUpdated)
    return (
      <Banner>
        <RefreshCw size={18} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1 text-sm font-semibold">{t('The app was updated')}</div>
        <Button size="sm" variant="primary" onClick={() => window.location.reload()}>
          {t('Refresh')}
        </Button>
      </Banner>
    );
  return null;
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+3.9rem)] z-50 px-3 lg:ps-64">
      <div className="glass-strong pointer-events-auto mx-auto flex max-w-lg items-center gap-2.5 rounded-2xl border-accent/40 py-2.5 ps-3.5 pe-2 shadow-lg" role="status">
        {children}
      </div>
    </div>
  );
}
