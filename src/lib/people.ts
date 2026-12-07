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
  const self = usePartnerStore((s) => s.self);
  const viewing = usePartnerStore((s) => s.viewing);
  const profileName = useProfile().data?.display_name?.trim();
  // While viewing your partner, the profile on screen is theirs: your own name is kept in the store.
  const myName = (viewing ? self?.name : profileName) || t('Me');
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

/** How to call yourself in a label: "Me" (or "You"), or your real name while viewing your partner's data. */
export function useMeLabel(word: 'Me' | 'You' = 'Me'): string {
  const viewing = usePartnerStore((s) => s.viewing);
  const self = usePartnerStore((s) => s.self);
  return viewing ? self?.name || t(word) : t(word);
}

/** The name of the person whose data is on screen when it isn't you (viewing your partner), else null. */
export function useViewedName(): string | null {
  const viewing = usePartnerStore((s) => s.viewing);
  const partner = usePartnerStore((s) => s.partner);
  return viewing ? partner?.name || t('Partner') : null;
}

/** Same as useViewedName, read once (pages remount when the view changes, so this stays right). */
export function viewedName(): string | null {
  const s = usePartnerStore.getState();
  return s.viewing ? s.partner?.name || t('Partner') : null;
}

/** "Your {thing}" for your own data, "{name}’s {thing}" when viewing your partner. */
export function whose(yours: string, theirs: string): string {
  const n = viewedName();
  return n ? t(theirs, { name: n }) : t(yours);
}
