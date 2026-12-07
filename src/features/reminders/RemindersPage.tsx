import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, HeartHandshake, MapPin, Moon, Plus, Send, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { usePartnerStore } from '@/lib/partner';
import { useEffect, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/States';
import { Toggle } from '@/components/ui/Toggle';
import { WeekdayPicker } from '@/components/ui/WeekdayPicker';

import { t } from '@/lib/i18n';
import { canOpenNotificationSettings, disablePush, enablePush, openNotificationSettings, pushStatus, refreshPush, sendTestPush, type PushStatus } from '@/lib/push';
import { cloudEnabled, supabase } from '@/lib/supabase';
import { toast } from '@/stores/toastStore';

type Kind = 'water' | 'supplements' | 'weighin' | 'workout' | 'journal' | 'bedtime' | 'habits' | 'review' | 'custom' | IslamKind;
type IslamKind = 'prayer' | 'azkar' | 'friday';

interface Reminder {
  id: string;
  kind: Kind;
  title: string;
  times: string[];
  days: number[];
  enabled: boolean;
  smart: boolean;
  tz: string;
  opts?: Record<string, unknown> | null;
}

const PRESETS: { kind: Exclude<Kind, 'custom' | IslamKind>; emoji: string; label: string; times: string[]; days?: number[]; smart: string | null }[] = [
  { kind: 'water', emoji: '💧', label: 'Drink water', times: ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00'], smart: 'Stop once you hit your water goal' },
  { kind: 'supplements', emoji: '💊', label: 'Supplements', times: ['09:00'], smart: 'Skip once all are ticked' },
  { kind: 'weighin', emoji: '⚖️', label: 'Morning weigh-in', times: ['08:00'], smart: 'Skip if you already weighed in' },
  { kind: 'workout', emoji: '🏋️', label: 'Workout', times: ['17:00'], smart: 'Skip if you already trained today' },
  { kind: 'habits', emoji: '🎯', label: 'Habits', times: ['20:00'], smart: 'Skip when all habits are done' },
  { kind: 'journal', emoji: '📓', label: 'Journal', times: ['21:30'], smart: 'Skip if you already wrote today' },
  { kind: 'bedtime', emoji: '😴', label: 'Bedtime', times: ['22:30'], smart: null },
  { kind: 'review', emoji: '🔄', label: 'Weekly review', times: ['20:00'], days: [5], smart: 'Skip once you’ve written it' },
];

const KEY = ['reminders'];
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function db() {
  if (!supabase) throw new Error(t('Sign in to use reminders.'));
  return supabase;
}

async function fetchReminders(): Promise<Reminder[]> {
  const { data, error } = await db().from('reminders').select('id,kind,title,times,days,enabled,smart,tz,opts').order('created_at');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Reminder[];
  // Keep reminders on the phone's current time zone (e.g. after travelling).
  const zone = tz();
  if (rows.some((r) => r.tz !== zone)) await db().from('reminders').update({ tz: zone }).neq('tz', zone);
  return rows;
}

function useReminders() {
  return useQuery({ queryKey: KEY, queryFn: fetchReminders, enabled: cloudEnabled, staleTime: 0, retry: 1 });
}

function useSave() {
  const qc = useQueryClient();
  return async (patch: Partial<Reminder> & { kind: Kind; title?: string }, id?: string) => {
    const row = { ...patch, tz: tz(), updated_at: new Date().toISOString() };
    qc.setQueryData<Reminder[]>(KEY, (list = []) =>
      id ? list.map((r) => (r.id === id ? { ...r, ...patch } : r)) : list,
    );
    const q = id
      ? db().from('reminders').update(row).eq('id', id)
      : db().from('reminders').upsert({ title: '', ...row }, { onConflict: 'user_id,kind,title' });
    const { error } = await q;
    if (error) toast.error(error.message);
    await qc.invalidateQueries({ queryKey: KEY });
  };
}

export function Times({ times, onChange, accent }: { times: string[]; onChange: (t: string[]) => void; accent: string }) {
  const [adding, setAdding] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {[...times].sort().map((tm) => (
        <span key={tm} className="tabular flex h-8 items-center gap-1 rounded-full ps-3 pe-1 text-sm font-semibold" style={{ background: `color-mix(in oklab, ${accent} 18%, transparent)` }}>
          {tm}
          <button
            type="button"
            aria-label={t('Remove {time}', { time: tm })}
            disabled={times.length === 1}
            onClick={() => onChange(times.filter((x) => x !== tm))}
            className="grid size-6 place-items-center rounded-full text-ink-2 disabled:opacity-30"
          >
            <X size={13} />
          </button>
        </span>
      ))}
      <label className="flex h-8 items-center gap-1 rounded-full bg-surface-3 px-2 text-sm text-ink-2">
        <Plus size={14} />
        <input
          type="time"
          aria-label={t('Add a time')}
          value={adding}
          onChange={(e) => {
            const v = e.target.value;
            setAdding('');
            if (v && !times.includes(v)) onChange([...times, v].sort());
          }}
          className="w-[5.5rem] bg-transparent text-ink outline-none"
        />
      </label>
    </div>
  );
}

function PresetRow({ preset, row }: { preset: (typeof PRESETS)[number]; row: Reminder | undefined }) {
  const save = useSave();
  const on = Boolean(row?.enabled);
  const accent = 'var(--color-life)';
  return (
    <li className="rounded-2xl bg-surface-2 p-3">
      <div className="flex items-center gap-3">
        <span className="text-2xl">{preset.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{t(preset.label)}</div>
          {!on && <div className="tabular truncate text-xs text-ink-3">{(row?.times ?? preset.times).join(' · ')}</div>}
        </div>
        <Toggle
          checked={on}
          label={t(preset.label)}
          accent={accent}
          onChange={(v) =>
            row ? void save({ kind: preset.kind, enabled: v }, row.id) : void save({ kind: preset.kind, title: '', times: preset.times, days: preset.days ?? [], enabled: true, smart: true })
          }
        />
      </div>
      {on && row && (
        <div className="mt-3 space-y-3 border-t border-line/60 pt-3">
          <Times times={row.times} accent={accent} onChange={(times) => void save({ kind: row.kind, times }, row.id)} />
          {preset.kind === 'workout' && !row.days.length ? (
            <p className="text-xs text-ink-3">
              {t('On your training days (Thu, Fri, Sat, Mon, Tue).')}{' '}
              <button type="button" className="font-semibold text-life" onClick={() => void save({ kind: row.kind, days: [4, 5, 6, 1, 2] }, row.id)}>
                {t('Change days')}
              </button>
            </p>
          ) : (
            <WeekdayPicker value={row.days} accent={accent} onChange={(days) => void save({ kind: row.kind, days }, row.id)} />
          )}
          {preset.smart && (
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink-2">{t(preset.smart)}</span>
              <Toggle checked={row.smart} label={t(preset.smart)} accent={accent} onChange={(smart) => void save({ kind: row.kind, smart }, row.id)} />
            </label>
          )}
        </div>
      )}
    </li>
  );
}

function CustomReminders({ rows }: { rows: Reminder[] }) {
  const save = useSave();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const add = () => {
    if (!title.trim()) return;
    if (rows.some((r) => r.title.toLowerCase() === title.trim().toLowerCase())) {
      toast.error(t('You already have a reminder with that name.'));
      return;
    }
    void save({ kind: 'custom', title: title.trim().slice(0, 80), times: [time], days: [], enabled: true, smart: false });
    setTitle('');
  };
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="rounded-2xl bg-surface-2 p-3">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-xl">🔔</span>
            <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
            <Toggle checked={r.enabled} label={r.title} accent="var(--color-life)" onChange={(v) => void save({ kind: 'custom', enabled: v }, r.id)} />
            <IconButton
              label={t('Delete')}
              className="size-9"
              onClick={async () => {
                await db().from('reminders').delete().eq('id', r.id);
                void qc.invalidateQueries({ queryKey: KEY });
              }}
            >
              <Trash2 size={15} />
            </IconButton>
          </div>
          {r.enabled && (
            <div className="space-y-3">
              <Times times={r.times} accent="var(--color-life)" onChange={(times) => void save({ kind: 'custom', times }, r.id)} />
              <WeekdayPicker value={r.days} accent="var(--color-life)" onChange={(days) => void save({ kind: 'custom', days }, r.id)} />
            </div>
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <Field label={t('New reminder')} className="min-w-0 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Stretch for 10 minutes')} maxLength={80} />
        <Field label={t('Time')} type="time" className="w-28" value={time} onChange={(e) => setTime(e.target.value || '09:00')} />
      </div>
      <Button block variant="secondary" disabled={!title.trim()} onClick={add}>
        <Plus size={16} /> {t('Add reminder')}
      </Button>
    </div>
  );
}

function DeviceCard() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void pushStatus().then(setStatus);
    // Coming back from the phone's settings: check again, and switch on if they were just allowed.
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      void refreshPush()
        .catch(() => undefined)
        .then(pushStatus)
        .then(setStatus);
    };
    document.addEventListener('visibilitychange', onBack);
    // The Android app tells the page when you come back to it (e.g. from its notification settings).
    const onApp = () => void refreshPush().catch(() => undefined).then(pushStatus).then(setStatus);
    window.addEventListener('btresume', onApp);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('btresume', onApp);
    };
  }, []);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Something went wrong'));
    } finally {
      setStatus(await pushStatus());
      setBusy(false);
    }
  };
  const Icon = status === 'on' ? BellRing : status === 'blocked' || status === 'unsupported' ? BellOff : Bell;
  return (
    <Card title={t('Notifications on this phone')} icon={Icon} accent={status === 'on' ? 'var(--color-fuel)' : 'var(--color-life)'}>
      {status === null ? (
        <Spinner />
      ) : status === 'on' ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-2">{t('On. Reminders you switch on below will pop up on this phone, even when the app is closed.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const n = await sendTestPush();
                  toast.success(n ? t('Test sent. It should arrive in a few seconds.') : t('No phone is set up to receive it yet.'));
                })
              }
            >
              <Send size={16} /> {t('Send a test')}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void run(disablePush)}>
              {t('Turn off here')}
            </Button>
          </div>
        </div>
      ) : status === 'needs-install' ? (
        <p className="text-sm text-ink-2">
          {t('On iPhone and iPad, notifications only work in the installed app. Add Better to your Home Screen (Settings → Install on your phone), open it from there, then come back here.')}
        </p>
      ) : status === 'blocked' ? (
        canOpenNotificationSettings() ? (
          <div className="space-y-3">
            <p className="text-sm text-ink-2">{t('Notifications are switched off for this app on this phone. Tap below, turn on “Allow notifications”, then come back here.')}</p>
            <Button variant="primary" accent="var(--color-life)" block onClick={openNotificationSettings}>
              <Bell size={16} /> {t('Open notification settings')}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-ink-2">
            {t('Notifications are blocked for this app. Allow them in your phone’s settings (Settings → Apps → Better → Notifications), then come back here.')}
          </p>
        )
      ) : status === 'unsupported' ? (
        <p className="text-sm text-ink-2">{t('This browser can’t show notifications. On iPhone, use the app installed from Safari; on Android, use Chrome.')}</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-ink-2">{t('Allow notifications so reminders can reach you when the app is closed.')}</p>
          <Button variant="primary" accent="var(--color-life)" size="lg" block disabled={busy} onClick={() => void run(enablePush)}>
            <Bell size={18} /> {t('Turn on notifications')}
          </Button>
        </div>
      )}
    </Card>
  );
}

const PRAYERS = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'dhuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
] as const;
const ISLAM: { kind: IslamKind; emoji: string; label: string; hint: string; opts: Record<string, unknown> }[] = [
  { kind: 'prayer', emoji: '🕌', label: 'Prayer times', hint: 'At each prayer time, from your city.', opts: { prayers: PRAYERS.map((p) => p.key), before: 0 } },
  { kind: 'azkar', emoji: '📿', label: 'Azkar', hint: 'Morning after Fajr, evening after Asr.', opts: { morning: true, evening: true, sleep: '' } },
  { kind: 'friday', emoji: '🕋', label: 'Friday', hint: 'Jumu’ah, Surah Al-Kahf and the last hour.', opts: { jumuah: true, kahf: '10:00', dua: true } },
];
const ISLAM_ACCENT = 'var(--color-islam)';

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors ${on ? 'text-ink' : 'bg-surface-3 text-ink-3'}`}
      style={on ? { background: `color-mix(in oklab, ${ISLAM_ACCENT} 24%, transparent)` } : undefined}
    >
      {label}
    </button>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-9 items-center justify-between gap-3">
      <span className="text-sm text-ink-2">{label}</span>
      {children}
    </label>
  );
}

function TimeInput({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  return (
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="tabular h-9 w-[7.5rem] rounded-xl bg-surface-3 px-2 text-sm text-ink outline-none"
    />
  );
}

function IslamRow({ def, row }: { def: (typeof ISLAM)[number]; row: Reminder | undefined }) {
  const save = useSave();
  const on = Boolean(row?.enabled);
  const o = { ...def.opts, ...(row?.opts ?? {}) };
  const set = (patch: Record<string, unknown>) => row && void save({ kind: def.kind, opts: { ...o, ...patch } }, row.id);
  const prayers = Array.isArray(o.prayers) ? (o.prayers as string[]) : PRAYERS.map((p) => p.key as string);
  return (
    <li className="rounded-2xl bg-surface-2 p-3">
      <div className="flex items-center gap-3">
        <span className="text-2xl">{def.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{t(def.label)}</div>
          <div className="text-xs text-ink-3">{t(def.hint)}</div>
        </div>
        <Toggle
          checked={on}
          label={t(def.label)}
          accent={ISLAM_ACCENT}
          onChange={(v) =>
            row
              ? void save({ kind: def.kind, enabled: v }, row.id)
              : void save({ kind: def.kind, title: '', times: [], days: [], enabled: true, smart: true, opts: def.opts })
          }
        />
      </div>
      {on && row && (
        <div className="mt-3 space-y-2.5 border-t border-line/60 pt-3">
          {def.kind === 'prayer' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {PRAYERS.map((p) => (
                  <Chip
                    key={p.key}
                    on={prayers.includes(p.key)}
                    label={t(p.label)}
                    onClick={() => {
                      const next = prayers.includes(p.key) ? prayers.filter((k) => k !== p.key) : [...prayers, p.key];
                      if (next.length) set({ prayers: PRAYERS.map((x) => x.key as string).filter((k) => next.includes(k)) });
                    }}
                  />
                ))}
              </div>
              <Line label={t('Remind me')}>
                <select
                  aria-label={t('Remind me')}
                  value={Number(o.before) || 0}
                  onChange={(e) => set({ before: Number(e.target.value) })}
                  className="h-9 rounded-xl bg-surface-3 px-2 text-sm text-ink outline-none"
                >
                  <option value={0}>{t('At the time')}</option>
                  {[5, 10, 15, 20, 30].map((m) => (
                    <option key={m} value={m}>
                      {t('{n} min before', { n: m })}
                    </option>
                  ))}
                </select>
              </Line>
              <Line label={t('Skip prayers I’ve already ticked')}>
                <Toggle checked={row.smart} label={t('Skip prayers I’ve already ticked')} accent={ISLAM_ACCENT} onChange={(smart) => void save({ kind: def.kind, smart }, row.id)} />
              </Line>
            </>
          )}
          {def.kind === 'azkar' && (
            <>
              <Line label={t('Morning azkar · after Fajr')}>
                <Toggle checked={o.morning !== false} label={t('Morning azkar')} accent={ISLAM_ACCENT} onChange={(v) => set({ morning: v })} />
              </Line>
              <Line label={t('Evening azkar · after Asr')}>
                <Toggle checked={o.evening !== false} label={t('Evening azkar')} accent={ISLAM_ACCENT} onChange={(v) => set({ evening: v })} />
              </Line>
              <Line label={t('Before sleep')}>
                <div className="flex items-center gap-2">
                  {typeof o.sleep === 'string' && o.sleep ? (
                    <>
                      <TimeInput value={o.sleep} label={t('Before sleep')} onChange={(v) => set({ sleep: v })} />
                      <IconButton label={t('Remove')} className="size-9" onClick={() => set({ sleep: '' })}>
                        <X size={14} />
                      </IconButton>
                    </>
                  ) : (
                    <Toggle checked={false} label={t('Before sleep')} accent={ISLAM_ACCENT} onChange={() => set({ sleep: '22:30' })} />
                  )}
                </div>
              </Line>
              <Line label={t('Skip ones I’ve already read')}>
                <Toggle checked={row.smart} label={t('Skip ones I’ve already read')} accent={ISLAM_ACCENT} onChange={(smart) => void save({ kind: def.kind, smart }, row.id)} />
              </Line>
            </>
          )}
          {def.kind === 'friday' && (
            <>
              <Line label={t('Jumu’ah · 75 min before')}>
                <Toggle checked={o.jumuah !== false} label={t('Jumu’ah')} accent={ISLAM_ACCENT} onChange={(v) => set({ jumuah: v })} />
              </Line>
              <Line label={t('Surah Al-Kahf')}>
                <div className="flex items-center gap-2">
                  {o.kahf !== false && <TimeInput value={typeof o.kahf === 'string' && o.kahf ? o.kahf : '10:00'} label={t('Surah Al-Kahf')} onChange={(v) => v && set({ kahf: v })} />}
                  <Toggle checked={o.kahf !== false} label={t('Surah Al-Kahf')} accent={ISLAM_ACCENT} onChange={(v) => set({ kahf: v ? '10:00' : false })} />
                </div>
              </Line>
              <Line label={t('The last hour · before Maghrib')}>
                <Toggle checked={o.dua !== false} label={t('The last hour')} accent={ISLAM_ACCENT} onChange={(v) => set({ dua: v })} />
              </Line>
              <Line label={t('Skip ones I’ve already done')}>
                <Toggle checked={row.smart} label={t('Skip ones I’ve already done')} accent={ISLAM_ACCENT} onChange={(smart) => void save({ kind: def.kind, smart }, row.id)} />
              </Line>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function IslamReminders({ rows, loading }: { rows: Reminder[]; loading: boolean }) {
  const { data: profile } = useProfile();
  const place = profile?.prayer_place;
  return (
    <Card title={t('Prayer & azkar')} icon={Moon} accent={ISLAM_ACCENT}>
      {place ? (
        <p className="mb-3 flex items-center gap-1.5 text-xs text-ink-3">
          <MapPin size={12} /> {t('Times for {place}.', { place: place.name })}{' '}
          <Link to="/islam#prayer-settings" className="font-semibold text-islam">
            {t('Change')}
          </Link>
        </p>
      ) : (
        <div className="mb-3 rounded-2xl bg-surface-2 p-3 text-sm text-ink-2">
          {t('Set your city first so reminders follow the real prayer times.')}{' '}
          <Link to="/islam#prayer-settings" className="font-semibold text-islam">
            {t('Set city')}
          </Link>
        </div>
      )}
      {loading ? (
        <Spinner />
      ) : (
        <ul className="space-y-2">
          {ISLAM.map((d) => (
            <IslamRow key={d.kind} def={d} row={rows.find((r) => r.kind === d.kind)} />
          ))}
        </ul>
      )}
    </Card>
  );
}

const ACTIVITY_KINDS: { kind: string; emoji: string; label: string }[] = [
  { kind: 'workout', emoji: '🏋️', label: 'Finishes a workout' },
  { kind: 'habits', emoji: '🔥', label: 'Finishes all habits for the day' },
  { kind: 'event', emoji: '📅', label: 'Adds an event' },
  { kind: 'todo', emoji: '✅', label: 'Adds a shared to-do' },
  { kind: 'expense', emoji: '💸', label: 'Adds an expense' },
  { kind: 'bill', emoji: '🧾', label: 'Pays a bill' },
  { kind: 'goal', emoji: '🎯', label: 'Reaches a shared goal' },
  { kind: 'chore', emoji: '🧹', label: 'Does a chore' },
  { kind: 'list', emoji: '🛒', label: 'Adds to a shared list' },
  { kind: 'pic', emoji: '📸', label: 'Sends you a photo' },
];

function PartnerActivity() {
  const partner = usePartnerStore((s) => s.partner);
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const prefs = profile?.activity_prefs ?? {};
  return (
    <Card title={partner ? t('When {name}…', { name: partner.name }) : t('Partner activity')} icon={HeartHandshake} accent="var(--color-us)">
      <p className="mb-3 text-xs text-ink-3">{t('Get a notification when your partner does these. Switch off anything you don’t want.')}</p>
      <ul className="space-y-1.5">
        {ACTIVITY_KINDS.map((a) => (
          <li key={a.kind} className="flex items-center gap-3 rounded-2xl bg-white/[0.035] py-2.5 ps-3 pe-2">
            <span className="text-lg">{a.emoji}</span>
            <span className="min-w-0 flex-1 text-sm">{t(a.label)}</span>
            <Toggle
              checked={prefs[a.kind] !== false}
              label={t(a.label)}
              accent="var(--color-us)"
              onChange={(v) => update.mutate({ activity_prefs: { ...prefs, [a.kind]: v } })}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function RemindersPage() {
  const { data, isLoading, error } = useReminders();
  if (!cloudEnabled)
    return (
      <>
        <PageHeader title={t('Reminders')} back="/settings" />
        <p className="text-sm text-ink-3">{t('Sign in to use reminders.')}</p>
      </>
    );
  const rows = data ?? [];
  return (
    <>
      <PageHeader title={t('Reminders')} back="/settings" />
      <div className="space-y-3">
        <DeviceCard />
        <Card title={t('Reminders')} icon={Bell} accent="var(--color-life)">
          <p className="mb-3 text-xs text-ink-3">
            {t('Saved to your account, so they reach every phone where notifications are on. Times follow this phone’s time zone.')}
          </p>
          {isLoading ? (
            <Spinner />
          ) : error ? (
            <p className="text-sm text-danger">{error instanceof Error ? error.message : t('Could not load reminders')}</p>
          ) : (
            <ul className="space-y-2">
              {PRESETS.map((p) => (
                <PresetRow key={p.kind} preset={p} row={rows.find((r) => r.kind === p.kind)} />
              ))}
            </ul>
          )}
        </Card>
        <IslamReminders rows={rows} loading={isLoading} />
        <PartnerActivity />
        <Card title={t('Your own reminders')} icon={Plus} accent="var(--color-life)">
          <CustomReminders rows={rows.filter((r) => r.kind === 'custom')} />
        </Card>
      </div>
    </>
  );
}

/** Small summary for the Settings card. */
export function useRemindersSummary(): string {
  const { data } = useReminders();
  const n = data?.filter((r) => r.enabled).length ?? 0;
  return n ? t('{n} on', { n }) : t('Off');
}

