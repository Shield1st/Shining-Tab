import { useLayoutStore } from '../../store/layoutStore';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';
import { CompactCalendar } from './CompactCalendar';
import { MonthCalendar } from './MonthCalendar';

const MINUTE_MS = 60_000;

/** Offline lunar & statutory holiday calendar widget supporting 2×2, 4×2, and 4×4 variants. */
export function CalendarWidget({ id }: { id?: string }) {
  const settings = useLayoutStore((state) => state.widgets.calendar);
  const variant = useWidgetVariant(id);
  const now = useNow(MINUTE_MS);

  if (variant === 'month') {
    return <MonthCalendar now={now} settings={settings} density="compact" />;
  }
  if (variant === 'full') {
    return <MonthCalendar now={now} settings={settings} density="full" />;
  }
  return <CompactCalendar now={now} settings={settings} />;
}
