import { useMemo, useState, type FormEvent, type KeyboardEvent, type SyntheticEvent } from 'react';
import {
  CalendarCheck2,
  Check,
  Flame,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../../store/layoutStore';
import { useWidgetVariant } from '../useWidgetVariant';
import { useNow } from '../useNow';
import {
  HABIT_PRESETS,
  computeCurrentStreak,
  formatLocalDateKey,
  getLast7DayKeys,
  getWeekdayShortLabel,
} from './habitUtils';

const stopPointer = (event: SyntheticEvent) => {
  event.stopPropagation();
};

/** Self-contained glassmorphic habit check-in grid widget supporting compact (2×2) and wide (4×2) variants. */
export function HabitWidget({ id }: { id?: string }) {
  const { habits, addHabit, toggleHabitCheckIn, renameHabit, removeHabit } = useLayoutStore(
    useShallow((state) => ({
      habits: state.productivity.habits,
      addHabit: state.addHabit,
      toggleHabitCheckIn: state.toggleHabitCheckIn,
      renameHabit: state.renameHabit,
      removeHabit: state.removeHabit,
    })),
  );

  const variant = useWidgetVariant(id);
  const isWide = variant === 'wide';
  const now = useNow(60_000);
  const todayKey = formatLocalDateKey(now);
  const last7Days = useMemo(() => getLast7DayKeys(now), [todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const [draft, setDraft] = useState('');
  const [isManaging, setIsManaging] = useState(false);
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});

  const showManageControls = isManaging && habits.length > 0;

  const checkedTodayCount = habits.reduce(
    (count, habit) => (habit.checkIns.includes(todayKey) ? count + 1 : count),
    0,
  );
  const allDoneToday = habits.length > 0 && checkedTodayCount === habits.length;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    addHabit(trimmed);
    setDraft('');
  };

  const commitRename = (habitId: string, originalName: string) => {
    const nextName = (renameDrafts[habitId] ?? originalName).trim();
    if (nextName && nextName !== originalName) {
      renameHabit(habitId, nextName);
    }
    setRenameDrafts((prev) => {
      if (!(habitId in prev)) return prev;
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
  };

  const handleRenameKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    habitId: string,
    originalName: string,
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitRename(habitId, originalName);
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setRenameDrafts((prev) => {
        const next = { ...prev };
        delete next[habitId];
        return next;
      });
      event.currentTarget.blur();
    }
  };

  return (
    <div
      data-testid={isWide ? 'habit-widget-wide' : 'habit-widget-compact'}
      className={clsx(
        'flex h-full w-full flex-col overflow-hidden text-zinc-900 dark:text-zinc-100',
        isWide ? 'gap-1.5 px-3 py-2.5' : 'gap-1.5 p-2.5',
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <CalendarCheck2 size={13} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="truncate text-xs font-semibold tracking-tight">习惯打卡</span>
          {habits.length > 0 && (
            <span
              data-testid="habit-widget-progress"
              className={clsx(
                'shrink-0 rounded-full px-1 py-0.5 text-[10px] font-medium leading-none tabular-nums',
                allDoneToday
                  ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                  : 'bg-black/5 text-zinc-600 dark:bg-white/10 dark:text-zinc-300',
              )}
            >
              {checkedTodayCount}/{habits.length}
            </span>
          )}
        </div>

        {habits.length > 0 && (
          <button
            type="button"
            data-testid="habit-widget-manage-toggle"
            aria-label={showManageControls ? '完成管理' : '管理习惯'}
            aria-pressed={showManageControls}
            title={showManageControls ? '完成管理' : '管理习惯'}
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
            onClick={() => {
              setIsManaging((prev) => !prev);
              setRenameDrafts({});
            }}
            className={clsx(
              'no-drag flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors',
              showManageControls
                ? 'bg-[var(--accent)] text-white'
                : 'text-zinc-500 hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100',
            )}
          >
            {showManageControls ? <Check size={12} /> : <SlidersHorizontal size={11} />}
          </button>
        )}
      </div>

      {/* Wide mode 7-day weekday header */}
      {isWide && habits.length > 0 && !showManageControls && (
        <div className="-mt-0.5 flex shrink-0 items-center justify-end gap-2 px-1 text-[10px] leading-none text-zinc-500 dark:text-zinc-400">
          <span className="w-10 text-right">连续</span>
          <div className="grid w-[122px] grid-cols-7 place-items-center gap-1">
            {last7Days.map((dayKey) => {
              const isToday = dayKey === todayKey;
              return (
                <span
                  key={dayKey}
                  className={clsx(
                    'leading-none',
                    isToday && 'font-semibold text-[var(--accent)]',
                  )}
                >
                  {getWeekdayShortLabel(dayKey)}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Main content: empty preset state or habit list */}
      <div
        className="no-drag min-h-0 flex-1 overflow-y-auto pr-0.5"
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
      >
        {habits.length === 0 ? (
          <div
            data-testid="habit-widget-empty"
            className="flex h-full flex-col justify-center gap-2"
          >
            {isWide && (
              <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                点击快速添加常用习惯，或在下方自定义
              </p>
            )}
            <div className={clsx('grid', isWide ? 'grid-cols-4 gap-2' : 'grid-cols-2 gap-1')}>
              {HABIT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  data-testid={`habit-preset-${preset.name}`}
                  aria-label={`添加习惯 ${preset.name}`}
                  onMouseDown={stopPointer}
                  onTouchStart={stopPointer}
                  onClick={() => addHabit(preset.name, preset.icon)}
                  className={clsx(
                    'no-drag flex items-center justify-center whitespace-nowrap rounded-lg border border-black/10 bg-white/55 font-medium text-zinc-800 transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] dark:border-white/10 dark:bg-white/5 dark:text-zinc-100 dark:hover:border-[var(--accent)]/60 dark:hover:bg-white/10',
                    isWide ? 'gap-1 px-2 py-1.5 text-xs' : 'gap-0.5 px-1 py-1 text-[11px]',
                  )}
                >
                  <span aria-hidden="true" className="shrink-0 text-[11px] leading-none">
                    {preset.icon}
                  </span>
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul data-testid="habit-widget-list" className="flex flex-col gap-0.5">
            {habits.map((habit) => {
              const checkedToday = habit.checkIns.includes(todayKey);
              const streak = computeCurrentStreak(habit.checkIns, now);
              const checkInSet = new Set(habit.checkIns);

              if (showManageControls) {
                const editValue = renameDrafts[habit.id] ?? habit.name;
                return (
                  <li
                    key={habit.id}
                    data-testid="habit-widget-item"
                    className="flex items-center gap-1.5 rounded-lg px-1 py-0.5"
                  >
                    <span aria-hidden="true" className="shrink-0 text-xs leading-none">
                      {habit.icon}
                    </span>
                    <input
                      type="text"
                      data-testid={`habit-rename-input-${habit.id}`}
                      aria-label={`重命名 ${habit.name}`}
                      value={editValue}
                      onChange={(event) =>
                        setRenameDrafts((prev) => ({
                          ...prev,
                          [habit.id]: event.target.value,
                        }))
                      }
                      onBlur={() => commitRename(habit.id, habit.name)}
                      onKeyDown={(event) => handleRenameKeyDown(event, habit.id, habit.name)}
                      onMouseDown={stopPointer}
                      onTouchStart={stopPointer}
                      className="no-drag h-6 min-w-0 flex-1 rounded-md border border-black/10 bg-white/70 px-1.5 text-xs text-zinc-800 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      data-testid={`habit-delete-${habit.id}`}
                      aria-label={`删除 ${habit.name}`}
                      title={`删除 ${habit.name}`}
                      onMouseDown={stopPointer}
                      onTouchStart={stopPointer}
                      onClick={() => removeHabit(habit.id)}
                      className="no-drag flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-red-500/15 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              }

              return (
                <li
                  key={habit.id}
                  data-testid="habit-widget-item"
                  className="flex items-center gap-2 rounded-lg px-1 py-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <button
                    type="button"
                    data-testid={`habit-row-${habit.id}`}
                    aria-label={
                      checkedToday
                        ? `取消今日 ${habit.name} 打卡`
                        : `今日 ${habit.name} 打卡`
                    }
                    aria-pressed={checkedToday}
                    onMouseDown={stopPointer}
                    onTouchStart={stopPointer}
                    onClick={() => toggleHabitCheckIn(habit.id, todayKey)}
                    className="no-drag flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span
                      className={clsx(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                        checkedToday
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-zinc-400/70 bg-white/75 text-transparent dark:border-zinc-500 dark:bg-zinc-800/80',
                      )}
                    >
                      <Check size={9} strokeWidth={3} />
                    </span>
                    <span aria-hidden="true" className="shrink-0 text-xs leading-none">
                      {habit.icon}
                    </span>
                    <span
                      className={clsx(
                        'min-w-0 flex-1 truncate text-xs font-medium',
                        checkedToday
                          ? 'text-zinc-500 dark:text-zinc-400'
                          : 'text-zinc-800 dark:text-zinc-100',
                      )}
                      title={habit.name}
                    >
                      {habit.name}
                    </span>
                    {!isWide && streak > 0 && (
                      <span
                        data-testid={`habit-streak-${habit.id}`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"
                      >
                        <Flame size={9} />
                        {streak}天
                      </span>
                    )}
                  </button>

                  {isWide && (
                    <>
                      <span
                        data-testid={`habit-streak-${habit.id}`}
                        className={clsx(
                          'inline-flex w-10 shrink-0 items-center justify-end gap-0.5 text-[11px] font-semibold tabular-nums',
                          streak > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-400 dark:text-zinc-500',
                        )}
                      >
                        {streak > 0 && <Flame size={11} className="shrink-0" />}
                        {streak}天
                      </span>
                      <div
                        data-testid={`habit-dots-${habit.id}`}
                        className="grid w-[122px] shrink-0 grid-cols-7 place-items-center gap-1"
                      >
                        {last7Days.map((dayKey) => {
                          const isChecked = checkInSet.has(dayKey);
                          const isToday = dayKey === todayKey;
                          return (
                            <span
                              key={dayKey}
                              data-testid={`habit-dot-${habit.id}-${dayKey}`}
                              data-checked={isChecked ? 'true' : 'false'}
                              title={`${dayKey} ${isChecked ? '已打卡' : '未打卡'}`}
                              className={clsx(
                                'h-3 w-3 rounded-full transition-colors',
                                isChecked
                                  ? 'bg-[var(--accent)]'
                                  : 'bg-black/10 dark:bg-white/15',
                                isToday && 'ring-1 ring-[var(--accent)]/60 ring-offset-1 ring-offset-transparent',
                              )}
                            />
                          );
                        })}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Inline quick-add */}
      <form
        onSubmit={handleSubmit}
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
        className="no-drag flex shrink-0 items-center gap-1"
      >
        <input
          type="text"
          data-testid="habit-widget-input"
          aria-label="添加习惯"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          placeholder={isWide ? '添加习惯，回车确认…' : '添加习惯…'}
          className="no-drag h-6 min-w-0 flex-1 rounded-lg border border-black/10 bg-white/60 px-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-white/10 dark:bg-black/25 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <button
          type="submit"
          data-testid="habit-widget-add-btn"
          aria-label="添加习惯"
          disabled={draft.trim().length === 0}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          className="no-drag flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-all hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={12} />
        </button>
      </form>
    </div>
  );
}
