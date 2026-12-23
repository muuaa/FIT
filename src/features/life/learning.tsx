/** Learning tracker: languages, skills, books, courses and hobbies, for each of you or both, with progress. */
import { todayISO } from '@/lib/date';
import { GraduationCap, Link2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { ProgressBar } from '@/components/ui/Progress';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { useSelectedInView } from '@/hooks/useSelectedInView';
import { useTable, useTableActions } from '@/hooks/useTable';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { personId, uid } from '@/lib/localDb';
import { usePeople, type Person } from '@/lib/people';
import type { LearningItem, LearningStatus, LearningType } from '@/types/db';

const ACCENT = 'var(--color-todo)';

export const LEARNING_TYPES: { value: LearningType; label: string; emoji: string }[] = [
  { value: 'language', label: 'Languages', emoji: '🗣️' },
  { value: 'skill', label: 'Skills', emoji: '🛠️' },
  { value: 'book', label: 'Books', emoji: '📚' },
  { value: 'course', label: 'Courses', emoji: '🎓' },
  { value: 'hobby', label: 'Hobbies', emoji: '🎨' },
];

const STATUSES: { value: LearningStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'doing', label: 'In progress' },
  { value: 'paused', label: 'Paused' },
  { value: 'done', label: 'Done' },
];

type Mine = { status: LearningStatus; progress: number; started: string | null };

/** One person's own status and progress on an item. */
function progressOf(r: LearningItem, person: string): Mine {
  return r.people?.[person] ?? { status: r.status, progress: r.progress, started: r.started };
}
const isFor = (r: LearningItem, person: string) => r.learner === person || r.learner === 'both';

/** Your learning: items for you or for both of you, each with YOUR status and progress. */
function useMyLearning() {
  const { data: rows = [] } = useTable('learning');
  const me = personId();
  return rows.filter((r) => isFor(r, me)).map((r) => ({ ...r, ...progressOf(r, me), item: r }));
}

/** Life hub tile summary. */
export function useLearningSummary(): string {
  const rows = useMyLearning();
  const doing = rows.filter((r) => r.status === 'doing').length;
  return doing ? t('{n} in progress', { n: doing }) : t('{n} to learn', { n: rows.filter((r) => r.status !== 'done').length });
}

export function LearningPage() {
  const rows = useMyLearning();
  const { data: everything = [] } = useTable('learning');
  // Your partner (null while Quick hide is on): their progress on shared items, and their own list.
  const { partner } = usePeople();
  const [picked, setTabState] = useState<LearningType | null>(() => {
    try {
      const v = localStorage.getItem('fit.learning.tab') as LearningType | null;
      if (v && LEARNING_TYPES.some((x) => x.value === v)) return v;
    } catch {
      /* fine */
    }
    return null;
  });
  // Not picked one yet: open on the first with something in it.
  const tab = picked ?? LEARNING_TYPES.find((x) => rows.some((r) => r.type === x.value))?.value ?? 'language';
  const setTab = (v: LearningType) => {
    setTabState(v);
    try {
      localStorage.setItem('fit.learning.tab', v);
    } catch {
      /* fine */
    }
  };
  const tabsRow = useSelectedInView(tab);
  const [sheet, setSheet] = useState<{ item: LearningItem | null } | null>(null);
  const inTab = rows.filter((r) => r.type === tab).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const kind = LEARNING_TYPES.find((x) => x.value === tab)!;
  const order: LearningStatus[] = ['doing', 'planned', 'paused', 'done'];
  return (
    <>
      <PageHeader
        title={t('Learning')}
        back="/life"
        large
        subtitle={t('Languages, skills, books, courses and hobbies')}
        right={
          <IconButton label={t('Add')} onClick={() => setSheet({ item: null })}>
            <Plus size={22} />
          </IconButton>
        }
      />
      <div className="-mx-4 mb-3 overflow-x-auto px-4 [scrollbar-width:none]" role="tablist" ref={tabsRow}>
        <div className="flex w-max gap-1.5">
          {LEARNING_TYPES.map((x) => {
            const on = x.value === tab;
            const n = rows.filter((r) => r.type === x.value && r.status !== 'done').length;
            return (
              <button
                key={x.value}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(x.value)}
                className={cn('press flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm', on ? 'bg-todo/20 font-semibold text-ink ring-1 ring-todo/50' : 'bg-white/[0.05] text-ink-2')}
              >
                <span>{x.emoji}</span>
                {t(x.label)}
                {n > 0 && <span className="tabular text-xs text-ink-3">{n}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-3">
        {!inTab.length && (
          <Card title={`${kind.emoji} ${t(kind.label)}`} icon={GraduationCap} accent={ACCENT}>
            <p className="text-sm text-ink-2">{t('Nothing here yet.')}</p>
            <Button variant="primary" accent={ACCENT} block className="mt-3" onClick={() => setSheet({ item: null })}>
              <Plus size={16} /> {t('Add')}
            </Button>
          </Card>
        )}
        {order.map((st) => {
          const list = inTab.filter((r) => r.status === st);
          if (!list.length) return null;
          return (
            <Card key={st} title={`${t(STATUSES.find((s) => s.value === st)!.label)} · ${list.length}`} icon={GraduationCap} accent={ACCENT}>
              <ul className="space-y-1.5">
                {list.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => setSheet({ item: r })} className={cn('press w-full rounded-2xl bg-white/[0.04] px-3 py-2.5 text-start', st === 'done' && 'opacity-60')}>
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{r.title}</span>
                        {r.progress > 0 && <span className="tabular text-xs text-ink-3">{r.progress}%</span>}
                      </span>
                      {r.platform && <span className="mt-0.5 block truncate text-xs text-ink-3">{r.platform}</span>}
                      {partner && r.learner === 'both' && <PartnerProgress p={partner} {...progressOf(r.item, partner.id)} />}
                      {r.progress > 0 && st !== 'done' && <ProgressBar value={r.progress} max={100} accent={ACCENT} className="mt-2 h-1.5" />}
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      {partner && <TheirLearning p={partner} rows={everything.filter((x) => x.type === tab && x.learner === partner.id)} />}
      <LearningSheet open={sheet !== null} item={sheet?.item ?? null} type={tab} onClose={() => setSheet(null)} />
    </>
  );
}

function PartnerProgress({ p, status, progress }: { p: Person; status: LearningStatus; progress: number }) {
  return (
    <span className="mt-1.5 flex items-center gap-1.5 text-xs">
      <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
      <span className="font-semibold" style={{ color: p.color }}>
        {p.name}
      </span>
      <span className="text-ink-3">
        {t(STATUSES.find((x) => x.value === status)!.label)}
        {progress > 0 && status !== 'done' ? ` · ${progress}%` : ''}
      </span>
    </span>
  );
}

/** What your partner is learning on their own (read-only here: it's theirs). */
function TheirLearning({ p, rows }: { p: Person; rows: LearningItem[] }) {
  if (!rows.length) return null;
  return (
    <Card title={t('{name}’s own', { name: p.name })} icon={GraduationCap} accent={p.color} className="mt-3">
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const x = progressOf(r, p.id);
          return (
            <li key={r.id} className="rounded-2xl bg-white/[0.04] px-3 py-2.5">
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{r.title}</span>
                <span className="text-xs text-ink-3">{t(STATUSES.find((s) => s.value === x.status)!.label)}</span>
                {x.progress > 0 && <span className="tabular text-xs text-ink-3">{x.progress}%</span>}
              </span>
              {x.progress > 0 && x.status !== 'done' && <ProgressBar value={x.progress} max={100} accent={p.color} className="mt-2 h-1.5" />}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function LearningSheet({ open, item, type: defaultType, onClose }: { open: boolean; item: LearningItem | null; type: LearningType; onClose: () => void }) {
  const me = personId();
  const actions = useTableActions('learning');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<LearningType>('language');
  const [learner, setLearner] = useState('both');
  const [status, setStatus] = useState<LearningStatus>('planned');
  const [progress, setProgress] = useState(0);
  const [platform, setPlatform] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [seeded, setSeeded] = useState<string | null>(null);
  const key = open ? (item?.id ?? `new-${defaultType}`) : null;
  if (key !== seeded) {
    setSeeded(key);
    if (open) {
      setTitle(item?.title ?? '');
      setType(item?.type ?? defaultType);
      setLearner(item ? (item.learner === 'both' ? 'both' : me) : 'both');
      const orig = (item as (LearningItem & { item?: LearningItem }) | null)?.item ?? item;
      const mine = orig ? progressOf(orig, me) : null;
      setStatus(mine?.status ?? 'planned');
      setProgress(mine?.progress ?? 0);
      setPlatform(item?.platform ?? '');
      setLink(item?.link ?? '');
      setNote(item?.note ?? '');
    }
  }
  const whoOptions = [
    { value: me, label: t('Just me') },
    { value: 'both', label: t('Both of us') },
  ];
  const save = () => {
    if (!title.trim()) return;
    const st: LearningStatus = progress >= 100 ? 'done' : status === 'planned' && progress > 0 ? 'doing' : status;
    // The page hands over the item with YOUR progress merged in: work from the stored item.
    const orig = (item as (LearningItem & { item?: LearningItem }) | null)?.item ?? item;
    const before = orig ? progressOf(orig, me) : null;
    const mine: Mine = {
      status: st,
      progress: st === 'done' ? 100 : progress,
      started: before?.started ?? (st === 'doing' ? todayISO() : null),
    };
    // Keep the item's own fields as they were (they're the starting point for whoever hasn't started).
    const base = orig ?? { status: 'planned' as LearningStatus, progress: 0, started: null };
    actions.put({
      id: item?.id ?? uid(),
      title: title.trim().slice(0, 100),
      type,
      learner,
      status: base.status,
      progress: base.progress,
      started: base.started,
      people: { ...orig?.people, [me]: mine },
      platform: platform.trim().slice(0, 60),
      link: link.trim().slice(0, 500),
      note: note.trim(),
      created_at: item?.created_at ?? new Date().toISOString(),
    });
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? item.title : t('Add to learning')}
      footer={
        <div className="flex gap-2">
          {item && (
            <IconButton
              label={t('Delete')}
              className="size-12 bg-danger/12 text-danger"
              onClick={() => {
                actions.remove(item.id, t('Deleted “{title}”', { title: item.title }));
                onClose();
              }}
            >
              <Trash2 size={18} />
            </IconButton>
          )}
          <Button variant="primary" accent={ACCENT} size="lg" className="flex-1" disabled={!title.trim()} onClick={save}>
            {item ? t('Save') : t('Add')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label={t('What')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Spanish, Atomic Habits, IELTS')} maxLength={100} />
        <div className="flex flex-wrap gap-1.5">
          {LEARNING_TYPES.map((x) => (
            <button
              key={x.value}
              type="button"
              aria-pressed={type === x.value}
              onClick={() => setType(x.value)}
              className={cn('press h-9 rounded-full px-3 text-sm', type === x.value ? 'bg-todo/20 font-semibold text-ink ring-1 ring-todo/50' : 'bg-white/[0.05] text-ink-2')}
            >
              {x.emoji} {t(x.label)}
            </button>
          ))}
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">{t('Who')}</span>
          <Segmented value={learner} accent={ACCENT} onChange={setLearner} options={whoOptions} />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-3">{t('Status')}</span>
          <Segmented size="sm" value={status} accent={ACCENT} onChange={setStatus} options={STATUSES.map((s) => ({ value: s.value, label: t(s.label) }))} />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-ink-3">{t('Progress')}</span>
            <span className="tabular text-sm font-semibold">{progress}%</span>
          </div>
          <input type="range" min={0} max={100} step={5} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="h-2 w-full accent-[var(--color-todo)]" aria-label={t('Progress')} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('Where')} value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder={t('e.g. Duolingo')} />
          <Field label={t('Link')} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
        </div>
        {item?.link && (
          <a href={item.link} target="_blank" rel="noreferrer" className="press flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/[0.05] text-sm font-semibold">
            <Link2 size={15} /> {t('Open link')}
          </a>
        )}
        <Field label={t('Note')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional')} />
      </div>
    </Sheet>
  );
}

/** The Us tab's card: what you're learning, by kind, with what's in progress. */
export function LearningCard() {
  const { data: all = [] } = useTable('learning');
  const { me, partner } = usePeople();
  // Quick hide: partner is null, so only your own learning shows.
  const people = [me, partner].filter((p): p is Person => Boolean(p));
  const rows = all.filter((r) => people.some((p) => isFor(r, p.id)));
  const doing = rows
    .flatMap((r) => people.filter((p) => isFor(r, p.id)).map((p) => ({ r, p, ...progressOf(r, p.id) })))
    .filter((x) => x.status === 'doing')
    .slice(0, 4);
  const counts = LEARNING_TYPES.map((x) => ({
    ...x,
    n: rows.filter((r) => r.type === x.value && people.some((p) => isFor(r, p.id) && progressOf(r, p.id).status !== 'done')).length,
  })).filter((x) => x.n > 0);
  return (
    <Card
      title={t('Learning')}
      icon={GraduationCap}
      accent={ACCENT}
      action={
        <Link to="/life/learning" className="text-xs font-semibold text-todo">
          {t('Open')}
        </Link>
      }
    >
      {rows.length === 0 ? (
        <Link to="/life/learning" className="press block rounded-2xl border border-dashed border-white/10 p-4 text-sm text-ink-3">
          {t('Languages, skills, books, courses and hobbies you’re learning, with progress.')}
        </Link>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {counts.map((x) => (
              <Link key={x.value} to="/life/learning" onClick={() => localStorage.setItem('fit.learning.tab', x.value)} className="press rounded-full bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-ink-2">
                {x.emoji} {t(x.label)} <span className="tabular text-ink-3">{x.n}</span>
              </Link>
            ))}
          </div>
          {doing.length > 0 && (
            <ul className="mt-3 space-y-2">
              {doing.map(({ r, p, progress }) => (
                <li key={`${r.id}|${p.id}`}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
                    {partner && (
                      <span className="text-xs font-semibold" style={{ color: p.color }}>
                        {p.name}
                      </span>
                    )}
                    {progress > 0 && <span className="tabular text-xs text-ink-3">{progress}%</span>}
                  </div>
                  <ProgressBar value={progress} max={100} accent={partner ? p.color : ACCENT} className="mt-1 h-1.5" />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
