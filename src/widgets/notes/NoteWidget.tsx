import { useMemo, useState, type SyntheticEvent } from 'react';
import { ArrowUpRight, Check, ListChecks, PenLine, StickyNote } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../../store/layoutStore';
import { openProductivityTab } from '../../components/productivityNavigation';
import { useWidgetVariant } from '../useWidgetVariant';
import { parseChecklistLines } from './markdownChecklist';

const stopPointer = (event: SyntheticEvent) => {
  event.stopPropagation();
};

/** Glassmorphic sticky note grid widget supporting compact (2×2), wide (4×2), and full (4×4) variants. */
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
  const isFull = variant === 'full';
  const isExpanded = isWide || isFull;
  const [compactPane, setCompactPane] = useState<'editor' | 'checklist'>('editor');

  const checklist = useMemo(() => parseChecklistLines(notes), [notes]);
  const checkedCount = useMemo(
    () => checklist.reduce((count, item) => (item.checked ? count + 1 : count), 0),
    [checklist],
  );
  const effectiveCompactPane = checklist.length > 0 ? compactPane : 'editor';

  return (
    <div
      data-testid={
        isFull ? 'note-widget-full' : isWide ? 'note-widget-wide' : 'note-widget-compact'
      }
      style={{ containerType: 'size' }}
      className="h-full w-full overflow-hidden"
    >
      <div
        className={clsx(
          'flex h-full w-full flex-col overflow-hidden text-zinc-900 dark:text-zinc-100',
          isFull
            ? 'gap-2 p-2.5 @[260px]:gap-2.5 @[260px]:p-3.5'
            : isWide
              ? 'gap-1.5 p-2.5 @[300px]:gap-2 @[300px]:p-3 cq-xs-h:gap-1 cq-xs-h:p-2'
              : 'gap-1 p-1.5 @[125px]:gap-1.5 @[125px]:p-2 @[145px]:p-2.5',
        )}
      >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-1 @[140px]:gap-1.5">
        <div className="flex min-w-0 items-center gap-1 @[140px]:gap-1.5">
          <StickyNote
            size={14}
            className={clsx(
              'shrink-0 text-amber-500 dark:text-amber-400',
              !isExpanded && 'hidden @[140px]:block',
            )}
          />
          <span
            data-testid="note-widget-title"
            className="truncate text-xs font-semibold tracking-tight"
          >
            便签
          </span>
          <span
            data-testid="note-widget-summary"
            className={clsx(
              'shrink-0 whitespace-nowrap rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-zinc-600 dark:bg-white/10 dark:text-zinc-300',
              !isExpanded && 'hidden @[120px]:inline-flex',
            )}
          >
            {checklist.length > 0 ? (
              <>
                <span className={clsx(!isExpanded && 'hidden @[145px]:inline')}>清单 </span>
                {checkedCount}/{checklist.length}
              </>
            ) : (
              `${notes.length} 字`
            )}
          </span>
          {isExpanded && checklist.length > 0 && (
            <span className="hidden @[260px]:inline shrink-0 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {notes.length} 字
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {!isExpanded && checklist.length > 0 && (
            <button
              type="button"
              data-testid="note-widget-mode-toggle"
              aria-label={effectiveCompactPane === 'editor' ? '切换到清单视图' : '切换到编辑视图'}
              aria-pressed={effectiveCompactPane === 'checklist'}
              title={effectiveCompactPane === 'editor' ? '切换到清单视图' : '切换到编辑视图'}
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              onClick={() =>
                setCompactPane((prev) => (prev === 'editor' ? 'checklist' : 'editor'))
              }
              className={clsx(
                'no-drag hidden cq-note-single:flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors',
                effectiveCompactPane === 'checklist'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-zinc-500 hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100',
              )}
            >
              {effectiveCompactPane === 'editor' ? <ListChecks size={12} /> : <PenLine size={11} />}
            </button>
          )}
          <button
            type="button"
            data-testid="note-widget-open-drawer"
            aria-label="打开便签面板"
            title="打开便签面板"
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            onClick={() => openProductivityTab('notes')}
            className="no-drag flex h-5 w-5 @[140px]:h-6 @[140px]:w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <ArrowUpRight size={13} />
          </button>
        </div>
      </div>

      {/* Body */}
      {isFull ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <textarea
            data-testid="note-widget-textarea"
            aria-label="便签内容"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            placeholder="随手记下想法，支持 - [ ] Markdown 清单…"
            className="no-drag min-h-0 flex-1 resize-none rounded-xl border border-black/10 bg-white/55 p-2.5 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {checklist.length > 0 && (
            <div
              data-testid="note-widget-checklist"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              className="no-drag flex max-h-[44%] min-h-0 shrink-0 flex-col gap-1 overflow-y-auto rounded-xl border border-black/5 bg-black/[0.03] p-2 dark:border-white/10 dark:bg-white/[0.04]"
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
                  className="no-drag flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10"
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
      ) : isWide ? (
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
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 cq-note-single:gap-0">
          <textarea
            data-testid="note-widget-textarea"
            aria-label="便签内容"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            placeholder="随手记点什么…"
            className={clsx(
              'no-drag min-h-0 flex-1 resize-none rounded-lg border border-black/10 bg-white/55 p-1.5 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-zinc-100 dark:placeholder:text-zinc-500',
              effectiveCompactPane === 'checklist' && 'cq-note-single:hidden',
            )}
          />
          {checklist.length > 0 && (
            <div
              data-testid="note-widget-checklist"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              className={clsx(
                'no-drag flex max-h-[42%] shrink-0 flex-col gap-0.5 overflow-y-auto border-t border-black/5 pt-1 dark:border-white/10',
                effectiveCompactPane === 'editor'
                  ? 'cq-note-single:hidden'
                  : 'cq-note-single:max-h-none cq-note-single:flex-1 cq-note-single:border-t-0 cq-note-single:pt-0',
              )}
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
    </div>
  );
}
