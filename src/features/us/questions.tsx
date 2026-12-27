/** A question a day for the two of you: each answers on their own, and the answers open once both have. */
import { ChevronRight, Lock, MessageCircleQuestion, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Hero } from '@/components/ui/Hero';
import { Sheet } from '@/components/ui/Sheet';
import { Empty } from '@/components/ui/States';
import { useSession } from '@/features/auth/session';
import { useTableActions, useTableEveryone } from '@/hooks/useTable';
import { useToday } from '@/hooks/useToday';
import { sendActivity } from '@/lib/activity';
import { relativeDay } from '@/lib/date';
import { t } from '@/lib/i18n';
import { usePartnerStore } from '@/lib/partner';
import { clearNotifications } from '@/lib/push';
import { questionFor } from '@/lib/questions';
import type { DayAnswer } from '@/types/db';

const ACCENT = 'var(--color-us)';
const PAGE = 20;

function useAnswers() {
  const me = useSession((s) => s.user?.id);
  const { data: rows = [] } = useTableEveryone('answers');
  return { me, rows };
}

/** One day: the question, and each person's answer (or why it isn't open). */
function Day({ date, rows, big }: { date: string; rows: DayAnswer[]; big?: boolean }) {
  const me = useSession((s) => s.user?.id);
  const { partner, viewing, self } = usePartnerStore();
  const [writing, setWriting] = useState(false);
  const mine = rows.find((r) => r.by === me);
  const theirs = rows.find((r) => r.by === partner?.id);
  const question = mine?.q ?? theirs?.q ?? questionFor(date);
  const both = Boolean(mine && theirs);
  // The person whose side is on screen comes first. Looking at your partner's side opens nothing early.
  const mineBox = (
    <div key="me" className="rounded-2xl bg-white/[0.09] px-3.5 py-3">
      <div className="mb-0.5 flex items-center justify-between text-xs font-semibold text-accent">
        {viewing ? (self?.name ?? t('You')) : t('You')}
        {mine && !both && !viewing && (
          <button type="button" onClick={() => setWriting(true)} className="press -my-2 -me-2 flex h-9 items-center gap-1 px-2 text-ink-2">
            <Pencil size={12} /> {t('Edit')}
          </button>
        )}
      </div>
      {mine ? <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{mine.text}</p> : <p className="text-sm text-ink-3">{t('No answer yet')}</p>}
    </div>
  );
  const theirBox = partner && (
    <div key="them" className="rounded-2xl bg-white/[0.09] px-3.5 py-3">
      <div className="mb-0.5 text-xs font-semibold text-us">{partner.name}</div>
      {both ? (
        <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{theirs!.text}</p>
      ) : theirs ? (
        <p className="flex items-center gap-1.5 text-sm text-ink-2">
          <Lock size={14} className="shrink-0" /> {t('Opens when you answer too')}
        </p>
      ) : (
        <p className="text-sm text-ink-3">{t('No answer yet')}</p>
      )}
    </div>
  );
  return (
    <>
      <p className={big ? 'mt-1 text-[22px] font-bold leading-[1.28] tracking-[-0.01em]' : 'text-[15px] font-semibold leading-snug'}>{t(question)}</p>
      <div className={big ? 'mt-4 space-y-2' : 'mt-2.5 space-y-2'}>
        {viewing ? [theirBox, mineBox] : [(mine || !big) && mineBox, theirBox]}
        {!mine && !viewing && (
          <Button block variant={big ? 'primary' : 'secondary'} accent={ACCENT} onClick={() => setWriting(true)}>
            {t('Answer')}
          </Button>
        )}
      </div>
      <AnswerSheet open={writing} onClose={() => setWriting(false)} date={date} question={question} saved={mine?.text ?? ''} />
    </>
  );
}

function AnswerSheet({ open, onClose, date, question, saved }: { open: boolean; onClose: () => void; date: string; question: string; saved: string }) {
  const actions = useTableActions('answers');
  const partner = usePartnerStore((s) => s.partner);
  const [text, setText] = useState('');
  // The question it was opened for: past midnight the page moves on to the next one, but what you're writing doesn't.
  const [asked, setAsked] = useState({ date, question });
  const [seeded, setSeeded] = useState(false);
  if (open !== seeded) {
    setSeeded(open);
    if (open) {
      setText(saved);
      setAsked({ date, question });
    }
  }
  const save = () => {
    if (!text.trim()) return;
    actions.put({ date: asked.date, q: asked.question, text: text.trim(), updated_at: new Date().toISOString() });
    if (!saved) {
      sendActivity('question', { date: asked.date }); // a first answer, not an edit
      void clearNotifications(['activity-question']).catch(() => undefined); // “an answer is waiting” is done
    }
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('Your answer')}
      footer={
        <Button variant="primary" accent={ACCENT} size="lg" block disabled={!text.trim()} onClick={save}>
          {t('Save')}
        </Button>
      }
    >
      <p className="mb-3 text-[17px] font-semibold leading-snug">{t(asked.question)}</p>
      <textarea
        autoFocus
        aria-label={t('Your answer')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        rows={4}
        className="w-full resize-none rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3.5 py-3 leading-relaxed text-ink outline-none focus:border-us/60"
      />
      <p className="mt-2 text-xs text-ink-3">{t('{name} sees it once you’ve both answered. After that it can’t be changed.', { name: partner?.name ?? t('Your partner') })}</p>
    </Sheet>
  );
}

function Today({ link }: { link?: boolean }) {
  const today = useToday();
  const { rows } = useAnswers();
  const past = rows.some((r) => r.date < today);
  return (
    <Hero from="#64365a" to="#3b2f62" glow="rgb(255 158 181 / 0.22)">
      <div className="flex items-center justify-between text-[12.5px] font-semibold text-white/85">
        {t('Question of the day')}
        {link && past && (
          <Link to="/us/questions" className="press -my-2 -me-2 flex h-9 items-center gap-0.5 px-2">
            {t('Past answers')} <ChevronRight size={14} className="rtl:-scale-x-100" />
          </Link>
        )}
      </div>
      <Day big date={today} rows={rows.filter((r) => r.date === today)} />
    </Hero>
  );
}

/** On the Us tab, once there are two of you. */
export function QuestionCard() {
  const partner = usePartnerStore((s) => s.partner);
  return partner ? <Today link /> : null;
}

export function QuestionsPage() {
  const today = useToday();
  const { rows } = useAnswers();
  const [shown, setShown] = useState(PAGE);
  const days = [...new Set(rows.map((r) => r.date))].filter((d) => d < today).sort().reverse();
  return (
    <>
      <PageHeader title={t('Questions')} back="/us" large subtitle={t('One a day, for the two of you')} />
      <div className="space-y-3">
        <Today />
        {days.length === 0 && (
          <Card>
            <Empty icon={MessageCircleQuestion} title={t('Your answers will collect here')} />
          </Card>
        )}
        {days.slice(0, shown).map((d) => (
          <Card key={d}>
            <div className="mb-1 text-xs font-semibold text-ink-3">{relativeDay(d)}</div>
            <Day date={d} rows={rows.filter((r) => r.date === d)} />
          </Card>
        ))}
        {days.length > shown && (
          <Button block variant="secondary" onClick={() => setShown(shown + PAGE)}>
            {t('Show more')}
          </Button>
        )}
      </div>
    </>
  );
}
