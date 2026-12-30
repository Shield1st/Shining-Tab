import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { useDismissibleLayer } from '../../hooks/useDismissibleLayer';
import { OVERLAY_Z_INDEX, type OverlayLayer } from '../../utils/overlayGuard';

/**
 * Shared floating glassmorphism surface tokens from docs/redesign/DESIGN.md §7.1.
 * Light: bg-white/85 backdrop-blur-2xl border-white/60 shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)]
 * Dark:  bg-zinc-900/80 border-white/10
 */
export const FLOATING_GLASS_SURFACE_CLASS =
  'border border-white/60 bg-white/85 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)] dark:border-white/10 dark:bg-zinc-900/80';

/** Floating glass panel surface with unified 20px border radius (DESIGN.md §7.1). */
export const FLOATING_GLASS_PANEL_CLASS = `${FLOATING_GLASS_SURFACE_CLASS} rounded-[20px]`;

/** Translucent frosted footer bar for modal dialogs. */
export const FLOATING_GLASS_FOOTER_CLASS =
  'border-t border-slate-200/55 bg-white/40 backdrop-blur-md dark:border-white/10 dark:bg-zinc-950/35';

export interface GlassModalFooterProps {
  children: ReactNode;
  className?: string;
}

export function GlassModalFooter({ children, className }: GlassModalFooterProps) {
  return (
    <div
      className={clsx(
        FLOATING_GLASS_FOOTER_CLASS,
        'flex items-center justify-between gap-3 px-6 py-3.5',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  layer: OverlayLayer;
  title: ReactNode;
  titleIcon?: ReactNode;
  zIndex?: number;
  maxWidthClassName?: string;
  showEscHint?: boolean;
  panelClassName?: string;
  headerClassName?: string;
  bodyClassName?: string;
  footer?: ReactNode;
  footerClassName?: string;
  children: ReactNode;
}

export function GlassModal({
  open,
  onClose,
  layer,
  title,
  titleIcon,
  zIndex,
  maxWidthClassName = 'max-w-md',
  showEscHint = true,
  panelClassName,
  headerClassName,
  bodyClassName,
  footer,
  footerClassName,
  children,
}: GlassModalProps) {
  const titleId = useId();

  useDismissibleLayer({
    open,
    layer,
    onDismiss: onClose,
    dismissOnOutsideClick: false,
  });

  if (!open) return null;

  const resolvedZIndex = zIndex ?? OVERLAY_Z_INDEX[layer];

  return (
    <div
      style={{ zIndex: resolvedZIndex }}
      className="fixed inset-0 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-overlay-surface
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/25 backdrop-blur-sm dark:bg-black/50"
        onClick={onClose}
      />

      <div
        data-glass-modal-panel
        className={clsx(
          'relative z-10 flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden',
          FLOATING_GLASS_PANEL_CLASS,
          maxWidthClassName,
          panelClassName,
        )}
      >
        <div
          className={clsx(
            'flex items-center gap-3 px-6 pt-5 pb-3',
            headerClassName,
          )}
        >
          {titleIcon}
          <h3
            id={titleId}
            className="text-[17px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            {title}
          </h3>
          <div className="ml-auto flex items-center gap-2">
            {showEscHint && (
              <span
                aria-hidden="true"
                className="inline-flex items-center rounded-md border border-slate-200/70 bg-white/55 px-2 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-white/15 dark:bg-white/10 dark:text-zinc-400"
              >
                Esc
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              title="关闭"
              aria-label="关闭"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-white/60 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className={clsx('flex-1 overflow-y-auto', bodyClassName)}>
          {children}
        </div>

        {footer && (
          <GlassModalFooter className={footerClassName}>
            {footer}
          </GlassModalFooter>
        )}
      </div>
    </div>
  );
}
