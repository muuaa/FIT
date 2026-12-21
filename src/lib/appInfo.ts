/**
 * Which version of the app each of you is running. Each phone saves the website build it runs (and the
 * Android app version) on its profile; the other compares that with the newest build on the site.
 */
import { getProfile, isViewingPartner, setProfile } from './localDb';
import { nativeAppVersion } from './push';
import { RELEASES } from './releases';

export const BUILD: string = import.meta.env.VITE_BUILD ?? '';

/** Save the build this phone runs (after syncing, so an older local profile doesn't overwrite newer settings). */
export function reportVersion(): void {
  if (!BUILD || isViewingPartner()) return;
  const code = nativeAppVersion() || undefined;
  const news = RELEASES[0]?.id;
  const p = getProfile();
  if (p.app_build === BUILD && p.app_code === code && p.app_news === news) return;
  // Never step back: an old copy of the app (another tab, another phone) shouldn't hide a newer one.
  if (p.app_build && p.app_build > BUILD && (p.app_code ?? 0) >= (code ?? 0)) return;
  setProfile({ app_build: BUILD, ...(code ? { app_code: code } : {}), ...(news ? { app_news: news } : {}) });
}

/** The newest website build on the site, or null offline. */
export async function latestBuild(): Promise<string | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}build.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return ((await r.json()) as { build?: string }).build ?? null;
  } catch {
    return null;
  }
}
