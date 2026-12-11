/** "Are we both on the latest app?" One line under the two of you on the Us page. */
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, RefreshCw } from 'lucide-react';
import { BUILD, latestBuild } from '@/lib/appInfo';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { nativeAppVersion } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { VERSION_URL, type LatestApp } from '@/lib/updates';
import type { Profile } from '@/types/db';

export function VersionStatus() {
  const partner = usePartnerStore((s) => s.partner);
  const q = useQuery({
    queryKey: ['versions', partner?.id],
    enabled: Boolean(partner && supabase && BUILD),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const [web, apk, prof] = await Promise.all([
        latestBuild(),
        fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' })
          .then((r) => (r.ok ? (r.json() as Promise<LatestApp>) : null))
          .catch(() => null),
        supabase!.from('records').select('data').eq('user_id', partner!.id).eq('tbl', 'profile').limit(1),
      ]);
      const p = (prof.data?.[0]?.data ?? {}) as Partial<Profile>;
      return { web, apk, theirBuild: p.app_build ?? null, theirCode: p.app_code ?? 0 };
    },
  });
  if (!partner || !q.data?.web) return null; // offline, or a preview without a published build
  const { web, apk, theirBuild, theirCode } = q.data;
  const lines: string[] = [];
  if (BUILD < web) lines.push(t('Your app is out of date: close it fully and open it again.'));
  const myCode = nativeAppVersion();
  if (myCode && apk && myCode < apk.code) lines.push(t('Install the new app version {v} from the update banner.', { v: apk.version }));
  if (!theirBuild || theirBuild < web) lines.push(t('{name}’s app is out of date: ask them to close it fully and open it again.', { name: partner.name }));
  if (theirCode && apk && theirCode < apk.code) lines.push(t('{name} needs to install the new app version {v}.', { name: partner.name, v: apk.version }));
  if (!lines.length)
    return (
      <p className="relative mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-3">
        <CircleCheck size={13} className="text-fuel" /> {t('You’re both on the latest version')}
      </p>
    );
  return (
    <ul className="relative mt-3 space-y-1.5 rounded-2xl bg-mood/10 p-3 text-xs text-ink-2">
      {lines.map((l) => (
        <li key={l} className="flex gap-2">
          <RefreshCw size={14} className="mt-0.5 shrink-0 text-mood" /> {l}
        </li>
      ))}
    </ul>
  );
}
