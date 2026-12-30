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

/** Glassmorphic todo checklist grid widget supporting compact (2×2) and wide (4×2) variants. */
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
      data-testid={isWide ? 'todo-widget-wide' : 'todo-widget-compact'}
      className={clsx(
        'flex h-full w-full flex-col overflow-hidden text-zinc-900 dark:text-zinc-100',
        isWide ? 'gap-2 p-3' : 'gap-1.5 p-2.5',
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <ListTodo size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="truncate text-xs font-semibold tracking-tight">待办清单</span>
          {todos.length > 0 && (
            <span
              data-testid="todo-widget-count"
              className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
            >
              {isWide ? `${completedCount}/${todos.length}` : pendingCount}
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
          className="no-drag flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Today's Focus indicator (when set) */}
      {trimmedFocus.length > 0 && (
        <div
          data-testid="todo-widget-daily-focus"
          className="no-drag flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-2 py-1"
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
          {isWide && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[var(--accent)]">
              <Target size={10} />
              今日专注
            </span>
          )}
          <span
            className={clsx(
              'min-w-0 flex-1 truncate text-xs font-medium',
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
        className="no-drag min-h-0 flex-1 overflow-y-auto pr-0.5"
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
      >
        {todos.length === 0 ? (
          <div
            data-testid="todo-widget-empty"
            className="flex h-full items-center justify-center text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            {isWide ? '暂无待办，下方快速添加' : '暂无待办'}
          </div>
        ) : (
          <ul data-testid="todo-widget-list" className="flex flex-col gap-1">
            {todos.map((item) => (
              <li
                key={item.id}
                data-testid="todo-widget-item"
                className="flex items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/5"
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
        className="no-drag flex shrink-0 items-center gap-1 pt-0.5"
      >
        <input
          type="text"
          data-testid="todo-widget-input"
          aria-label="添加待办"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          placeholder={isWide ? '添加待办，回车确认…' : '添加待办…'}
          className="no-drag h-7 min-w-0 flex-1 rounded-lg border border-black/10 bg-white/60 px-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/25 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <button
          type="submit"
          data-testid="todo-widget-add-btn"
          aria-label="添加待办"
          disabled={draft.trim().length === 0}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          className="no-drag flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-all hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={13} />
        </button>
      </form>
    </div>
  );
}
