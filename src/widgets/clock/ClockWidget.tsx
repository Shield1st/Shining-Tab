import { useLayoutStore } from '../../store/layoutStore';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';
import { AnalogClock } from './AnalogClock';
import { FlipClock } from './FlipClock';
import { MinimalClock } from './MinimalClock';
import { WideClock } from './WideClock';

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;

/** DESIGN §10.3: variant dispatch for clock / analog / wide / flip. */
export function ClockWidget({ id }: { id?: string }) {
  const settings = useLayoutStore((state) => state.widgets.clock);
  const variant = useWidgetVariant(id);
  const tickMs = variant === 'analog' || settings.showSeconds ? SECOND_MS : MINUTE_MS;
  const now = useNow(tickMs);

  if (variant === 'analog') return <AnalogClock now={now} />;
  if (variant === 'wide') return <WideClock now={now} settings={settings} />;
  if (variant === 'flip') return <FlipClock now={now} settings={settings} />;
  return <MinimalClock now={now} settings={settings} />;
}
