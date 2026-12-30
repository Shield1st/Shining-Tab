import { Fragment, useId, useMemo, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import { OVERLAY_Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';
import {
  getShortcutHelpGroups,
  isMacPlatform,
  type ShortcutHelpEntry,
} from '../utils/shortcutRegistry';

const KEYCAP_CLASS =
  'inline-flex min-w-[1.55rem] items-center justify-center rounded-md border border-black/12 bg-white/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-4 text-zinc-700 shadow-[0_1px_0_rgba(0,0,0,0.08)] dark:border-white/15 dark:bg-white/10 dark:text-zinc-100 dark:shadow-[0_1px_0_rgba(0,0,0,0.35)]';

function ShortcutEntryRow({ entry }: { entry: ShortcutHelpEntry }) {
  return (
    <div
      data-testid={`shortcut-help-item-${entry.id}`}
      className="flex flex-col gap-2 rounded-xl border border-black/[0.05] bg-black/[0.025] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 dark:border-white/[0.08] dark:bg-white/[0.04]"
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{entry.label}</div>
        <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{entry.description}</div>
      </div>

      {entry.kind === 'keys' && entry.combos && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
          {entry.combos.map((combo, comboIndex) => (
            <Fragment key={`${entry.id}-combo-${comboIndex}`}>
              {comboIndex > 0 && (
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">或</span>
              )}
              <span className="inline-flex items-center gap-1">
                {combo.map((keycap, keyIndex) => (
                  <kbd key={`${entry.id}-${comboIndex}-${keyIndex}`} className={KEYCAP_CLASS}>
                    {keycap}
                  </kbd>
                ))}
              </span>
            </Fragment>
          ))}
        </div>
      )}

      {entry.kind === 'syntax' && entry.tokens && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:max-w-[54%] sm:justify-end">
          {entry.tokens.map((token) => (
            <span
              key={`${entry.id}-${token.code}`}
              className="inline-flex items-center gap-1 rounded-md border border-black/10 bg-white/85 px-2 py-0.5 text-[11px] text-zinc-700 shadow-[0_1px_0_rgba(0,0,0,0.06)] dark:border-white/15 dark:bg-white/10 dark:text-zinc-100"
            >
              <code className="font-mono font-semibold text-[var(--accent)]">{token.code}</code>
              {token.label && (
                <span className="text-zinc-500 dark:text-zinc-300">{token.label}</span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ShortcutHelpModal() {
  const { isShortcutHelpOpen, setShortcutHelpOpen, customSearchEngines } = useLayoutStore(
    useShallow((state) => ({
      isShortcutHelpOpen: state.isShortcutHelpOpen,
      setShortcutHelpOpen: state.setShortcutHelpOpen,
      customSearchEngines: state.general.customSearchEngines,
    })),
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const mac = isMacPlatform();

  useDialogFocusTrap(dialogRef, isShortcutHelpOpen);

  useOverlayEscape('shortcut-help-modal', isShortcutHelpOpen, () => {
    if (useLayoutStore.getState().isShortcutHelpOpen) {
      setShortcutHelpOpen(false);
    }
    return true;
  });

  const groups = useMemo(
    () => getShortcutHelpGroups({ mac, customSearchEngines }),
    [mac, customSearchEngines],
  );

  if (!isShortcutHelpOpen) return null;

  return (
    <div
      data-testid="shortcut-help-backdrop"
      style={{ zIndex: OVERLAY_Z_INDEX['shortcut-help-modal'] }}
      className="fixed inset-0 flex items-center justify-center bg-black/25 px-4 py-6 backdrop-blur-sm dark:bg-black/45"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setShortcutHelpOpen(false);
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid="shortcut-help-modal"
        className="flex max-h-[min(82vh,680px)] w-full max-w-[680px] flex-col overflow-hidden rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] shadow-[0_24px_64px_-16px_rgba(0,0,0,.28)] backdrop-blur-[length:var(--glass-blur)] focus:outline-none"
      >
        <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/10">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Keyboard size={17} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id={titleId}
                  className="text-base font-semibold text-zinc-900 dark:text-white"
                >
                  快捷键指南
                </h2>
                <span
                  data-testid="shortcut-help-platform-badge"
                  className="rounded-md border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-white/15 dark:bg-white/10 dark:text-zinc-300"
                >
                  {mac ? 'macOS' : 'Windows / Linux'}
                </span>
              </div>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                全局快捷键、工作区切换与命令面板快捷语法
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="shortcut-help-close"
            aria-label="关闭快捷键指南"
            onClick={() => setShortcutHelpOpen(false)}
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div
          data-testid="shortcut-help-body"
          className="flex-1 space-y-5 overflow-y-auto px-5 py-4 [scrollbar-gutter:stable]"
        >
          {groups.map((group) => (
            <section
              key={group.id}
              data-testid={`shortcut-help-group-${group.id}`}
              aria-label={group.title}
              className="space-y-2"
            >
              <h3 className="px-1 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.items.map((entry) => (
                  <ShortcutEntryRow key={entry.id} entry={entry} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] px-5 py-2.5 text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          <div className="flex items-center gap-1.5">
            <span>按</span>
            <kbd className={KEYCAP_CLASS}>?</kbd>
            <span>或</span>
            <kbd className={KEYCAP_CLASS}>Esc</kbd>
            <span>关闭</span>
          </div>
          <span>输入框聚焦时不会触发单键快捷键</span>
        </div>
      </div>
    </div>
  );
}
