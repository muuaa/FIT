/** Quick hide: the PIN pad that shows everything again, and the header's Hide button. */
import { EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { t } from '@/lib/i18n';
import { checkPin, disablePrivacy, hideNow, setHidden, usePrivacy } from '@/lib/privacy';
import { Field } from '@/components/ui/Field';
import { useSession } from '@/features/auth/session';
import { supabase } from '@/lib/supabase';
import { toast } from '@/stores/toastStore';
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

/** Asks for the PIN to show everything again (or the account password, if the PIN is forgotten). */
export function UnhideSheet() {
  const asking = usePrivacy((s) => s.asking);
  const email = useSession((s) => s.user?.email ?? '');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState('');
  const close = () => {
    setWrong(false);
    setForgot(false);
    setPassword('');
    usePrivacy.setState({ asking: false });
  };
  // Forgot the PIN: the account password proves it's you, and turns Quick hide off.
  const withPassword = async () => {
    if (!supabase || !email || !password) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setWrong(true);
    disablePrivacy();
    close();
    toast.info(t('Quick hide is off. Set a new PIN in Settings → Privacy.'));
  };
  if (forgot)
    return (
      <Sheet
        open={asking}
        onClose={close}
        title={t('Forgot PIN')}
        footer={
          <Button variant="primary" size="lg" block disabled={busy || !password} onClick={() => void withPassword()}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : t('Continue')}
          </Button>
        }
      >
        <p className="mb-3 text-sm text-ink-2">{t('Enter your account password ({email}). This shows everything and turns Quick hide off.', { email })}</p>
        <Field label={t('Password')} type="password" autoComplete="current-password" value={password} onChange={(e) => (setWrong(false), setPassword(e.target.value))} />
        <p className={cn('mt-3 h-5 text-center text-sm', wrong ? 'text-danger' : 'text-transparent')}>{t('Wrong password')}</p>
      </Sheet>
    );
  return (
    <Sheet open={asking} onClose={close} title={t('Enter PIN')}>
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
      <button type="button" onClick={() => (setWrong(false), setForgot(true))} className="press mx-auto mt-1 block text-sm text-ink-3 underline underline-offset-4">
        {t('Forgot PIN?')}
      </button>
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
