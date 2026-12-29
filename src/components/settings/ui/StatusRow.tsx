import type { ReactNode } from 'react';
import clsx from 'clsx';

/**
 * DESIGN §7.0 「状态行」: text and trailing action on one line, vertically centred;
 * 12px text; the action is 24px tall, 8px radius, 8px horizontal padding.
 */
export function StatusRow({
  children,
  action,
  testId,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  testId?: string;
  className?: string;
}) {
  return (
    <div
      data-settings-status
      data-testid={testId}
      className={clsx('flex items-center gap-2 text-xs', className)}
    >
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {action}
    </div>
  );
}

export const statusActionClass =
  'flex h-6 shrink-0 items-center gap-1 rounded-lg px-2 transition-colors';
