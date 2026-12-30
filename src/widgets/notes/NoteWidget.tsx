import { useMemo, type SyntheticEvent } from 'react';
import { ArrowUpRight, Check, StickyNote } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../../store/layoutStore';
import { openProductivityTab } from '../../components/productivityNavigation';
import { useWidgetVariant } from '../useWidgetVariant';
import { parseChecklistLines } from './markdownChecklist';

const stopPointer = (event: SyntheticEvent) => {
  event.stopPropagation();
};

/** Glassmorphic sticky note grid widget supporting compact (2×2) and wide (4×2) variants. */
export function NoteWidget({ id }: { id?: string }) {
  const { notes, setNotes, toggleNoteCheckbox } = useLayoutStore(
    useShallow((state) => ({
      notes: state.productivity.notes,
      setNotes: state.setNotes,
      toggleNoteCheckbox: state.toggleNoteCheckbox,
    })),
  );

  const variant = useWidgetVariant(id);
  const isWide = variant === 'wide';

  const checklist = useMemo(() => parseChecklistLines(notes), [notes]);
  const checkedCount = useMemo(
    () => checklist.reduce((count, item) => (item.checked ? count + 1 : count), 0),
    [checklist],
  );

  const summaryText =
    checklist.length > 0
      ? `清单 ${checkedCount}/${checklist.length}`
      : `${notes.length} 字`;

  return (
    <div
      data-testid={isWide ? 'note-widget-wide' : 'note-widget-compact'}
      className={clsx(
        'flex h-full w-full flex-col overflow-hidden text-zinc-900 dark:text-zinc-100',
        isWide ? 'gap-2 p-3' : 'gap-1.5 p-2.5',
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <StickyNote size={14} className="shrink-0 text-amber-500 dark:text-amber-400" />
          <span className="truncate text-xs font-semibold tracking-tight">便签</span>
          <span
            data-testid="note-widget-summary"
            className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
          >
            {summaryText}
          </span>
          {isWide && checklist.length > 0 && (
            <span className="shrink-0 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {notes.length} 字
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid="note-widget-open-drawer"
          aria-label="打开便签面板"
          title="打开便签面板"
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          onClick={() => openProductivityTab('notes')}
          className="no-drag flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Body */}
      {isWide ? (
        <div className="flex min-h-0 flex-1 gap-2">
          <textarea
            data-testid="note-widget-textarea"
            aria-label="便签内容"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            placeholder="随手记下想法，支持 - [ ] 清单…"
            className="no-drag min-h-0 min-w-0 flex-1 resize-none rounded-lg border border-black/10 bg-white/55 p-2 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {checklist.length > 0 && (
            <div
              data-testid="note-widget-checklist"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              className="no-drag flex w-[44%] min-h-0 shrink-0 flex-col gap-1 overflow-y-auto rounded-lg border border-black/5 bg-black/[0.03] p-1.5 dark:border-white/10 dark:bg-white/[0.04]"
            >
              {checklist.map((item) => (
                <button
                  key={item.lineIndex}
                  type="button"
                  data-testid={`note-widget-checkbox-${item.lineIndex}`}
                  aria-label={item.checked ? `取消勾选 ${item.label || '清单项'}` : `勾选 ${item.label || '清单项'}`}
                  aria-pressed={item.checked}
                  onMouseDown={stopPointer}
                  onTouchStart={stopPointer}
                  onClick={() => toggleNoteCheckbox(item.lineIndex)}
                  className="no-drag flex w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <span
                    className={clsx(
                      'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors',
                      item.checked
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-zinc-400/70 bg-white/75 text-transparent dark:border-zinc-500 dark:bg-zinc-800/80',
                    )}
                  >
                    <Check size={9} strokeWidth={3} />
                  </span>
                  <span
                    className={clsx(
                      'min-w-0 flex-1 truncate text-xs',
                      item.checked
                        ? 'text-zinc-400 line-through dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-100',
                    )}
                  >
                    {item.label || '未命名项'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5">
          <textarea
            data-testid="note-widget-textarea"
            aria-label="便签内容"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            placeholder="随手记点什么…"
            className="no-drag min-h-0 flex-1 resize-none rounded-lg border border-black/10 bg-white/55 p-1.5 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {checklist.length > 0 && (
            <div
              data-testid="note-widget-checklist"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              className="no-drag flex max-h-[42%] shrink-0 flex-col gap-0.5 overflow-y-auto border-t border-black/5 pt-1 dark:border-white/10"
            >
              {checklist.map((item) => (
                <button
                  key={item.lineIndex}
                  type="button"
                  data-testid={`note-widget-checkbox-${item.lineIndex}`}
                  aria-label={item.checked ? `取消勾选 ${item.label || '清单项'}` : `勾选 ${item.label || '清单项'}`}
                  aria-pressed={item.checked}
                  onMouseDown={stopPointer}
                  onTouchStart={stopPointer}
                  onClick={() => toggleNoteCheckbox(item.lineIndex)}
                  className="no-drag flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <span
                    className={clsx(
                      'flex h-3 w-3 shrink-0 items-center justify-center rounded border transition-colors',
                      item.checked
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-zinc-400/70 bg-white/75 text-transparent dark:border-zinc-500 dark:bg-zinc-800/80',
                    )}
                  >
                    <Check size={8} strokeWidth={3} />
                  </span>
                  <span
                    className={clsx(
                      'min-w-0 flex-1 truncate text-[11px]',
                      item.checked
                        ? 'text-zinc-400 line-through dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-100',
                    )}
                  >
                    {item.label || '未命名项'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
