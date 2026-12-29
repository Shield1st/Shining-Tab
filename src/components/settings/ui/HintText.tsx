import type { ReactNode } from 'react';
import clsx from 'clsx';

type HintTone = 'muted' | 'error' | 'warning' | 'success';

const TONE_CLASS: Record<HintTone, string> = {
  muted: 'text-zinc-500 dark:text-zinc-400',
  error: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-300',
  success: 'text-emerald-600 dark:text-emerald-400',
};

/**
 * DESIGN §7.0: hint text is 12px zinc-500, sitting 6px under the control it describes.
 * `spaced` is that 6px; standalone hints inside a section body get the normal 12px row gap instead.
 */
export function HintText({
  children,
  spaced = false,
  tone = 'muted',
  className,
  testId,
}: {
  children: ReactNode;
  spaced?: boolean;
  tone?: HintTone;
  className?: string;
  testId?: string;
}) {
  return (
    <p
      data-settings-hint
      data-testid={testId}
      className={clsx('text-xs leading-relaxed', TONE_CLASS[tone], spaced && 'mt-1.5', className)}
    >
      {children}
    </p>
  );
}
