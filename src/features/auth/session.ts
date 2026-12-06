import { create } from 'zustand';
import { usePartnerStore, viewMe } from '@/lib/partner';
import { setNamespace } from '@/lib/localDb';
import { disablePush } from '@/lib/push';
import { loadPrivacy } from '@/lib/privacy';
import { supabase } from '@/lib/supabase';
import { stopSync, useSyncStore } from '@/lib/sync';
import { useRestStore, useWorkoutStore } from '@/stores/workoutStore';

export interface SessionUser {
  id: string;
  email: string;
}

export const useSession = create<{ user: SessionUser | null }>()(() => ({ user: null }));

/** Unsent changes on this device (only counts while signed in). */
export function pendingChanges(): number {
  return useSyncStore.getState().pending;
}

export async function signOut(): Promise<void> {
  viewMe();
  usePartnerStore.setState({ partner: null });
  // Stop this phone getting the account's reminders (while still signed in, so the delete is allowed).
  await disablePush().catch(() => undefined);
  stopSync();
  useWorkoutStore.getState().setActive(null);
  useRestStore.getState().stop();
  // Quick hide stays set up for this account on this phone; it just isn't loaded while signed out.
  loadPrivacy(null);
  setNamespace('signed-out');
  useSession.setState({ user: null });
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined);
}
