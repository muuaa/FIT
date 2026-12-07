/** What happens when you tap something that would change your partner's data while viewing it. */
import { setViewOnlyMessage, useToastStore } from '@/stores/toastStore';
import { t } from './i18n';
import { ViewOnlyError, viewOnlyMessage } from './localDb';
import { usePartnerStore, viewMe } from './partner';

let last = 0;

/** One calm note (not a stack of errors), with a way back to your own data. */
export function viewOnlyNotice(): void {
  const now = Date.now();
  if (now - last < 3000) return;
  last = now;
  const name = usePartnerStore.getState().partner?.name;
  useToastStore
    .getState()
    .push(name ? t('This is {name}’s data, so it’s view only.', { name }) : t('View only.'), 'info', { label: t('Back to me'), onClick: viewMe });
}

/** True (and the note shown) when an error is just "you can't change this while viewing". */
export function handledViewOnly(e: unknown): boolean {
  if (!(e instanceof ViewOnlyError)) return false;
  viewOnlyNotice();
  return true;
}

setViewOnlyMessage(viewOnlyMessage);
window.addEventListener('btviewonly', viewOnlyNotice);
