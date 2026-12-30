import { useRef, type KeyboardEvent } from 'react';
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
  idPrefix,
  panelIdPrefix,
  ariaLabel,
  itemRole,
  size = 'md',
  className,
}: {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  testIdPrefix: string;
  idPrefix?: string;
  panelIdPrefix?: string;
  ariaLabel: string;
  itemRole?: 'tab';
  /** `tab` = the drawer tab labels (36px track, 14px text) */
  size?: 'md' | 'tab';
  className?: string;
}) {
  const tab = size === 'tab';
  const isTabList = itemRole === 'tab';
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!isTabList || options.length === 0) return;

    let nextIndex: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % options.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + options.length) % options.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = options.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    onChange(options[nextIndex].id);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      data-settings-segmented
      data-settings-segmented-size={size}
      role={isTabList ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={clsx(
        'flex w-full rounded-[10px] bg-zinc-100 p-[3px] dark:bg-white/[0.06]',
        tab ? 'h-9' : 'h-8',
        className,
      )}
    >
      {options.map((option, index) => {
        const active = option.id === value;
        const tabId = isTabList ? `${idPrefix ?? testIdPrefix}-${option.id}` : undefined;
        const controlsId =
          isTabList && panelIdPrefix ? `${panelIdPrefix}-${option.id}` : undefined;

        return (
          <button
            key={option.id}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            id={tabId}
            type="button"
            role={itemRole}
            tabIndex={isTabList ? (active ? 0 : -1) : undefined}
            aria-selected={isTabList ? active : undefined}
            aria-controls={controlsId}
            aria-pressed={isTabList ? undefined : active}
            data-settings-segment
            data-testid={`${testIdPrefix}-${option.id}`}
            onClick={() => onChange(option.id)}
            onKeyDown={isTabList ? (event) => handleTabKeyDown(event, index) : undefined}
            className={clsx(
              'flex h-full min-w-0 flex-1 items-center justify-center truncate rounded-[7px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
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
