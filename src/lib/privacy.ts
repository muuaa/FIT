/**
 * Quick hide: one tap hides everything about your partner on this phone (their name, their data,
 * the Us tab, shared things, their calendar). Showing it again needs your 4-digit PIN.
 * Kept per account on this phone: if the other person signs in here, it's theirs, not yours.
 * It changes nothing for your partner or in your account.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { usePartnerStore, viewMe, type Partner } from './partner';
import { queryClient } from './queryClient';

// Whose Quick hide is loaded (the signed-in account on this phone).
let owner: string | null = null;
const SETTINGS_KEY = () => `fit.privacy.${owner}`;
const HIDDEN_KEY = () => `fit.privacy.hidden.${owner}`;

export interface PrivacySettings {
  /** SHA-256 of the PIN (with a salt). Empty = Quick hide is off. */
  pinHash: string;
  salt: string;
  /** Every time the app opens, start hidden. */
  startHidden: boolean;
  /** Hide when the phone is put face down. */
  faceDown: boolean;
}

function load(): PrivacySettings | null {
  if (!owner) return null;
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY()) ?? 'null') as PrivacySettings | null;
    return v?.pinHash ? v : null;
  } catch {
    return null;
  }
}
function save(v: PrivacySettings | null) {
  if (!owner) return;
  try {
    if (v) localStorage.setItem(SETTINGS_KEY(), JSON.stringify(v));
    else localStorage.removeItem(SETTINGS_KEY());
  } catch {
    /* fine */
  }
}
function savedHidden(): boolean {
  if (!owner) return false;
  try {
    return localStorage.getItem(HIDDEN_KEY()) === '1';
  } catch {
    return false;
  }
}

interface PrivacyState {
  settings: PrivacySettings | null;
  hidden: boolean;
  /** Asking for the PIN to show everything again. */
  asking: boolean;
}

export const usePrivacy = create<PrivacyState>()(() => ({ settings: null, hidden: false, asking: false }));

// While hidden, the partner is kept aside so nothing on any screen can show them.
let stashed: Partner | null = null;
function applyHidden() {
  const hidden = usePrivacy.getState().hidden;
  const p = usePartnerStore.getState();
  if (hidden) {
    if (p.viewing) viewMe();
    if (p.partner) {
      stashed = p.partner;
      usePartnerStore.setState({ partner: null });
    }
  } else if (stashed && !p.partner) {
    usePartnerStore.setState({ partner: stashed });
    stashed = null;
  }
}
// Whenever the partner is (re)loaded while hidden, put them aside again.
usePartnerStore.subscribe((s) => {
  if (usePrivacy.getState().hidden && s.partner) applyHidden();
});
let wasHidden = false;
usePrivacy.subscribe((s) => {
  applyHidden();
  if (s.hidden !== wasHidden) {
    wasHidden = s.hidden;
    // Screens built from shared money re-read it (with or without your partner's spending).
    void queryClient.invalidateQueries({ queryKey: ['t', 'expenses'] });
  }
});

/**
 * Load the Quick hide of the account now signed in on this phone (null = signed out). Call before
 * the partner is looked up, so nothing shows even for a moment.
 */
export function loadPrivacy(uid: string | null): void {
  owner = uid;
  stashed = null;
  const settings = load();
  usePrivacy.setState({ settings, hidden: Boolean(settings) && (savedHidden() || Boolean(settings?.startHidden)), asking: false });
}

async function hash(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function enablePrivacy(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  const prev = usePrivacy.getState().settings;
  const settings: PrivacySettings = { pinHash: await hash(pin, salt), salt, startHidden: prev?.startHidden ?? false, faceDown: prev?.faceDown ?? false };
  save(settings);
  usePrivacy.setState({ settings });
}

export function updatePrivacy(patch: Partial<Pick<PrivacySettings, 'startHidden' | 'faceDown'>>): void {
  const s = usePrivacy.getState().settings;
  if (!s) return;
  const next = { ...s, ...patch };
  save(next);
  usePrivacy.setState({ settings: next });
}

export async function checkPin(pin: string): Promise<boolean> {
  const s = usePrivacy.getState().settings;
  return Boolean(s && (await hash(pin, s.salt)) === s.pinHash);
}

/** Turn Quick hide off completely (after the PIN was checked). */
export function disablePrivacy(): void {
  save(null);
  setHidden(false);
  usePrivacy.setState({ settings: null });
}

export function setHidden(hidden: boolean): void {
  try {
    if (owner && hidden) localStorage.setItem(HIDDEN_KEY(), '1');
    else if (owner) localStorage.removeItem(HIDDEN_KEY());
  } catch {
    /* fine */
  }
  usePrivacy.setState({ hidden, asking: false });
}

export const hideNow = () => {
  if (usePrivacy.getState().settings) setHidden(true);
};
export const askToShow = () => usePrivacy.setState({ asking: true });

/** Hide when the phone is turned face down, and (if "start hidden" is on) whenever you leave the app. */
export function useAutoHide(): void {
  const on = usePrivacy((s) => Boolean(s.settings?.faceDown) && !s.hidden);
  const onLeave = usePrivacy((s) => Boolean(s.settings?.startHidden) && !s.hidden);
  useEffect(() => {
    if (!onLeave) return;
    const leave = () => document.visibilityState === 'hidden' && hideNow();
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, [onLeave]);
  useEffect(() => {
    if (!on) return;
    let since = 0;
    const onTilt = (e: DeviceOrientationEvent) => {
      const beta = e.beta ?? 0;
      const down = Math.abs(beta) > 150;
      if (!down) since = 0;
      else if (!since) since = Date.now();
      else if (Date.now() - since > 700) hideNow();
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, [on]);
}
