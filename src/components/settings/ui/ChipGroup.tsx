import clsx from 'clsx';

export interface ChipOption<T extends string> {
  id: T;
  name: string;
}

/**
 * DESIGN §7.0 「胶囊组」: for more than four wrapping options (markets, topics, themes).
 * 32px tall, 10px radius, 12px horizontal padding, 8px gaps; unselected is white with a
 * zinc-200 border (dark: `rgba(255,255,255,.06)`), selected is `var(--accent)` with white text.
 */
export function ChipGroup<T extends string>({
  value,
  options,
  onChange,
  testIdPrefix,
  ariaLabel,
  className,
}: {
  value: T;
  options: readonly ChipOption<T>[];
  onChange: (value: T) => void;
  testIdPrefix: string;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      data-settings-chips
      role="group"
      aria-label={ariaLabel}
      className={clsx('flex flex-wrap gap-2', className)}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            data-settings-chip
            data-testid={`${testIdPrefix}-${option.id}`}
            onClick={() => onChange(option.id)}
            className={clsx(
              'flex h-8 items-center rounded-[10px] border px-3 text-[13px] transition-colors',
              active
                ? 'border-transparent bg-[var(--accent)] text-white'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-transparent dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/10',
            )}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );
}
