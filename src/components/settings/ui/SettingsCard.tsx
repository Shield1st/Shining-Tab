import type { ReactNode } from 'react';
import clsx from 'clsx';

/**
 * DESIGN §7.0: card-like container — 12px from its neighbours (the section body gap does that),
 * never flush against the drawer edge, 12px between its own children.
 */
export function SettingsCard({
  children,
  className,
  testId,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      data-settings-card
      data-testid={testId}
      className={clsx(
        'flex flex-col gap-3 rounded-2xl border border-white/50 bg-white/50 p-4 dark:border-white/10 dark:bg-white/5',
        className,
      )}
    >
      {children}
    </div>
  );
}
