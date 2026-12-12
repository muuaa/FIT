import { Pin } from 'lucide-react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { canPinToWidget, toggleWidgetPin, useWidgetPins } from '@/lib/widgetPins';

/** 📌 Show this reminder on the "My reminders" widget (only in the Android app, where widgets exist). */
export function PinToWidget({ id, label }: { id: string | undefined; label: string }) {
  const pins = useWidgetPins();
  if (!id || !canPinToWidget()) return null;
  const on = pins.includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t('Show {name} on the My reminders widget', { name: label })}
      title={t('Show on the My reminders widget')}
      onClick={() => toggleWidgetPin(id)}
      className={cn('press grid size-9 shrink-0 place-items-center rounded-full', on ? 'bg-life/20 text-life' : 'text-ink-3')}
    >
      <Pin size={16} className={on ? 'fill-current' : ''} />
    </button>
  );
}
