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
const read = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (id: string) => {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* fine */
  }
};

/**
 * Releases this phone hasn't been shown yet. A new install has none (it starts at the latest); a phone
 * that already had the app before this pop-up existed gets the latest one.
 */
function unseen(hadApp: boolean): Release[] {
  const latest = RELEASES[0]?.id;
  if (!latest) return [];
  const seen = read();
  if (!seen) {
    write(latest);
    return hadApp ? [RELEASES[0]] : [];
  }
  return RELEASES.filter((r) => r.id > seen).slice(0, 3);
}

const useNews = create<{ open: Release[] | null }>()(() => ({ open: null }));

/** Show what's new again (Settings). */
export function showWhatsNew(): void {
  useNews.setState({ open: RELEASES.slice(0, 3) });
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
      if (u.length) useNews.setState({ open: u });
      return true;
    };
    if (check()) return;
    const id = window.setInterval(() => check() && window.clearInterval(id), 1500);
    return () => window.clearInterval(id);
  }, []);
  if (!open) return null;
  const close = () => {
    write(RELEASES[0].id);
    useNews.setState({ open: null });
  };
  return (
    <Sheet
      open
      onClose={close}
      title={t('What’s new')}
      footer={
        <Button variant="primary" block onClick={close}>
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
