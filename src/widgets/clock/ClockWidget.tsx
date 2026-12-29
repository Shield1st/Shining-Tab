import { useLayoutStore } from '../../store/layoutStore';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';
import { AnalogClock } from './AnalogClock';
import { MinimalClock } from './MinimalClock';
import { WideClock } from './WideClock';

/** DESIGN §10.3: variant dispatch for clock / analog / wide. */
export function ClockWidget({ id }: { id?: string }) {
  const now = useNow(1000);
  const settings = useLayoutStore((state) => state.widgets.clock);
  const variant = useWidgetVariant(id);

  if (variant === 'analog') return <AnalogClock now={now} />;
  if (variant === 'wide') return <WideClock now={now} settings={settings} />;
  return <MinimalClock now={now} settings={settings} />;
}
