/**
 * In-app update notices:
 *  - a newer Android app (APK) is out: app-version.json on the website says which is latest, and
 *    the lowest version still allowed ("min"), below which updating is required;
 *  - the website part was updated while the app was open: refresh to use it.
 */
import { BACKGROUND } from './background';
import { useEffect } from 'react';
import { create } from 'zustand';
import { nativeAppVersion } from './push';

export const APK_URL = 'https://muuaa.github.io/Better.apk';
export const VERSION_URL = 'https://muuaa.github.io/app-version.json';
const DISMISS_KEY = 'fit.update.dismissed';

export interface LatestApp {
  version: string;
  code: number;
  /** Lowest app version that still works; older ones must update. */
  min?: number;
  notes?: string;
  /**
   * Apps below this version were signed with an older key, so Android won't install the new one over
   * them: they have to uninstall first, then install (a one-time reinstall).
   */
  reinstallBelow?: number;
}

interface UpdateState {
  installed: number;
  latest: LatestApp | null;
  /** The website part changed while the app was open. */
  webUpdated: boolean;
  dismissed: number;
}

export const useUpdates = create<UpdateState>()(() => ({
  installed: 0,
  latest: null,
  webUpdated: false,
  dismissed: (() => {
    try {
      return Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    } catch {
      return 0;
    }
  })(),
}));

/** What to show: nothing, an available update, or a required one. */
export function appUpdate(s: UpdateState): 'none' | 'available' | 'required' {
  if (!s.installed || !s.latest || s.latest.code <= s.installed) return 'none';
  if (s.latest.min && s.installed < s.latest.min) return 'required';
  return s.dismissed >= s.latest.code ? 'none' : 'available';
}

/** The new app can't install over this one: uninstall first, then install. */
export function needsReinstall(s: Pick<UpdateState, 'installed' | 'latest'>): boolean {
  return Boolean(s.installed && s.latest?.reinstallBelow && s.installed < s.latest.reinstallBelow);
}

export function dismissUpdate(): void {
  const code = useUpdates.getState().latest?.code ?? 0;
  try {
    localStorage.setItem(DISMISS_KEY, String(code));
  } catch {
    /* fine */
  }
  useUpdates.setState({ dismissed: code });
}

/** Download the new app (Android shows "Install" once it's downloaded). */
export function downloadUpdate(): void {
  const native = (window as { BTNative?: { openExternal?: (u: string) => void } }).BTNative;
  if (native?.openExternal) native.openExternal(APK_URL);
  else window.open(APK_URL, '_blank', 'noopener');
}

let lastCheck = 0;
async function check() {
  const installed = nativeAppVersion();
  if (!installed) return; // only the Android app has an installed version
  if (Date.now() - lastCheck < 30 * 60_000) return;
  try {
    const r = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const latest = (await r.json()) as LatestApp;
    if (typeof latest.code !== 'number') return;
    lastCheck = Date.now(); // only a check that worked waits half an hour; offline tries again on the next open
    useUpdates.setState({ installed, latest });
  } catch {
    /* offline: try again later */
  }
}

/** Check for a newer app when it opens and comes back; notice website updates too. */
export function useUpdateChecks(): void {
  useEffect(() => {
    if (BACKGROUND) return;
    const id = window.setTimeout(() => void check(), 3000);
    const onResume = () => {
      void check();
      void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => undefined);
    };
    const onVisible = () => document.visibilityState === 'visible' && onResume();
    window.addEventListener('btresume', onResume);
    document.addEventListener('visibilitychange', onVisible);
    // A new website version took over while the app was open.
    const hadController = Boolean(navigator.serviceWorker?.controller);
    const onController = () => {
      if (hadController) useUpdates.setState({ webUpdated: true });
    };
    navigator.serviceWorker?.addEventListener('controllerchange', onController);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('btresume', onResume);
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('controllerchange', onController);
    };
  }, []);
}
