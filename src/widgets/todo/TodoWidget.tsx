import { useState, type FormEvent, type SyntheticEvent } from 'react';
import { ArrowUpRight, Check, ListTodo, Plus, Target } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../../store/layoutStore';
import { openProductivityTab } from '../../components/productivityNavigation';
import { useWidgetVariant } from '../useWidgetVariant';

const stopPointer = (event: SyntheticEvent) => {
  event.stopPropagation();
};

/** Glassmorphic todo checklist grid widget supporting compact (2×2), wide (4×2), and full (4×4) variants. */
export function TodoWidget({ id }: { id?: string }) {
  const {
    dailyFocus,
    dailyFocusCompleted,
    todos,
    toggleDailyFocusCompleted,
    addTodo,
    toggleTodo,
  } = useLayoutStore(
    useShallow((state) => ({
      dailyFocus: state.productivity.dailyFocus,
      dailyFocusCompleted: state.productivity.dailyFocusCompleted,
      todos: state.productivity.todos,
      toggleDailyFocusCompleted: state.toggleDailyFocusCompleted,
      addTodo: state.addTodo,
      toggleTodo: state.toggleTodo,
    })),
  );

  const variant = useWidgetVariant(id);
  const isWide = variant === 'wide';
  const isFull = variant === 'full';
  const isExpanded = isWide || isFull;
  const [draft, setDraft] = useState('');

  const trimmedFocus = dailyFocus.trim();
  const pendingCount = todos.reduce((count, item) => (item.completed ? count : count + 1), 0);
  const completedCount = todos.length - pendingCount;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    addTodo(draft);
    setDraft('');
  };

  return (
    <div
      data-testid={
        isFull ? 'todo-widget-full' : isWide ? 'todo-widget-wide' : 'todo-widget-compact'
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
              ? 'gap-2 p-3 cq-short:gap-1 cq-short:px-2.5 cq-short:py-1.5 cq-xs-h:gap-0.5 cq-xs-h:px-2 cq-xs-h:py-1'
              : 'gap-1.5 p-2.5 cq-short:gap-1 cq-short:p-2 cq-xs-h:gap-0.5 cq-xs-h:p-1.5',
        )}
      >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <ListTodo
            size={14}
            className={clsx(
              'shrink-0 text-emerald-600 dark:text-emerald-400',
              !isExpanded && 'hidden @[120px]:block',
            )}
          />
          <span className="truncate text-xs font-semibold tracking-tight">待办清单</span>
          {todos.length > 0 && (
            <span
              data-testid="todo-widget-count"
              className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
            >
              {isExpanded ? `${completedCount}/${todos.length}` : pendingCount}
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid="todo-widget-open-drawer"
          aria-label="打开待办面板"
          title="打开待办面板"
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          onClick={() => openProductivityTab('todo')}
          className={clsx(
            'no-drag flex shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100',
            isFull ? 'h-6 w-6' : 'h-6 w-6 cq-short:h-5 cq-short:w-5 cq-xs-h:h-4 cq-xs-h:w-4',
          )}
        >
          <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Today's Focus indicator (when set) */}
      {trimmedFocus.length > 0 && (
        <div
          data-testid="todo-widget-daily-focus"
          className={clsx(
            'no-drag flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent-soft)]',
            isFull
              ? 'px-2.5 py-2'
              : 'px-2 py-1 cq-short:px-1.5 cq-short:py-0.5 cq-xs-h:py-0',
          )}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
        >
          <button
            type="button"
            data-testid="todo-widget-daily-focus-toggle"
            aria-label={dailyFocusCompleted ? '取消完成今日专注' : '标记今日专注已完成'}
            aria-pressed={dailyFocusCompleted}
            onClick={toggleDailyFocusCompleted}
            className={clsx(
              'no-drag flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors',
              dailyFocusCompleted
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--accent)]/60 bg-white/80 text-transparent hover:border-[var(--accent)] dark:bg-zinc-900/60',
            )}
          >
            <Check size={9} strokeWidth={3} />
          </button>
          {isExpanded && (
            <span className="hidden @[240px]:inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[var(--accent)]">
              <Target size={10} />
              今日专注
            </span>
          )}
          <span
            className={clsx(
              'min-w-0 flex-1 truncate font-medium',
              isFull
                ? 'text-xs'
                : 'text-xs cq-short:text-[11px] cq-short:leading-tight cq-xs-h:text-[10px] cq-xs-h:leading-4',
              dailyFocusCompleted
                ? 'text-zinc-400 line-through dark:text-zinc-500'
                : 'text-zinc-800 dark:text-zinc-100',
            )}
            title={trimmedFocus}
          >
            {trimmedFocus}
          </span>
        </div>
      )}

      {/* Checklist */}
      <div
        data-testid="todo-widget-scroll"
        className="no-drag min-h-0 flex-1 overflow-y-auto pr-0.5"
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
      >
        {todos.length === 0 ? (
          <div
            data-testid="todo-widget-empty"
            className="flex h-full items-center justify-center text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            {isExpanded ? '暂无待办，下方快速添加' : '暂无待办'}
          </div>
        ) : (
          <ul
            data-testid="todo-widget-list"
            className={clsx(
              'flex flex-col',
              isFull ? 'gap-1.5' : 'gap-1 cq-short:gap-0.5',
            )}
          >
            {todos.map((item) => (
              <li
                key={item.id}
                data-testid="todo-widget-item"
                className={clsx(
                  'flex items-center gap-1.5 rounded-lg px-1 transition-colors hover:bg-black/5 dark:hover:bg-white/5',
                  isFull ? 'py-1' : 'py-0.5 cq-xs-h:py-0',
                )}
              >
                <button
                  type="button"
                  data-testid={`todo-widget-toggle-${item.id}`}
                  aria-label={item.completed ? `取消完成 ${item.text}` : `完成 ${item.text}`}
                  aria-pressed={item.completed}
                  onMouseDown={stopPointer}
                  onTouchStart={stopPointer}
                  onClick={() => toggleTodo(item.id)}
                  className={clsx(
                    'no-drag flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors',
                    item.completed
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-zinc-400/70 bg-white/75 text-transparent hover:border-[var(--accent)] dark:border-zinc-500 dark:bg-zinc-800/80',
                  )}
                >
                  <Check size={9} strokeWidth={3} />
                </button>
                <span
                  className={clsx(
                    'min-w-0 flex-1 truncate text-xs',
                    item.completed
                      ? 'text-zinc-400 line-through dark:text-zinc-500'
                      : 'text-zinc-800 dark:text-zinc-100',
                  )}
                  title={item.text}
                >
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Inline quick-add */}
      <form
        onSubmit={handleSubmit}
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
        className={clsx(
          'no-drag flex shrink-0 items-center gap-1',
          isFull ? 'pt-1' : 'pt-0.5 cq-short:pt-0',
        )}
      >
        <input
          type="text"
          data-testid="todo-widget-input"
          aria-label="添加待办"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          placeholder={isExpanded ? '添加待办，回车确认…' : '添加待办…'}
          className={clsx(
            'no-drag min-w-0 flex-1 rounded-lg border border-black/10 bg-white/60 px-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/25 dark:text-zinc-100 dark:placeholder:text-zinc-500',
            isFull
              ? 'h-8'
              : 'h-7 cq-short:h-6 cq-xs-h:h-5 cq-xs-h:px-1.5 cq-xs-h:text-[11px]',
          )}
        />
        <button
          type="submit"
          data-testid="todo-widget-add-btn"
          aria-label="添加待办"
          disabled={draft.trim().length === 0}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          className={clsx(
            'no-drag flex shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-all hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40',
            isFull
              ? 'h-8 w-8'
              : 'h-7 w-7 cq-short:h-6 cq-short:w-6 cq-xs-h:h-5 cq-xs-h:w-5',
          )}
        >
          <Plus size={13} />
        </button>
      </form>
      </div>
    </div>
  );
}
