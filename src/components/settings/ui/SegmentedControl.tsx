import clsx from 'clsx';

export interface SegmentedOption<T extends string> {
  id: T;
  name: string;
}

/**
 * DESIGN §7.0 「分段控件」: track 32px tall (36px for the drawer tab labels), 10px radius,
 * 3px padding, light `#f4f4f5` / dark `rgba(255,255,255,.06)` track. Segments are flex-1,
 * 7px radius; the selected segment is white (dark: zinc-700) with a 1px/2px shadow, never
 * the accent colour. Use `ChipGroup` for more than four wrapping options.
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  testIdPrefix,
  ariaLabel,
  itemRole,
  size = 'md',
  className,
}: {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  testIdPrefix: string;
  ariaLabel: string;
  itemRole?: 'tab';
  /** `tab` = the drawer tab labels (36px track, 14px text) */
  size?: 'md' | 'tab';
  className?: string;
}) {
  const tab = size === 'tab';
  return (
    <div
      data-settings-segmented
      data-settings-segmented-size={size}
      role={itemRole ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={clsx(
        'flex w-full rounded-[10px] bg-zinc-100 p-[3px] dark:bg-white/[0.06]',
        tab ? 'h-9' : 'h-8',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role={itemRole}
            aria-selected={itemRole ? active : undefined}
            aria-pressed={itemRole ? undefined : active}
            data-settings-segment
            data-testid={`${testIdPrefix}-${option.id}`}
            onClick={() => onChange(option.id)}
            className={clsx(
              'flex h-full min-w-0 flex-1 items-center justify-center truncate rounded-[7px] transition-colors duration-150',
              tab ? 'text-sm' : 'text-[13px]',
              active
                ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,.08)] dark:bg-zinc-700 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200',
            )}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );
}
