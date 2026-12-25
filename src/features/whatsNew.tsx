/**
 * "What's new": after an update, a pop-up says what changed, once, on each phone.
 * Add a release at the TOP of RELEASES (src/lib/releases.ts) with every update (newest first). A new install doesn't get
 * the history: it starts from the latest one. Settings → "What's new" shows them again any time.
 */
import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { BACKGROUND } from '@/lib/background';
import { t } from '@/lib/i18n';
import { nativeAppVersion } from '@/lib/push';
import { hasSyncedBefore } from '@/lib/sync';
import { getMeta } from '@/lib/localDb';
import { RELEASES, type Release } from '@/lib/releases';

export { RELEASES, type Release };

const KEY = 'fit.news.seen';
/** How many lines the newest one had when it was seen: if some were added since, it shows again. */
const LINES = 'fit.news.lines';
const read = (key = KEY): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const seeLatest = () => {
  try {
    localStorage.setItem(KEY, RELEASES[0].id);
    localStorage.setItem(LINES, String(RELEASES[0].items.length));
  } catch {
    /* fine */
  }
};

/**
 * Releases this phone hasn't been shown yet. A new install has none (it starts at the latest); a phone
 * that already had the app before this pop-up existed gets the latest one.
 */
function unseen(hadApp: boolean): Release[] {
  const latest = RELEASES[0];
  if (!latest) return [];
  const seen = read();
  if (!seen) {
    if (hadApp) return [latest]; // seen once it's closed
    seeLatest();
    return [];
  }
  if (seen === latest.id && latest.items.length > Number(read(LINES) ?? Infinity)) return [latest];
  return RELEASES.filter((r) => r.id > seen).slice(0, 3);
}

const useNews = create<{ open: Release[] | null; at: number }>()(() => ({ open: null, at: 0 }));
/** Closed sooner than this without "Got it", nobody read it: a tap or Back meant for the page underneath. */
const READ_MS = 1500;

/** Show what's new again (Settings). */
export function showWhatsNew(): void {
  useNews.setState({ open: RELEASES.slice(0, 3), at: Date.now() });
}

export function WhatsNew() {
  const open = useNews((s) => s.open);
  const [native] = useState(nativeAppVersion);
  useEffect(() => {
    if (BACKGROUND) return;
    // Had this phone used the app before (decided now, before this visit's first sync)?
    const hadApp = hasSyncedBefore() && Boolean(getMeta().welcomed);
    // Not over the first-run screen: wait until that's done.
    const check = () => {
      if (!getMeta().welcomed) return false;
      const u = unseen(hadApp);
      if (u.length) useNews.setState({ open: u, at: Date.now() });
      return true;
    };
    if (check()) return;
    const id = window.setInterval(() => check() && window.clearInterval(id), 1500);
    return () => window.clearInterval(id);
  }, []);
  if (!open) return null;
  const done = () => {
    seeLatest();
    useNews.setState({ open: null });
  };
  // A stray tap while the app is opening: it comes back the next time.
  const close = () => (Date.now() - useNews.getState().at < READ_MS ? useNews.setState({ open: null }) : done());
  return (
    <Sheet
      open
      onClose={close}
      title={t('What’s new')}
      footer={
        <Button variant="primary" block onClick={done}>
          {t('Got it')}
        </Button>
      }
    >
      <div className="space-y-5 pb-2">
        {open.map((r) => (
          <section key={r.id}>
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={16} className="shrink-0 text-accent" />
              <h3 className="text-[15px] font-semibold">{t(r.title)}</h3>
            </div>
            <ul className="space-y-2">
              {r.items.map((x) => (
                <li key={x} className="rounded-2xl bg-white/[0.035] px-3 py-2.5 text-sm leading-snug text-ink-2">
                  {t(x)}
                </li>
              ))}
            </ul>
            {r.apk && native > 0 && native < r.apk.code && (
              <p className="mt-2 rounded-2xl bg-mood/10 px-3 py-2 text-xs text-ink-2">
                {t('Some of this needs the app update {v}: install it from the update banner.', { v: r.apk.version })}
              </p>
            )}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
