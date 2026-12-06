/** Quick hide: the PIN pad that shows everything again, and the header's Hide button. */
import { EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { t } from '@/lib/i18n';
import { checkPin, hideNow, setHidden, usePrivacy } from '@/lib/privacy';
import { tick } from '@/lib/alerts';
import { cn } from '@/lib/cn';

export function PinPad({ onDone, busy }: { onDone: (pin: string) => void; busy?: boolean }) {
  const [pin, setPin] = useState('');
  const press = (d: string) => {
    tick();
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      onDone(next);
      window.setTimeout(() => setPin(''), 250);
    }
  };
  return (
    <div>
      <div className="mb-4 flex justify-center gap-3" aria-label={t('{n} of 4 digits', { n: pin.length })}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn('size-3.5 rounded-full', i < pin.length ? 'bg-ink' : 'bg-white/15')} />
        ))}
      </div>
      <div className="mx-auto grid max-w-[16rem] grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              disabled={busy}
              aria-label={k === '⌫' ? t('Delete') : k}
              onClick={() => (k === '⌫' ? setPin((p) => p.slice(0, -1)) : press(k))}
              className="press tabular grid h-14 place-items-center rounded-2xl bg-white/[0.06] text-xl font-semibold"
            >
              {k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/** Asks for the PIN to show everything again. */
export function UnhideSheet() {
  const asking = usePrivacy((s) => s.asking);
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={asking}
      onClose={() => {
        setWrong(false);
        usePrivacy.setState({ asking: false });
      }}
      title={t('Enter PIN')}
    >
      <PinPad
        busy={busy}
        onDone={(pin) => {
          setBusy(true);
          void checkPin(pin).then((ok) => {
            setBusy(false);
            if (ok) {
              setWrong(false);
              setHidden(false);
            } else setWrong(true);
          });
        }}
      />
      <p className={cn('mt-3 h-5 text-center text-sm', wrong ? 'text-danger' : 'text-transparent')}>{t('Wrong PIN')}</p>
      {busy && <Loader2 className="mx-auto animate-spin text-ink-3" size={16} />}
    </Sheet>
  );
}

/** Header button: hide now (only when Quick hide is set up and things are showing). */
export function HideButton() {
  const show = usePrivacy((s) => Boolean(s.settings) && !s.hidden);
  if (!show) return null;
  return (
    <button type="button" onClick={hideNow} aria-label={t('Hide')} className="press grid size-10 place-items-center rounded-full text-ink-2">
      <EyeOff size={20} />
    </button>
  );
}

export { Button };
