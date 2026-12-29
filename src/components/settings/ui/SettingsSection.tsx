import type { ReactNode } from 'react';

/**
 * DESIGN §7.0: section heading 13px semibold zinc-500, 12px down to the first control;
 * sections themselves are 24px apart (the tab root is a `gap-6` stack).
 */
export function SettingsSection({
  title,
  children,
  testId,
}: {
  title: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section data-settings-section data-testid={testId} className="flex flex-col">
      <h3
        data-settings-heading
        className="mb-3 text-[13px] font-semibold text-zinc-500 dark:text-zinc-400"
      >
        {title}
      </h3>
      <div data-settings-body className="flex flex-col gap-3">
        {children}
      </div>
    </section>
  );
}
