/** The two of you, with your names and colours (Mustafa blue, Bana lavender, on both phones). */
import { useSession } from '@/features/auth/session';
import { useProfile } from '@/hooks/useProfile';
import { t } from './i18n';
import { usePartnerStore } from './partner';

export const BLUE = '#6fa8ff';
export const LAVENDER = '#b9a4ff';

export interface Person {
  id: string;
  name: string;
  color: string;
}

export function usePeople(): {
  me: Person | null;
  partner: Person | null;
  who: (id?: string) => Person | null;
} {
  const user = useSession((s) => s.user);
  const partnerRow = usePartnerStore((s) => s.partner);
  const myName = useProfile().data?.display_name?.trim() || t('Me');
  // If the names say your partner is Mustafa, they're blue; otherwise you are.
  const partnerIsMustafa =
    (/^mustafa/i.test(partnerRow?.name ?? '') || /^bana/i.test(myName)) && !/^mustafa/i.test(myName);
  const me: Person | null = user
    ? { id: user.id, name: myName, color: partnerIsMustafa ? LAVENDER : BLUE }
    : null;
  const partner: Person | null = partnerRow
    ? {
        id: partnerRow.id,
        name: partnerRow.name,
        color: partnerIsMustafa ? BLUE : LAVENDER,
      }
    : null;
  const who = (id?: string) =>
    !id ? null : id === me?.id ? me : id === partner?.id ? partner : null;
  return { me, partner, who };
}
