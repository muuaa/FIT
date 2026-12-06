/** Settings: Quick hide (set a PIN, hide now, auto-hide options, turn off). */
import { EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { PinPad } from '@/components/PrivacyLock';
import { t } from '@/lib/i18n';
import { askToShow, checkPin, disablePrivacy, enablePrivacy, hideNow, updatePrivacy, usePrivacy } from '@/lib/privacy';
import { usePartnerStore } from '@/lib/partner';
import { toast } from '@/stores/toastStore';

type Step = { kind: 'new'; first?: string } | { kind: 'off' } | null;

export function PrivacyCard() {
  const { settings, hidden } = usePrivacy();
  const partner = usePartnerStore((s) => s.partner);
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState('');
  const who = partner?.name ?? t('your partner');
  const done = (pin: string) => {
    if (!step) return;
    if (step.kind === 'new') {
      if (!step.first) {
        setError('');
        setStep({ kind: 'new', first: pin });
        return;
      }
      if (step.first !== pin) {
        setError(t('The PINs didn’t match. Try again.'));
        setStep({ kind: 'new' });
        return;
      }
      void enablePrivacy(pin).then(() => {
        setStep(null);
        toast.success(t('Quick hide is on'));
      });
    } else {
      void checkPin(pin).then((ok) => {
        if (!ok) return setError(t('Wrong PIN'));
        disablePrivacy();
        setStep(null);
        toast.info(t('Quick hide is off'));
      });
    }
  };
  return (
    <Card title={t('Privacy')} icon={Lock} accent="var(--color-accent)">
      {!settings ? (
        <>
          <p className="text-sm text-ink-2">{t('Quick hide: one tap hides everything about {name} on this phone. Only your PIN shows it again.', { name: who })}</p>
          <Button variant="primary" block className="mt-3" onClick={() => (setError(''), setStep({ kind: 'new' }))}>
            {t('Set up Quick hide')}
          </Button>
        </>
      ) : hidden ? (
        <>
          <p className="text-sm text-ink-2">{t('Hidden. Hold any page title, or tap below, and enter your PIN to show everything.')}</p>
          <Button variant="primary" block className="mt-3" onClick={askToShow}>
            {t('Show everything')}
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          <Button variant="primary" block onClick={hideNow}>
            <EyeOff size={16} /> {t('Hide now')}
          </Button>
          <p className="text-xs text-ink-3">{t('Or tap the eye at the top of any page. To show again: hold the page title and enter your PIN.')}</p>
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.035] px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">{t('Hide whenever I leave the app')}</span>
              <span className="block text-xs text-ink-3">{t('It always opens hidden.')}</span>
            </span>
            <Toggle checked={settings.startHidden} onChange={(v) => updatePrivacy({ startHidden: v })} label={t('Hide whenever I leave the app')} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.035] px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">{t('Hide when the phone is face down')}</span>
              <span className="block text-xs text-ink-3">{t('Put the phone down on its screen to hide.')}</span>
            </span>
            <Toggle checked={settings.faceDown} onChange={(v) => updatePrivacy({ faceDown: v })} label={t('Hide when the phone is face down')} />
          </label>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => (setError(''), setStep({ kind: 'new' }))}>
              {t('Change PIN')}
            </Button>
            <Button variant="ghost" className="flex-1" onClick={() => (setError(''), setStep({ kind: 'off' }))}>
              {t('Turn off')}
            </Button>
          </div>
        </div>
      )}
      <Sheet
        open={step !== null}
        onClose={() => setStep(null)}
        title={step?.kind === 'off' ? t('Enter your PIN') : step && 'first' in step && step.first ? t('Enter it again') : t('Choose a 4-digit PIN')}
      >
        <PinPad onDone={done} />
        <p className="mt-3 h-5 text-center text-sm text-danger">{error}</p>
      </Sheet>
    </Card>
  );
}
