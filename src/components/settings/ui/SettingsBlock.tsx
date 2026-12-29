import type { ReactNode } from 'react';
import { HintText } from './HintText';

/**
 * DESIGN §7.0: vertical block — label above control, 8px between them; the hint under the
 * control is 6px away and does not add a row gap of its own.
 */
export function SettingsBlock({
  label,
  htmlFor,
  labelRight,
  hint,
  hintTone,
  footer,
  children,
  testId,
}: {
  label?: ReactNode;
  htmlFor?: string;
  labelRight?: ReactNode;
  hint?: ReactNode;
  hintTone?: 'muted' | 'error' | 'warning' | 'success';
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  const labelClass = 'text-sm text-zinc-700 dark:text-zinc-200';
  return (
    <div data-settings-block data-testid={testId} className="flex flex-col">
      {label !== undefined && (
        <div
          data-settings-block-label
          className={`mb-2 flex items-center justify-between gap-3 ${labelClass}`}
        >
          {htmlFor ? (
            <label htmlFor={htmlFor} className="min-w-0 truncate">
              {label}
            </label>
          ) : (
            <span className="min-w-0 truncate">{label}</span>
          )}
          {labelRight !== undefined && (
            <span className="shrink-0 tabular-nums text-zinc-500 dark:text-zinc-400">
              {labelRight}
            </span>
          )}
        </div>
      )}
      <div data-settings-block-control>{children}</div>
      {hint !== undefined && (
        <HintText spaced tone={hintTone}>
          {hint}
        </HintText>
      )}
      {footer !== undefined && <div className="mt-1.5">{footer}</div>}
    </div>
  );
}
