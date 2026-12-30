import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useLayoutStore } from '../store/layoutStore';
import { useNow } from '../widgets/useNow';
import { formatDate, formatTime, lunarText, weekdayShort } from '../widgets/clock/clockText';

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;

function ZenHeroClockContent() {
  const settings = useLayoutStore((state) => state.widgets.clock);
  const now = useNow(settings.showSeconds ? SECOND_MS : MINUTE_MS);
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;

  return (
    <div
      data-testid="zen-hero-clock"
      className="pointer-events-none flex select-none flex-col items-center justify-center px-6 text-center"
      style={{
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        className="flex items-baseline whitespace-nowrap tracking-tight"
        style={{
          fontSize: 'clamp(4.5rem, 11vw, 8.5rem)',
          fontWeight: 250,
          lineHeight: 1,
        }}
      >
        <span>{text.main}</span>
        {text.meridiem && (
          <span
            className="whitespace-nowrap"
            style={{ fontSize: '0.26em', marginLeft: '0.28em', fontWeight: 400 }}
          >
            {text.meridiem}
          </span>
        )}
        {settings.showSeconds && (
          <span
            className="whitespace-nowrap"
            style={{ fontSize: '0.28em', marginLeft: '0.2em', fontWeight: 400 }}
          >
            {text.seconds}
          </span>
        )}
      </div>

      <div
        style={{
          fontSize: 'clamp(1.05rem, 2vw, 1.45rem)',
          color: 'var(--fg-muted)',
          marginTop: '0.85em',
          lineHeight: 1.35,
          fontWeight: 400,
        }}
      >
        {formatDate(now)} {weekdayShort(now)}
      </div>

      {lunar && (
        <div
          style={{
            fontSize: 'clamp(0.95rem, 1.6vw, 1.2rem)',
            color: 'var(--fg-muted)',
            marginTop: '0.28em',
            lineHeight: 1.35,
            fontWeight: 400,
          }}
        >
          {lunar}
        </div>
      )}
    </div>
  );
}

export function ZenHeroClock({ visible }: { visible: boolean }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="zen-hero-clock-layer"
          initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.985 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: 'easeOut' }}
          className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
        >
          <ZenHeroClockContent />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
