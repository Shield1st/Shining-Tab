import type { ReactNode } from 'react';

/**
 * DESIGN §7.0: one line = label (14px) left, control right, min-height 36px, vertically centred.
 */
export function SettingsRow({
  label,
  htmlFor,
  control,
  testId,
}: {
  label: ReactNode;
  htmlFor?: string;
  control: ReactNode;
  testId?: string;
}) {
  const labelClass = 'text-sm text-zinc-700 dark:text-zinc-200';
  return (
    <div
      data-settings-row
      data-testid={testId}
      className="flex min-h-9 items-center justify-between gap-3"
    >
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
        </label>
      ) : (
        <span className={labelClass}>{label}</span>
      )}
      {control}
    </div>
  );
}
