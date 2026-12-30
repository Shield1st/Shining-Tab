import { Check, PenLine } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { openProductivityTab } from './productivityNavigation';

/**
 * Opt-in ambient Daily Focus & pending todo glance strip for the New Tab canvas.
 * Stays hidden when disabled, during edit mode, or during pure wallpaper mode.
 * Renders a subtle empty-state prompt pill when enabled with no daily focus or pending todos.
 */
export function FocusGlanceBar() {
  const {
    showFocusGlance,
    isEditMode,
    isZenMode,
    dailyFocus,
    dailyFocusCompleted,
    todos,
    toggleDailyFocusCompleted,
  } = useLayoutStore(
    useShallow((state) => ({
      showFocusGlance: state.widgets.showFocusGlance,
      isEditMode: state.isEditMode,
      isZenMode: state.isZenMode,
      dailyFocus: state.productivity.dailyFocus,
      dailyFocusCompleted: state.productivity.dailyFocusCompleted,
      todos: state.productivity.todos,
      toggleDailyFocusCompleted: state.toggleDailyFocusCompleted,
    })),
  );

  if (!showFocusGlance || isEditMode || isZenMode) return null;

  const trimmedFocus = dailyFocus.trim();
  const pendingTodoCount = todos.reduce((count, todo) => (todo.completed ? count : count + 1), 0);

  if (trimmedFocus.length === 0 && pendingTodoCount === 0) {
    return (
      <button
        type="button"
        data-testid="focus-glance-bar"
        data-empty="true"
        onClick={() => openProductivityTab('todo')}
        title="点击设置今日专注或添加待办"
        className="flex min-w-0 max-w-[min(100%,460px,55vw)] items-center gap-1.5 overflow-hidden rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-sm text-zinc-600 shadow-sm backdrop-blur-[length:var(--glass-blur)] transition-colors hover:brightness-105 hover:text-zinc-800 active:scale-95 dark:text-zinc-300 dark:hover:text-zinc-100"
      >
        <PenLine size={13} className="shrink-0 opacity-75" />
        <span data-testid="focus-glance-empty-cta" className="truncate">
          写下今日焦点
        </span>
      </button>
    );
  }

  return (
    <div
      data-testid="focus-glance-bar"
      className="flex min-w-0 max-w-[min(100%,460px,55vw)] items-center gap-2 overflow-hidden rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-sm text-zinc-700 shadow-md backdrop-blur-[length:var(--glass-blur)] transition-colors dark:text-zinc-100"
    >
      {trimmedFocus.length > 0 && (
        <>
          <button
            type="button"
            data-testid="focus-glance-toggle"
            aria-label={dailyFocusCompleted ? '取消完成今日专注' : '标记今日专注已完成'}
            aria-pressed={dailyFocusCompleted}
            onClick={toggleDailyFocusCompleted}
            className={clsx(
              'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
              dailyFocusCompleted
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-zinc-400/70 bg-white/75 text-transparent hover:border-[var(--accent)] dark:border-zinc-500 dark:bg-zinc-800/80',
            )}
          >
            <Check size={11} strokeWidth={3} />
          </button>

          <button
            type="button"
            data-testid="focus-glance-open"
            onClick={() => openProductivityTab('todo')}
            title={`今日专注：${trimmedFocus}（点击打开待办）`}
            className="flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10"
          >
            <span className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              今日专注
            </span>
            <span
              data-testid="focus-glance-text"
              className={clsx(
                'truncate font-medium',
                dailyFocusCompleted
                  ? 'text-zinc-400 line-through dark:text-zinc-500'
                  : 'text-zinc-800 dark:text-zinc-100',
              )}
            >
              {trimmedFocus}
            </span>
          </button>
        </>
      )}

      {pendingTodoCount > 0 && (
        <button
          type="button"
          data-testid="focus-glance-todo-chip"
          onClick={() => openProductivityTab('todo')}
          title={`还有 ${pendingTodoCount} 条未完成待办，点击查看`}
          className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--accent)] transition-[filter,background-color,color] hover:brightness-95 dark:brightness-110 dark:hover:brightness-125"
        >
          待办 {pendingTodoCount}
        </button>
      )}
    </div>
  );
}
