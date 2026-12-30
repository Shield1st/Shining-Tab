import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Link2,
  ListPlus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore, type PomodoroPhase } from '../store/layoutStore';
import { toast } from '../store/toastStore';
import { SegmentedControl } from './settings/ui/SegmentedControl';
import { SettingsSection } from './settings/ui/SettingsSection';
import { SettingsCard } from './settings/ui/SettingsCard';
import { SettingsRow } from './settings/ui/SettingsRow';
import { SettingsBlock } from './settings/ui/SettingsBlock';
import { Switch } from './settings/ui/Switch';
import { HintText } from './settings/ui/HintText';
import { inputClass, smallButtonClass } from './settings/ui/styles';
import { appendChecklistLine, parseChecklistLines } from '../widgets/notes/markdownChecklist';
import { formatPomodoroDisplay, getPhaseLabel } from '../widgets/pomodoro/pomodoroTimer';
import {
  AMBIENT_SOUND_OPTIONS,
  playPomodoroChime,
  unlockPomodoroAudio,
} from '../widgets/pomodoro/pomodoroAudio';
import { usePomodoroTicker } from '../hooks/usePomodoroTicker';
import {
  PRODUCTIVITY_TAB_EVENT,
  PRODUCTIVITY_TAB_KEY,
  type ProductivityTab,
} from './productivityNavigation';
import { Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';

const TABS: { id: ProductivityTab; name: string }[] = [
  { id: 'todo', name: '待办' },
  { id: 'notes', name: '便签' },
  { id: 'pomodoro', name: '专注' },
];

const POMODORO_PHASE_OPTIONS: { id: PomodoroPhase; name: string }[] = [
  { id: 'focus', name: '专注' },
  { id: 'shortBreak', name: '短休' },
  { id: 'longBreak', name: '长休' },
];

const readTab = (): ProductivityTab => {
  try {
    const value = localStorage.getItem(PRODUCTIVITY_TAB_KEY);
    if (value && TABS.some((item) => item.id === value)) {
      return value as ProductivityTab;
    }
  } catch {
    // Fall back to default tab.
  }
  return 'todo';
};

function TodoTabView() {
  const {
    dailyFocus,
    dailyFocusCompleted,
    todos,
    setDailyFocus,
    toggleDailyFocusCompleted,
    addTodo,
    toggleTodo,
    removeTodo,
    clearCompletedTodos,
  } = useLayoutStore(
    useShallow((state) => ({
      dailyFocus: state.productivity.dailyFocus,
      dailyFocusCompleted: state.productivity.dailyFocusCompleted,
      todos: state.productivity.todos,
      setDailyFocus: state.setDailyFocus,
      toggleDailyFocusCompleted: state.toggleDailyFocusCompleted,
      addTodo: state.addTodo,
      toggleTodo: state.toggleTodo,
      removeTodo: state.removeTodo,
      clearCompletedTodos: state.clearCompletedTodos,
    })),
  );

  const [draft, setDraft] = useState('');
  const completedCount = todos.filter((item) => item.completed).length;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    addTodo(draft);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="今日专注" testId="productivity-section-focus">
        <SettingsCard>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="daily-focus-toggle"
              aria-label={dailyFocusCompleted ? '取消完成今日专注' : '标记今日专注已完成'}
              aria-pressed={dailyFocusCompleted}
              disabled={dailyFocus.trim().length === 0}
              onClick={toggleDailyFocusCompleted}
              className={clsx(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-40',
                dailyFocusCompleted
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-zinc-300 bg-white/80 text-transparent hover:border-[var(--accent)] dark:border-zinc-600 dark:bg-zinc-800',
              )}
            >
              <Check size={13} strokeWidth={3} />
            </button>
            <input
              data-testid="daily-focus-input"
              type="text"
              value={dailyFocus}
              onChange={(event) => setDailyFocus(event.target.value)}
              placeholder="写下今天最重要的一件事…"
              className={clsx(
                inputClass,
                'py-2',
                dailyFocusCompleted && 'text-zinc-400 line-through dark:text-zinc-500',
              )}
            />
            {dailyFocus.length > 0 && (
              <button
                type="button"
                aria-label="清空今日专注"
                onClick={() => setDailyFocus('')}
                className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-600 dark:hover:bg-white/10 dark:hover:text-zinc-200"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="待办清单" testId="productivity-section-todos">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            data-testid="todo-input"
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="添加一条待办，回车确认"
            className={clsx(inputClass, 'flex-1')}
          />
          <button
            type="submit"
            data-testid="todo-add-btn"
            disabled={draft.trim().length === 0}
            className="flex h-10 shrink-0 items-center gap-1 rounded-[10px] bg-[var(--accent)] px-3.5 text-sm font-medium text-white transition-all hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={16} />
            <span>添加</span>
          </button>
        </form>

        {todos.length === 0 ? (
          <SettingsCard testId="todo-empty-state">
            <p className="py-3 text-center text-sm text-zinc-500 dark:text-zinc-400">
              还没有待办事项，添加一条开始今天的工作。
            </p>
          </SettingsCard>
        ) : (
          <SettingsCard className="gap-1.5 p-2.5">
            <ul className="flex flex-col gap-1" data-testid="todo-list">
              {todos.map((item) => (
                <li
                  key={item.id}
                  data-testid="todo-item"
                  className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-white/70 dark:hover:bg-white/5"
                >
                  <button
                    type="button"
                    data-testid={`todo-toggle-${item.id}`}
                    aria-label={item.completed ? `取消完成 ${item.text}` : `完成 ${item.text}`}
                    aria-pressed={item.completed}
                    onClick={() => toggleTodo(item.id)}
                    className={clsx(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                      item.completed
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-zinc-300 bg-white/80 text-transparent hover:border-[var(--accent)] dark:border-zinc-600 dark:bg-zinc-800',
                    )}
                  >
                    <Check size={13} strokeWidth={3} />
                  </button>
                  <span
                    className={clsx(
                      'min-w-0 flex-1 break-words text-sm',
                      item.completed
                        ? 'text-zinc-400 line-through dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-100',
                    )}
                  >
                    {item.text}
                  </span>
                  <button
                    type="button"
                    data-testid={`todo-delete-${item.id}`}
                    aria-label={`删除 ${item.text}`}
                    onClick={() => removeTodo(item.id)}
                    className="shrink-0 rounded-lg p-1 text-zinc-400 opacity-70 transition-colors hover:bg-rose-500/10 hover:text-rose-500 hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </SettingsCard>
        )}

        {todos.length > 0 && (
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              已完成 {completedCount} / {todos.length}
            </span>
            {completedCount > 0 && (
              <button
                type="button"
                data-testid="todo-clear-completed"
                onClick={clearCompletedTodos}
                className={smallButtonClass}
              >
                清理已完成
              </button>
            )}
          </div>
        )}
      </SettingsSection>
    </div>
  );
}

function NotesTabView() {
  const notes = useLayoutStore((state) => state.productivity.notes);
  const setNotes = useLayoutStore((state) => state.setNotes);
  const toggleNoteCheckbox = useLayoutStore((state) => state.toggleNoteCheckbox);

  const checklistItems = useMemo(() => parseChecklistLines(notes), [notes]);

  return (
    <div className="flex flex-col gap-6">
      {checklistItems.length > 0 && (
        <SettingsSection title="清单快捷勾选" testId="notes-checklist-section">
          <SettingsCard className="gap-1.5 p-2.5">
            {checklistItems.map((item) => (
              <button
                key={item.lineIndex}
                type="button"
                data-testid={`note-checkbox-${item.lineIndex}`}
                aria-pressed={item.checked}
                onClick={() => toggleNoteCheckbox(item.lineIndex)}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/70 dark:hover:bg-white/5"
              >
                <span
                  className={clsx(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                    item.checked
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-zinc-300 bg-white/80 text-transparent dark:border-zinc-600 dark:bg-zinc-800',
                  )}
                >
                  <Check size={11} strokeWidth={3} />
                </span>
                <span
                  className={clsx(
                    'min-w-0 flex-1 break-words',
                    item.checked
                      ? 'text-zinc-400 line-through dark:text-zinc-500'
                      : 'text-zinc-800 dark:text-zinc-100',
                  )}
                >
                  {item.label || '未命名清单项'}
                </span>
              </button>
            ))}
          </SettingsCard>
        </SettingsSection>
      )}

      <SettingsSection title="快速便签" testId="productivity-section-notes">
        <SettingsBlock
          hint="本地自动保存，支持使用 - [ ] 编写可勾选清单"
          footer={
            <div className="mt-2 flex items-center justify-between">
              <button
                type="button"
                data-testid="notes-insert-checkbox"
                onClick={() => setNotes(appendChecklistLine(notes))}
                className={smallButtonClass}
              >
                <ListPlus size={14} />
                <span>插入清单项</span>
              </button>
              <span className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                {notes.length} 字
              </span>
            </div>
          }
        >
          <textarea
            data-testid="notes-textarea"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={'随手记录想法或待办…\n例如：\n- [ ] 整理今日工作要点'}
            rows={11}
            className={clsx(inputClass, 'min-h-[240px] resize-y leading-relaxed')}
          />
        </SettingsBlock>
      </SettingsSection>
    </div>
  );
}

function PomodoroTabView() {
  const {
    dailyFocus,
    pomodoro,
    settings,
    startPomodoroTimer,
    pausePomodoroTimer,
    resetPomodoroTimer,
    switchPomodoroPhase,
    skipPomodoroPhase,
    setPomodoroFocusLabel,
    setWidgetSettings,
  } = useLayoutStore(
    useShallow((state) => ({
      dailyFocus: state.productivity.dailyFocus,
      pomodoro: state.productivity.pomodoro,
      settings: state.widgets.pomodoro,
      startPomodoroTimer: state.startPomodoroTimer,
      pausePomodoroTimer: state.pausePomodoroTimer,
      resetPomodoroTimer: state.resetPomodoroTimer,
      switchPomodoroPhase: state.switchPomodoroPhase,
      skipPomodoroPhase: state.skipPomodoroPhase,
      setPomodoroFocusLabel: state.setPomodoroFocusLabel,
      setWidgetSettings: state.setWidgetSettings,
    })),
  );

  const remainingMs = usePomodoroTicker();
  const displayTime = formatPomodoroDisplay(remainingMs, settings.calmMode);
  const phaseName = getPhaseLabel(pomodoro.phase);
  const trimmedDailyFocus = dailyFocus.trim();
  const canSyncDailyFocus =
    trimmedDailyFocus.length > 0 && pomodoro.focusLabel.trim() !== trimmedDailyFocus;
  const statusSubtitle =
    pomodoro.status === 'running'
      ? `${phaseName}进行中`
      : pomodoro.status === 'paused'
        ? `${phaseName}已暂停`
        : `准备开始${phaseName}`;

  const handleToggle = () => {
    if (pomodoro.status === 'running') {
      pausePomodoroTimer();
    } else {
      unlockPomodoroAudio();
      startPomodoroTimer();
    }
  };

  const handleSkip = () => {
    const completed = skipPomodoroPhase();
    if (completed === 'focus') {
      toast('已记入一次专注，休息一下吧', { tone: 'info' });
    } else {
      toast('已切回专注阶段', { tone: 'info' });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="番茄钟" testId="productivity-section-pomodoro">
        <SegmentedControl
          value={pomodoro.phase}
          options={POMODORO_PHASE_OPTIONS}
          onChange={(phase) => switchPomodoroPhase(phase)}
          testIdPrefix="pomodoro-phase"
          ariaLabel="番茄钟阶段"
        />

        <SettingsCard className="items-center py-6 text-center">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{statusSubtitle}</p>
          <div
            data-testid="pomodoro-display"
            className="text-5xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-white"
          >
            {displayTime}
          </div>

          <input
            data-testid="pomodoro-label-input"
            type="text"
            value={pomodoro.focusLabel}
            onChange={(event) => setPomodoroFocusLabel(event.target.value)}
            placeholder={
              trimmedDailyFocus.length > 0
                ? `默认沿用今日专注：${trimmedDailyFocus}`
                : '当前专注事项（可选）'
            }
            className={clsx(inputClass, 'mt-1 text-center')}
          />

          {canSyncDailyFocus && (
            <button
              type="button"
              data-testid="pomodoro-sync-daily-focus"
              onClick={() => setPomodoroFocusLabel(trimmedDailyFocus)}
              title={`同步今日专注：${trimmedDailyFocus}`}
              className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/5 px-2.5 py-1 text-xs text-zinc-600 transition-colors hover:bg-black/10 hover:text-zinc-900 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white"
            >
              <Link2 size={12} className="shrink-0" />
              <span className="truncate">同步今日专注：{trimmedDailyFocus}</span>
            </button>
          )}

          <div className="mt-2 flex w-full items-center justify-center gap-2">
            <button
              type="button"
              data-testid="pomodoro-toggle-btn"
              onClick={handleToggle}
              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 text-sm font-medium text-white transition-all hover:brightness-95"
            >
              {pomodoro.status === 'running' ? (
                <>
                  <Pause size={16} />
                  <span>暂停</span>
                </>
              ) : (
                <>
                  <Play size={16} />
                  <span>{pomodoro.status === 'paused' ? '继续' : `开始${phaseName}`}</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="pomodoro-reset-btn"
              aria-label="重置计时"
              title="重置计时"
              onClick={() => resetPomodoroTimer()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white/80 text-zinc-700 transition-colors hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              data-testid="pomodoro-skip-btn"
              aria-label="跳过当前阶段"
              title="跳过当前阶段"
              onClick={handleSkip}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white/80 text-zinc-700 transition-colors hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <SkipForward size={16} />
            </button>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="状态与显示" testId="productivity-section-pomodoro-meta">
        <SettingsRow
          label="今日已完成专注"
          control={
            <span
              data-testid="pomodoro-completed-count"
              className="text-sm font-semibold tabular-nums text-[var(--accent)]"
            >
              {pomodoro.completedToday} 次
            </span>
          }
        />
        <SettingsRow
          label="极简计时显示"
          htmlFor="drawer-pomodoro-calm-mode"
          control={
            <Switch
              id="drawer-pomodoro-calm-mode"
              checked={settings.calmMode}
              onChange={(calmMode) => setWidgetSettings({ pomodoro: { calmMode } })}
            />
          }
        />
        <HintText>开启后仅显示剩余分钟数（如 25m），减少倒计时压迫感。</HintText>
      </SettingsSection>

      <SettingsSection title="专注音效" testId="productivity-section-pomodoro-audio">
        <SettingsRow
          label="阶段结束提示音"
          htmlFor="drawer-pomodoro-sound-enabled"
          control={
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="pomodoro-chime-preview"
                onClick={() => {
                  unlockPomodoroAudio();
                  playPomodoroChime('focus', settings.audioVolume);
                }}
                className={smallButtonClass}
              >
                <Volume2 size={14} />
                <span>试听</span>
              </button>
              <Switch
                id="drawer-pomodoro-sound-enabled"
                testId="drawer-pomodoro-sound-enabled"
                checked={settings.soundEnabled}
                onChange={(soundEnabled) => {
                  if (soundEnabled) unlockPomodoroAudio();
                  setWidgetSettings({ pomodoro: { soundEnabled } });
                }}
              />
            </div>
          }
        />

        <SettingsBlock label="专注白噪音">
          <SegmentedControl
            value={settings.ambientSound}
            options={AMBIENT_SOUND_OPTIONS}
            onChange={(ambientSound) => {
              if (ambientSound !== 'off') unlockPomodoroAudio();
              setWidgetSettings({ pomodoro: { ambientSound } });
            }}
            testIdPrefix="drawer-pomodoro-ambient"
            ariaLabel="专注白噪音"
          />
        </SettingsBlock>

        <SettingsBlock
          label="音量"
          htmlFor="drawer-pomodoro-volume"
          labelRight={`${settings.audioVolume}%`}
        >
          <input
            id="drawer-pomodoro-volume"
            data-testid="drawer-pomodoro-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.audioVolume}
            onChange={(event) =>
              setWidgetSettings({ pomodoro: { audioVolume: Number(event.target.value) } })
            }
            className="w-full accent-[var(--accent)]"
          />
        </SettingsBlock>
      </SettingsSection>
    </div>
  );
}

export function ProductivityDrawer() {
  const isProductivityOpen = useLayoutStore((state) => state.isProductivityOpen);
  const setProductivityOpen = useLayoutStore((state) => state.setProductivityOpen);
  const [tab, setTab] = useState<ProductivityTab>(readTab);

  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<ProductivityTab>).detail;
      if (TABS.some((item) => item.id === detail)) setTab(detail);
    };
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, onTab);
    return () => window.removeEventListener(PRODUCTIVITY_TAB_EVENT, onTab);
  }, []);

  useOverlayEscape('productivity-drawer', isProductivityOpen, () => {
    setProductivityOpen(false);
  });

  const selectTab = (next: ProductivityTab) => {
    setTab(next);
    try {
      localStorage.setItem(PRODUCTIVITY_TAB_KEY, next);
    } catch {
      // Ignore storage failures.
    }
  };

  if (!isProductivityOpen) return null;

  return (
    <div
      data-testid="productivity-backdrop"
      style={{ zIndex: Z_INDEX.drawer }}
      className="fixed inset-0 flex justify-end bg-black/20 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setProductivityOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="效率面板"
        data-testid="productivity-drawer"
        className="flex h-full w-[440px] flex-col border-l border-white/60 bg-white/85 p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)] backdrop-blur-[length:var(--glass-blur)] dark:border-white/10 dark:bg-zinc-900/80"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-800 dark:text-white">效率面板</h2>
          <button
            type="button"
            aria-label="关闭效率面板"
            onClick={() => setProductivityOpen(false)}
            className="rounded-full p-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={20} className="text-zinc-500" />
          </button>
        </div>

        <SegmentedControl
          className="mb-5"
          value={tab}
          options={TABS}
          onChange={selectTab}
          testIdPrefix="productivity-tab"
          ariaLabel="效率分栏"
          itemRole="tab"
          size="tab"
        />

        <div
          className="-mx-6 flex-1 overflow-y-auto pl-6 pr-4 [scrollbar-gutter:stable]"
          data-testid={`productivity-panel-${tab}`}
        >
          {tab === 'todo' && <TodoTabView />}
          {tab === 'notes' && <NotesTabView />}
          {tab === 'pomodoro' && <PomodoroTabView />}
        </div>
      </div>
    </div>
  );
}
