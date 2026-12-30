import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eraser,
  Link2,
  Pause,
  Pencil,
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
import {
  DEFAULT_NOTE_ID,
  MAX_NOTE_TITLE_LENGTH,
  createDefaultNoteItem,
} from '../store/migrations';
import { NOTE_TINT_OPTIONS, getNoteTintOption } from '../widgets/notes/noteTints';
import { toast } from '../store/toastStore';
import { SegmentedControl } from './settings/ui/SegmentedControl';
import { SettingsSection } from './settings/ui/SettingsSection';
import { SettingsCard } from './settings/ui/SettingsCard';
import { SettingsRow } from './settings/ui/SettingsRow';
import { SettingsBlock } from './settings/ui/SettingsBlock';
import { Switch } from './settings/ui/Switch';
import { HintText } from './settings/ui/HintText';
import { inputClass, smallButtonClass } from './settings/ui/styles';
import {
  formatPomodoroDisplay,
  getPhaseLabel,
  getRecentPomodoroHistory,
} from '../widgets/pomodoro/pomodoroTimer';
import {
  AMBIENT_SOUND_OPTIONS,
  playPomodoroChime,
  unlockPomodoroAudio,
} from '../widgets/pomodoro/pomodoroAudio';
import { usePomodoroTicker } from '../hooks/usePomodoroTicker';
import {
  PRODUCTIVITY_TAB_EVENT,
  PRODUCTIVITY_TAB_KEY,
  openProductivityTab,
  type ProductivityTab,
} from './productivityNavigation';
import {
  Z_INDEX,
  isImeComposingEvent,
  markEscapeEventHandled,
  useOverlayEscape,
} from '../utils/overlayGuard';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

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
    updateTodoText,
    reorderTodo,
    toggleTodo,
    removeTodo,
    clearCompletedTodos,
    promoteTodoToFocus,
  } = useLayoutStore(
    useShallow((state) => ({
      dailyFocus: state.productivity.dailyFocus,
      dailyFocusCompleted: state.productivity.dailyFocusCompleted,
      todos: state.productivity.todos,
      setDailyFocus: state.setDailyFocus,
      toggleDailyFocusCompleted: state.toggleDailyFocusCompleted,
      addTodo: state.addTodo,
      updateTodoText: state.updateTodoText,
      reorderTodo: state.reorderTodo,
      toggleTodo: state.toggleTodo,
      removeTodo: state.removeTodo,
      clearCompletedTodos: state.clearCompletedTodos,
      promoteTodoToFocus: state.promoteTodoToFocus,
    })),
  );

  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const cancelEditRef = useRef(false);
  const completedCount = todos.filter((item) => item.completed).length;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    addTodo(draft);
    setDraft('');
  };

  const startEditing = (id: string, text: string) => {
    cancelEditRef.current = false;
    setEditingId(id);
    setEditingText(text);
  };

  const cancelEditing = () => {
    cancelEditRef.current = true;
    setEditingId(null);
    setEditingText('');
  };

  const commitEditing = (id: string) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    const trimmed = editingText.trim();
    if (trimmed) {
      updateTodoText(id, trimmed);
    }
    setEditingId(null);
    setEditingText('');
  };

  const handlePromoteFocus = (id: string) => {
    promoteTodoToFocus(id);
    toast('已设为今日专注');
  };

  const handleStartPomodoro = (id: string) => {
    unlockPomodoroAudio();
    promoteTodoToFocus(id, { startPomodoro: true });
    openProductivityTab('pomodoro');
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
              {todos.map((item, index) => {
                const isEditing = editingId === item.id;
                if (isEditing) {
                  return (
                    <li
                      key={item.id}
                      data-testid="todo-item"
                      className="flex flex-col gap-1 rounded-xl bg-white/80 px-2 py-2 dark:bg-white/10"
                    >
                      <input
                        data-testid={`todo-edit-input-${item.id}`}
                        type="text"
                        autoFocus
                        value={editingText}
                        aria-label={`编辑待办 ${item.text}`}
                        onChange={(event) => setEditingText(event.target.value)}
                        onBlur={() => commitEditing(item.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !isImeComposingEvent(event.nativeEvent)) {
                            event.preventDefault();
                            commitEditing(item.id);
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            markEscapeEventHandled(event.nativeEvent);
                            cancelEditing();
                          }
                        }}
                        className={clsx(inputClass, 'py-1.5')}
                      />
                      <span className="text-right text-[11px] text-zinc-400 dark:text-zinc-500">
                        Enter 保存 · Esc 取消
                      </span>
                    </li>
                  );
                }

                return (
                  <li
                    key={item.id}
                    data-testid="todo-item"
                    onKeyDown={(event) => {
                      if (event.altKey && event.key === 'ArrowUp') {
                        event.preventDefault();
                        reorderTodo(item.id, 'up');
                      } else if (event.altKey && event.key === 'ArrowDown') {
                        event.preventDefault();
                        reorderTodo(item.id, 'down');
                      }
                    }}
                    className="group flex min-w-0 items-center gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-white/70 focus-within:bg-white/70 dark:hover:bg-white/5 dark:focus-within:bg-white/5"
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
                      data-testid={`todo-text-${item.id}`}
                      title={item.text}
                      onDoubleClick={() => startEditing(item.id, item.text)}
                      className={clsx(
                        'min-w-0 flex-1 cursor-text truncate text-sm',
                        item.completed
                          ? 'text-zinc-400 line-through dark:text-zinc-500'
                          : 'text-zinc-800 dark:text-zinc-100',
                      )}
                    >
                      {item.text}
                    </span>
                    <div className="flex max-w-0 shrink-0 items-center gap-0.5 overflow-hidden opacity-0 transition-opacity group-hover:max-w-[240px] group-hover:opacity-100 group-focus-within:max-w-[240px] group-focus-within:opacity-100">
                      <button
                        type="button"
                        data-testid={`todo-promote-focus-${item.id}`}
                        aria-label={`设为专注 ${item.text}`}
                        title="设为专注"
                        onClick={() => handlePromoteFocus(item.id)}
                        className="whitespace-nowrap rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)] transition-colors hover:brightness-95 dark:bg-[var(--accent)]/25 dark:text-indigo-200"
                      >
                        设为专注
                      </button>
                      <button
                        type="button"
                        data-testid={`todo-start-pomodoro-${item.id}`}
                        aria-label={`开始番茄 ${item.text}`}
                        title="开始番茄"
                        onClick={() => handleStartPomodoro(item.id)}
                        className="whitespace-nowrap rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-white hover:text-[var(--accent)] dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white"
                      >
                        开始番茄
                      </button>
                      <button
                        type="button"
                        data-testid={`todo-edit-${item.id}`}
                        aria-label={`编辑 ${item.text}`}
                        title="编辑"
                        onClick={() => startEditing(item.id, item.text)}
                        className="shrink-0 rounded-lg p-1 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        data-testid={`todo-move-up-${item.id}`}
                        aria-label={`上移 ${item.text}`}
                        title="上移"
                        disabled={index === 0}
                        onClick={() => reorderTodo(item.id, 'up')}
                        className="shrink-0 rounded-lg p-1 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        data-testid={`todo-move-down-${item.id}`}
                        aria-label={`下移 ${item.text}`}
                        title="下移"
                        disabled={index === todos.length - 1}
                        onClick={() => reorderTodo(item.id, 'down')}
                        className="shrink-0 rounded-lg p-1 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        data-testid={`todo-delete-${item.id}`}
                        aria-label={`删除 ${item.text}`}
                        title="删除"
                        onClick={() => removeTodo(item.id)}
                        className="shrink-0 rounded-lg p-1 text-zinc-400 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </li>
                );
              })}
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
  const {
    noteItems,
    activeNoteId,
    legacyNotes,
    createNote,
    updateNote,
    deleteNote,
    setActiveNoteId,
  } = useLayoutStore(
    useShallow((state) => ({
      noteItems: state.productivity.noteItems,
      activeNoteId: state.productivity.activeNoteId,
      legacyNotes: state.productivity.notes,
      createNote: state.createNote,
      updateNote: state.updateNote,
      deleteNote: state.deleteNote,
      setActiveNoteId: state.setActiveNoteId,
    })),
  );

  const resolvedItems =
    Array.isArray(noteItems) && noteItems.length > 0
      ? noteItems
      : [createDefaultNoteItem(legacyNotes)];
  const primaryNote =
    resolvedItems.find((item) => item.id === DEFAULT_NOTE_ID) ?? resolvedItems[0];
  const activeNote =
    resolvedItems.find((item) => item.id === activeNoteId) ?? primaryNote;
  const activeContent =
    activeNote.id === DEFAULT_NOTE_ID && activeNote.content === '' && legacyNotes.length > 0
      ? legacyNotes
      : activeNote.content;
  const activeTint = getNoteTintOption(activeNote.tint);
  const canDelete = resolvedItems.length > 1;

  const handleCopyNotes = async () => {
    if (activeContent.length === 0) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeContent);
      } else {
        const temp = document.createElement('textarea');
        temp.value = activeContent;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      toast('已复制便签内容');
    } catch {
      toast('复制失败，请手动复制', { tone: 'error' });
    }
  };

  const handleClearNotes = () => {
    if (activeContent.length === 0) return;
    const targetId = activeNote.id;
    const snapshot = activeContent;
    updateNote(targetId, { content: '' });
    toast('已清空便签', {
      actionLabel: '撤销',
      onAction: () => updateNote(targetId, { content: snapshot }),
    });
  };

  const handleCreateNote = () => {
    createNote();
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="便签列表" testId="productivity-section-note-list">
        <SettingsCard className="gap-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              共 {resolvedItems.length} 条便签
            </span>
            <button
              type="button"
              data-testid="notes-create-btn"
              onClick={handleCreateNote}
              className={clsx(
                smallButtonClass,
                'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95 dark:bg-[var(--accent)]/20 dark:text-indigo-200',
              )}
            >
              <Plus size={13} />
              <span>新建便签</span>
            </button>
          </div>
          <div
            data-testid="notes-switcher"
            role="tablist"
            aria-label="切换便签"
            className="flex flex-wrap gap-1.5"
          >
            {resolvedItems.map((item) => {
              const selected = item.id === activeNote.id;
              const itemTint = getNoteTintOption(item.tint);
              const label = item.title.trim() || '未命名便签';
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`notes-item-${item.id}`}
                  data-note-tint={item.tint}
                  onClick={() => setActiveNoteId(item.id)}
                  className={clsx(
                    'inline-flex max-w-[168px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] dark:bg-[var(--accent)]/25 dark:text-indigo-100'
                      : 'border-black/10 bg-white/65 text-zinc-700 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10',
                  )}
                >
                  <span className={clsx('h-2 w-2 shrink-0 rounded-full', itemTint.dotClass)} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="快速便签" testId="productivity-section-notes">
        <SettingsCard className={clsx('gap-3 p-3.5', activeTint.cardOverlayClass)}>
          <SettingsBlock label="标题" htmlFor="drawer-note-title">
            <input
              id="drawer-note-title"
              data-testid="notes-title-input"
              type="text"
              value={activeNote.title}
              maxLength={MAX_NOTE_TITLE_LENGTH}
              placeholder="未命名便签"
              onChange={(event) => updateNote(activeNote.id, { title: event.target.value })}
              className={clsx(inputClass, 'py-2')}
            />
          </SettingsBlock>

          <SettingsBlock label="玻璃底色">
            <div
              data-testid="notes-tint-picker"
              role="group"
              aria-label="选择便签玻璃底色"
              className="flex flex-wrap items-center gap-2"
            >
              {NOTE_TINT_OPTIONS.map((option) => {
                const selected = activeNote.tint === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`notes-tint-${option.id}`}
                    aria-label={`底色：${option.label}`}
                    aria-pressed={selected}
                    onClick={() => updateNote(activeNote.id, { tint: option.id })}
                    className={clsx(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors',
                      selected
                        ? 'border-[var(--accent)] bg-white/90 font-medium text-zinc-900 dark:bg-white/15 dark:text-white'
                        : 'border-black/10 bg-white/55 text-zinc-600 hover:bg-white/85 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10',
                    )}
                  >
                    <span className={clsx('h-3 w-3 rounded-full border', option.swatchClass)} />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </SettingsBlock>
        </SettingsCard>

        <SettingsBlock
          hint="本地自动保存，随时记录想法与草稿"
          footer={
            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="notes-copy-btn"
                  disabled={activeContent.length === 0}
                  onClick={() => void handleCopyNotes()}
                  className={clsx(
                    smallButtonClass,
                    'disabled:cursor-not-allowed disabled:opacity-40',
                  )}
                >
                  <Copy size={13} />
                  <span>复制便签</span>
                </button>
                <button
                  type="button"
                  data-testid="notes-clear-btn"
                  disabled={activeContent.length === 0}
                  onClick={handleClearNotes}
                  className={clsx(
                    smallButtonClass,
                    'hover:text-rose-600 dark:hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-40',
                  )}
                >
                  <Eraser size={13} />
                  <span>清空</span>
                </button>
                <button
                  type="button"
                  data-testid="notes-delete-btn"
                  disabled={!canDelete}
                  title={canDelete ? '删除当前便签' : '至少保留一条便签'}
                  onClick={() => deleteNote(activeNote.id)}
                  className={clsx(
                    smallButtonClass,
                    'hover:text-rose-600 dark:hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-40',
                  )}
                >
                  <Trash2 size={13} />
                  <span>删除</span>
                </button>
              </div>
              <span
                data-testid="notes-char-count"
                className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500"
              >
                {activeContent.length} 字
              </span>
            </div>
          }
        >
          <textarea
            data-testid="notes-textarea"
            value={activeContent}
            onChange={(event) => updateNote(activeNote.id, { content: event.target.value })}
            placeholder="随手记下想法、链接或临时草稿…"
            rows={10}
            className={clsx(
              inputClass,
              'min-h-[220px] resize-y leading-relaxed',
              activeTint.textareaTintClass,
            )}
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
  const [historyNowMs, setHistoryNowMs] = useState(() => Date.now());

  useEffect(() => {
    const syncDate = () => setHistoryNowMs(Date.now());
    const interval = window.setInterval(syncDate, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') syncDate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const recentHistory = getRecentPomodoroHistory(pomodoro.history, historyNowMs);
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
        <SettingsCard testId="pomodoro-history-card" className="gap-2.5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">近 7 天专注</span>
            <span
              data-testid="pomodoro-history-summary"
              className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
            >
              {recentHistory.totalSessions} 次 · {recentHistory.totalMinutes} 分钟
            </span>
          </div>
          <div
            data-testid="pomodoro-history-bars"
            className="grid h-14 grid-cols-7 items-end gap-2 pt-1"
          >
            {recentHistory.days.map((day) => {
              const barHeightPx =
                day.count === 0
                  ? 6
                  : Math.max(10, Math.round((day.count / Math.max(1, recentHistory.maxCount)) * 32));
              const tooltip = `${day.dateKey}（${day.weekdayLabel}）：${day.count} 次 · ${day.minutes} 分钟`;
              return (
                <div
                  key={day.dateKey}
                  data-testid={`pomodoro-history-day-${day.dateKey}`}
                  data-count={day.count}
                  data-minutes={day.minutes}
                  title={tooltip}
                  aria-label={tooltip}
                  className="flex h-full flex-col items-center justify-end gap-1"
                >
                  <div
                    style={{ height: `${barHeightPx}px` }}
                    className={clsx(
                      'w-2.5 rounded-full transition-all',
                      day.count === 0
                        ? 'bg-zinc-300/70 dark:bg-zinc-700/80'
                        : day.isToday
                          ? 'bg-[var(--accent)]'
                          : 'bg-[var(--accent)]/55',
                    )}
                  />
                  <span
                    className={clsx(
                      'text-[11px] leading-none',
                      day.isToday
                        ? 'font-medium text-zinc-800 dark:text-zinc-100'
                        : 'text-zinc-500 dark:text-zinc-400',
                    )}
                  >
                    {day.weekdayLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </SettingsCard>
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
  const isCommandPaletteOpen = useLayoutStore((state) => state.isCommandPaletteOpen);
  const isAddShortcutOpen = useLayoutStore((state) => state.isAddShortcutOpen);
  const isDeletePageDialogOpen = useLayoutStore((state) => state.isDeletePageDialogOpen);
  const isShortcutHelpOpen = useLayoutStore((state) => state.isShortcutHelpOpen);
  const [tab, setTab] = useState<ProductivityTab>(readTab);
  const drawerRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(drawerRef, isProductivityOpen, {
    paused:
      isCommandPaletteOpen || isAddShortcutOpen || isDeletePageDialogOpen || isShortcutHelpOpen,
  });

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
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="productivity-drawer-title"
        tabIndex={-1}
        data-testid="productivity-drawer"
        data-overlay-surface
        className="flex h-full w-[440px] flex-col border-l border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)] backdrop-blur-[length:var(--glass-blur)] focus:outline-none"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="productivity-drawer-title" className="text-xl font-bold text-zinc-800 dark:text-white">
            效率面板
          </h2>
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
