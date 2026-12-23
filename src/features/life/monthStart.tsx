import { Select } from '@/components/ui/Select';
import { useHomeSettings } from '@/hooks/useHome';
import { t } from '@/lib/i18n';
import { personId } from '@/lib/localDb';
import { usePeople } from '@/lib/people';

/** The day each money month starts on: yours and your partner's (only yours while Quick hide is on). */
export function MonthStartFields({ accent }: { accent: string }) {
  const home = useHomeSettings();
  const { partner } = usePeople();
  const options = Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: i === 0 ? t('The 1st (calendar month)') : t('Day {n}', { n: i + 1 }) }));
  return (
    <div className="space-y-3">
      <Select
        showLabel
        label={t('My money month starts on')}
        value={home.month_start}
        accent={accent}
        onChange={(d) => home.saveMonthStart(personId(), d)}
        options={options}
      />
      {partner && (
        <Select
          showLabel
          label={t('{name}’s money month starts on', { name: partner.name })}
          value={home.partner_month_start}
          accent={accent}
          onChange={(d) => home.saveMonthStart(partner.id, d)}
          options={options}
        />
      )}
      <p className="text-xs text-ink-3">{t('E.g. payday. Spending and the budget count from this day to the day before it next month.')}</p>
    </div>
  );
}
