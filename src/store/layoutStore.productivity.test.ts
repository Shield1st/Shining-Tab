import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  useLayoutStore,
} from './layoutStore';
import { useToastStore } from './toastStore';
import { POMODORO_ALARM_NAME } from '../widgets/pomodoro/pomodoroTimer';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      contextMenuTarget: null,
      openFolderId: null,
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: { ...DEFAULT_POMODORO_SETTINGS },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
      ...overrides,
    },
    true,
  );
}

const BASE_TIME = new Date(2026, 4, 15, 9, 0, 0).getTime();

describe('layoutStore productivity actions', () => {
  let alarmsCreate: ReturnType<typeof vi.fn>;
  let alarmsClear: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME);
    alarmsCreate = vi.fn();
    alarmsClear = vi.fn();
    vi.stubGlobal('chrome', {
      alarms: {
        create: alarmsCreate,
        clear: alarmsClear,
      },
    });
    useToastStore.setState({ toasts: [] });
    resetStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('daily focus', () => {
    it('sets daily focus text and resets completion when cleared or whitespace-only', () => {
      const store = useLayoutStore.getState();

      store.setDailyFocus('完成核心重构');
      expect(useLayoutStore.getState().productivity.dailyFocus).toBe('完成核心重构');
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);

      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

      // Updating to another non-empty focus preserves completion state
      store.setDailyFocus('完成核心重构与验证');
      expect(useLayoutStore.getState().productivity.dailyFocus).toBe('完成核心重构与验证');
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

      // Whitespace-only or empty text resets dailyFocusCompleted to false
      store.setDailyFocus('   ');
      expect(useLayoutStore.getState().productivity.dailyFocus).toBe('   ');
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);

      store.setDailyFocus('重新设定');
      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

      store.setDailyFocus('');
      expect(useLayoutStore.getState().productivity.dailyFocus).toBe('');
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);
    });

    it('guards toggleDailyFocusCompleted when dailyFocus is blank', () => {
      const store = useLayoutStore.getState();

      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);

      store.setDailyFocus('   \t ');
      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);

      store.setDailyFocus('写测试');
      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);
    });
  });

  describe('todos', () => {
    it('adds trimmed todos and ignores empty or whitespace-only input', () => {
      const store = useLayoutStore.getState();

      store.addTodo('');
      store.addTodo('   \n\t  ');
      expect(useLayoutStore.getState().productivity.todos).toEqual([]);

      store.addTodo('  编写单元测试  ');
      vi.advanceTimersByTime(1000);
      store.addTodo('核对构建产物');

      const todos = useLayoutStore.getState().productivity.todos;
      expect(todos).toHaveLength(2);
      expect(todos[0]).toMatchObject({
        text: '编写单元测试',
        completed: false,
        createdAt: BASE_TIME,
      });
      expect(todos[0].id).toMatch(/^todo-/);
      expect(todos[1]).toMatchObject({
        text: '核对构建产物',
        completed: false,
        createdAt: BASE_TIME + 1000,
      });
      expect(todos[1].id).not.toBe(todos[0].id);
    });

    it('toggles, removes, and clears completed todos accurately', () => {
      const store = useLayoutStore.getState();
      store.addTodo('任务 A');
      store.addTodo('任务 B');
      store.addTodo('任务 C');

      const [a, b, c] = useLayoutStore.getState().productivity.todos;

      // toggleTodo flips target only and ignores unknown IDs
      store.toggleTodo(a.id);
      store.toggleTodo('todo-missing');
      expect(useLayoutStore.getState().productivity.todos.map((item) => item.completed)).toEqual([
        true,
        false,
        false,
      ]);

      store.toggleTodo(a.id);
      expect(useLayoutStore.getState().productivity.todos[0].completed).toBe(false);

      store.toggleTodo(a.id);
      store.toggleTodo(c.id);

      // removeTodo removes target only
      store.removeTodo(b.id);
      expect(useLayoutStore.getState().productivity.todos.map((item) => item.id)).toEqual([
        a.id,
        c.id,
      ]);

      // Add an incomplete item back before clearing completed
      store.addTodo('任务 D');
      const d = useLayoutStore.getState().productivity.todos[2];

      store.clearCompletedTodos();
      expect(useLayoutStore.getState().productivity.todos).toEqual([d]);
    });

    it('updates todo text with trimming and ignores empty or unknown updates', () => {
      const store = useLayoutStore.getState();
      store.addTodo('原始待办');
      const [item] = useLayoutStore.getState().productivity.todos;

      store.updateTodoText(item.id, '   ');
      expect(useLayoutStore.getState().productivity.todos[0].text).toBe('原始待办');

      store.updateTodoText(item.id, '  修改后的待办  ');
      expect(useLayoutStore.getState().productivity.todos[0].text).toBe('修改后的待办');

      store.updateTodoText('todo-missing', '忽略');
      expect(useLayoutStore.getState().productivity.todos).toHaveLength(1);
    });

    it('reorders todos up and down while clamping at list boundaries', () => {
      const store = useLayoutStore.getState();
      store.addTodo('第一条');
      store.addTodo('第二条');
      store.addTodo('第三条');
      const [t1, t2, t3] = useLayoutStore.getState().productivity.todos;

      // Boundary clamps
      store.reorderTodo(t1.id, 'up');
      store.reorderTodo(t3.id, 'down');
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([
        t1.id,
        t2.id,
        t3.id,
      ]);

      store.reorderTodo(t3.id, 'up');
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([
        t1.id,
        t3.id,
        t2.id,
      ]);

      store.reorderTodo(t1.id, 'down');
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([
        t3.id,
        t1.id,
        t2.id,
      ]);
    });

    it('restores deleted single todo and cleared completed todos at original indices via undo toast', () => {
      const store = useLayoutStore.getState();
      store.addTodo('任务 1');
      store.addTodo('任务 2');
      store.addTodo('任务 3');
      const [t1, t2, t3] = useLayoutStore.getState().productivity.todos;

      // Single delete + undo restores at index 1
      store.removeTodo(t2.id);
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([t1.id, t3.id]);
      const deleteToast = useToastStore.getState().toasts.at(-1);
      expect(deleteToast?.message).toBe('已删除「任务 2」');
      expect(deleteToast?.actionLabel).toBe('撤销');
      deleteToast?.onAction?.();
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([
        t1.id,
        t2.id,
        t3.id,
      ]);

      // Batch clear completed + undo restores both at original positions 0 and 2
      useToastStore.setState({ toasts: [] });
      store.toggleTodo(t1.id);
      store.toggleTodo(t3.id);
      store.clearCompletedTodos();
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([t2.id]);
      const clearToast = useToastStore.getState().toasts.at(-1);
      expect(clearToast?.message).toBe('已清理 2 条已完成待办');
      expect(clearToast?.actionLabel).toBe('撤销');
      clearToast?.onAction?.();
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.id)).toEqual([
        t1.id,
        t2.id,
        t3.id,
      ]);
      expect(useLayoutStore.getState().productivity.todos.map((t) => t.completed)).toEqual([
        true,
        false,
        true,
      ]);
    });

    it('promotes a todo to dailyFocus and optionally starts a Pomodoro focus session', () => {
      const store = useLayoutStore.getState();
      store.setDailyFocus('旧专注');
      store.toggleDailyFocusCompleted();
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

      store.addTodo('完成代码评审');
      const [todo] = useLayoutStore.getState().productivity.todos;

      // Focus-only promotion resets dailyFocusCompleted without starting Pomodoro
      store.promoteTodoToFocus(todo.id);
      expect(useLayoutStore.getState().productivity.dailyFocus).toBe('完成代码评审');
      expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(false);
      expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('idle');

      // Starting Pomodoro switches to focus phase, sets focusLabel, starts timer, and schedules alarm
      store.switchPomodoroPhase('shortBreak', BASE_TIME);
      alarmsCreate.mockClear();
      store.promoteTodoToFocus(todo.id, { startPomodoro: true, nowMs: BASE_TIME });
      const pomodoro = useLayoutStore.getState().productivity.pomodoro;
      expect(pomodoro.phase).toBe('focus');
      expect(pomodoro.status).toBe('running');
      expect(pomodoro.focusLabel).toBe('完成代码评审');
      expect(pomodoro.remainingMs).toBe(25 * 60_000);
      expect(pomodoro.endAt).toBe(BASE_TIME + 25 * 60_000);
      expect(alarmsCreate).toHaveBeenCalledWith(POMODORO_ALARM_NAME, {
        when: BASE_TIME + 25 * 60_000,
      });
    });
  });

  describe('notes', () => {
    it('sets notes text and toggles checklist checkboxes by line index', () => {
      const store = useLayoutStore.getState();

      store.setNotes('会议纪要\n- [ ] 检查存储\n- [x] 核对样式');
      expect(useLayoutStore.getState().productivity.notes).toBe(
        '会议纪要\n- [ ] 检查存储\n- [x] 核对样式',
      );

      store.toggleNoteCheckbox(1);
      expect(useLayoutStore.getState().productivity.notes).toBe(
        '会议纪要\n- [x] 检查存储\n- [x] 核对样式',
      );

      store.toggleNoteCheckbox(2);
      expect(useLayoutStore.getState().productivity.notes).toBe(
        '会议纪要\n- [x] 检查存储\n- [ ] 核对样式',
      );

      // Non-checkbox or out-of-range line leaves notes unchanged
      store.toggleNoteCheckbox(0);
      store.toggleNoteCheckbox(99);
      expect(useLayoutStore.getState().productivity.notes).toBe(
        '会议纪要\n- [x] 检查存储\n- [ ] 核对样式',
      );
    });

    it('appends trimmed lines via appendNote and ignores empty input', () => {
      const store = useLayoutStore.getState();

      store.appendNote('   ');
      expect(useLayoutStore.getState().productivity.notes).toBe('');

      store.appendNote('  第一条便签  ');
      expect(useLayoutStore.getState().productivity.notes).toBe('第一条便签');
      expect(useLayoutStore.getState().productivity.noteItems[0]?.content).toBe('第一条便签');

      store.appendNote('第二条便签');
      expect(useLayoutStore.getState().productivity.notes).toBe('第一条便签\n第二条便签');
      expect(useLayoutStore.getState().productivity.noteItems[0]?.content).toBe(
        '第一条便签\n第二条便签',
      );

      store.setNotes('已有换行\n');
      store.appendNote('第三条便签');
      expect(useLayoutStore.getState().productivity.notes).toBe('已有换行\n第三条便签');
      expect(useLayoutStore.getState().productivity.noteItems[0]?.content).toBe(
        '已有换行\n第三条便签',
      );
    });

    it('creates, updates, switches, toggles checkboxes per noteId, and deletes notes with undo', () => {
      const store = useLayoutStore.getState();

      // Primary note starts as 'default'
      expect(useLayoutStore.getState().productivity.noteItems).toHaveLength(1);
      expect(useLayoutStore.getState().productivity.activeNoteId).toBe('default');

      // Cannot delete the last remaining note
      store.deleteNote('default');
      expect(useLayoutStore.getState().productivity.noteItems).toHaveLength(1);

      // Create two independent notes
      const workId = store.createNote({
        title: '工作清单',
        content: '- [ ] 评审 PR\n- [ ] 发布版本',
        tint: 'sky',
      });
      const studyId = store.createNote();

      const afterCreate = useLayoutStore.getState().productivity;
      expect(afterCreate.noteItems).toHaveLength(3);
      expect(afterCreate.activeNoteId).toBe(studyId);
      expect(afterCreate.noteItems.find((n) => n.id === workId)).toMatchObject({
        title: '工作清单',
        content: '- [ ] 评审 PR\n- [ ] 发布版本',
        tint: 'sky',
      });
      expect(afterCreate.noteItems.find((n) => n.id === studyId)?.title).toBe('便签 3');

      // Update study note independently without affecting default or work notes
      store.updateNote(studyId, {
        title: '阅读列表',
        content: '- [ ] 读完《设计心理学》',
        tint: 'mint',
      });
      store.toggleNoteCheckbox(0, workId);

      const afterEdit = useLayoutStore.getState().productivity;
      expect(afterEdit.notes).toBe('');
      expect(afterEdit.noteItems.find((n) => n.id === workId)?.content).toBe(
        '- [x] 评审 PR\n- [ ] 发布版本',
      );
      expect(afterEdit.noteItems.find((n) => n.id === studyId)).toMatchObject({
        title: '阅读列表',
        content: '- [ ] 读完《设计心理学》',
        tint: 'mint',
      });

      // setActiveNoteId switches to existing note and ignores unknown id
      store.setActiveNoteId(workId);
      expect(useLayoutStore.getState().productivity.activeNoteId).toBe(workId);
      store.setActiveNoteId('non-existent');
      expect(useLayoutStore.getState().productivity.activeNoteId).toBe(workId);

      // deleteNote removes target, updates activeNoteId, and restores via undo toast
      store.deleteNote(workId);
      expect(useLayoutStore.getState().productivity.noteItems.map((n) => n.id)).toEqual([
        'default',
        studyId,
      ]);
      expect(useLayoutStore.getState().productivity.activeNoteId).toBe(studyId);

      const undoToast = useToastStore.getState().toasts.at(-1);
      expect(undoToast?.message).toBe('已删除便签「工作清单」');
      expect(undoToast?.actionLabel).toBe('撤销');
      undoToast?.onAction?.();

      expect(useLayoutStore.getState().productivity.noteItems.map((n) => n.id)).toEqual([
        'default',
        workId,
        studyId,
      ]);
      expect(useLayoutStore.getState().productivity.activeNoteId).toBe(workId);
    });
  });

  describe('pomodoro actions and chrome.alarms sync', () => {
    it('starts from idle, pauses, resumes from paused, and syncs chrome.alarms', () => {
      const store = useLayoutStore.getState();

      store.startPomodoroTimer(BASE_TIME);
      const started = useLayoutStore.getState().productivity.pomodoro;
      expect(started.status).toBe('running');
      expect(started.phase).toBe('focus');
      expect(started.remainingMs).toBe(25 * 60_000);
      expect(started.endAt).toBe(BASE_TIME + 25 * 60_000);
      expect(started.completedDate).toBe('2026-05-15');
      expect(alarmsCreate).toHaveBeenCalledTimes(1);
      expect(alarmsCreate).toHaveBeenCalledWith(POMODORO_ALARM_NAME, {
        when: BASE_TIME + 25 * 60_000,
      });

      // Advance 5 minutes and pause
      const pauseTime = BASE_TIME + 5 * 60_000;
      vi.setSystemTime(pauseTime);
      store.pausePomodoroTimer(pauseTime);

      const paused = useLayoutStore.getState().productivity.pomodoro;
      expect(paused.status).toBe('paused');
      expect(paused.remainingMs).toBe(20 * 60_000);
      expect(paused.endAt).toBeNull();
      expect(alarmsClear).toHaveBeenCalledTimes(1);
      expect(alarmsClear).toHaveBeenCalledWith(POMODORO_ALARM_NAME);

      // Resume from paused uses remainingMs (20m) and schedules new alarm
      const resumeTime = pauseTime + 60_000;
      vi.setSystemTime(resumeTime);
      store.startPomodoroTimer(resumeTime);

      const resumed = useLayoutStore.getState().productivity.pomodoro;
      expect(resumed.status).toBe('running');
      expect(resumed.remainingMs).toBe(20 * 60_000);
      expect(resumed.endAt).toBe(resumeTime + 20 * 60_000);
      expect(alarmsCreate).toHaveBeenCalledTimes(2);
      expect(alarmsCreate).toHaveBeenLastCalledWith(POMODORO_ALARM_NAME, {
        when: resumeTime + 20 * 60_000,
      });
    });

    it('resets timer to full phase duration and clears chrome alarm', () => {
      const store = useLayoutStore.getState();

      store.startPomodoroTimer(BASE_TIME);
      vi.advanceTimersByTime(3 * 60_000);
      store.resetPomodoroTimer(Date.now());

      const resetState = useLayoutStore.getState().productivity.pomodoro;
      expect(resetState.status).toBe('idle');
      expect(resetState.phase).toBe('focus');
      expect(resetState.remainingMs).toBe(25 * 60_000);
      expect(resetState.endAt).toBeNull();
      expect(alarmsClear).toHaveBeenCalledWith(POMODORO_ALARM_NAME);
    });

    it('switches phases to shortBreak, longBreak, and focus while clearing alarm', () => {
      const store = useLayoutStore.getState();

      store.startPomodoroTimer(BASE_TIME);
      alarmsClear.mockClear();

      store.switchPomodoroPhase('shortBreak', BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'shortBreak',
        status: 'idle',
        remainingMs: 5 * 60_000,
        endAt: null,
      });
      expect(alarmsClear).toHaveBeenCalledTimes(1);
      expect(alarmsClear).toHaveBeenLastCalledWith(POMODORO_ALARM_NAME);

      store.switchPomodoroPhase('longBreak', BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'longBreak',
        status: 'idle',
        remainingMs: 15 * 60_000,
        endAt: null,
      });
      expect(alarmsClear).toHaveBeenCalledTimes(2);

      store.switchPomodoroPhase('focus', BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'focus',
        status: 'idle',
        remainingMs: 25 * 60_000,
        endAt: null,
      });
      expect(alarmsClear).toHaveBeenCalledTimes(3);
    });

    it('skips phases, tracks completedToday and longBreak cycle, and clears alarm', () => {
      const store = useLayoutStore.getState();

      // Cycle 1: focus -> shortBreak
      store.startPomodoroTimer(BASE_TIME);
      expect(store.skipPomodoroPhase(BASE_TIME)).toBe('focus');
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'shortBreak',
        status: 'idle',
        remainingMs: 5 * 60_000,
        endAt: null,
        completedToday: 1,
        completedDate: '2026-05-15',
        cycleCount: 1,
      });
      expect(alarmsClear).toHaveBeenCalledWith(POMODORO_ALARM_NAME);

      // shortBreak -> focus (does not increment completedToday)
      expect(store.skipPomodoroPhase(BASE_TIME)).toBe('shortBreak');
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'focus',
        status: 'idle',
        remainingMs: 25 * 60_000,
        completedToday: 1,
        cycleCount: 1,
      });

      // Advance to 4th focus completion -> transitions to longBreak and resets cycleCount to 0
      useLayoutStore.setState((state) => ({
        productivity: {
          ...state.productivity,
          pomodoro: {
            ...state.productivity.pomodoro,
            phase: 'focus',
            cycleCount: 3,
            completedToday: 3,
            completedDate: '2026-05-15',
          },
        },
      }));

      expect(store.skipPomodoroPhase(BASE_TIME)).toBe('focus');
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'longBreak',
        status: 'idle',
        remainingMs: 15 * 60_000,
        completedToday: 4,
        cycleCount: 0,
      });

      // longBreak -> focus
      expect(store.skipPomodoroPhase(BASE_TIME)).toBe('longBreak');
      expect(useLayoutStore.getState().productivity.pomodoro.phase).toBe('focus');
    });

    it('updates pomodoro focus label without disturbing timer state', () => {
      const store = useLayoutStore.getState();

      store.setPomodoroFocusLabel('阅读技术文档');
      expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('阅读技术文档');

      store.setPomodoroFocusLabel('');
      expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('');
    });

    it('inherits dailyFocus when starting a focus timer with a blank focusLabel, while preserving explicit labels', () => {
      const store = useLayoutStore.getState();

      store.setDailyFocus('  完成接口联调  ');
      store.startPomodoroTimer(BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('完成接口联调');

      // Explicit custom focusLabel is not overwritten
      store.resetPomodoroTimer(BASE_TIME);
      store.setPomodoroFocusLabel('编写文档');
      store.startPomodoroTimer(BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('编写文档');

      // Short/long break does not overwrite blank focusLabel
      store.setPomodoroFocusLabel('');
      store.switchPomodoroPhase('shortBreak', BASE_TIME);
      store.startPomodoroTimer(BASE_TIME);
      expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('');
    });

    it('reconciles expired running timer, clears alarm, and rolls over daily count on new day', () => {
      const store = useLayoutStore.getState();

      // Fresh idle state with no completedDate does not mutate or clear alarms
      const beforeIdle = useLayoutStore.getState().productivity.pomodoro;
      expect(store.reconcilePomodoroTimer(BASE_TIME)).toBeNull();
      expect(useLayoutStore.getState().productivity.pomodoro).toBe(beforeIdle);
      expect(alarmsClear).not.toHaveBeenCalled();

      // Start focus timer; before expiration reconcile returns null and keeps running
      store.startPomodoroTimer(BASE_TIME);
      const midTime = BASE_TIME + 10 * 60_000;
      vi.setSystemTime(midTime);
      expect(store.reconcilePomodoroTimer(midTime)).toBeNull();
      expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
      expect(alarmsClear).not.toHaveBeenCalled();

      // At/after endAt reconcile completes focus phase and clears alarm
      const endTime = BASE_TIME + 25 * 60_000;
      vi.setSystemTime(endTime);
      expect(store.reconcilePomodoroTimer(endTime)).toBe('focus');
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'shortBreak',
        status: 'idle',
        remainingMs: 5 * 60_000,
        endAt: null,
        completedToday: 1,
        completedDate: '2026-05-15',
        cycleCount: 1,
      });
      expect(alarmsClear).toHaveBeenCalledTimes(1);
      expect(alarmsClear).toHaveBeenCalledWith(POMODORO_ALARM_NAME);

      // Next day rollover resets completedToday to 0 without clearing alarms again
      const nextDay = new Date(2026, 4, 16, 8, 0, 0).getTime();
      vi.setSystemTime(nextDay);
      expect(store.reconcilePomodoroTimer(nextDay)).toBeNull();
      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        completedToday: 0,
        completedDate: '2026-05-16',
      });
      expect(alarmsClear).toHaveBeenCalledTimes(1);
    });
  });

  describe('habits', () => {
    it('adds, toggles check-ins, renames, and removes habits with sanitization', () => {
      const store = useLayoutStore.getState();

      // Ignores empty / whitespace-only habit names
      store.addHabit('');
      store.addHabit('   \t  ');
      expect(useLayoutStore.getState().productivity.habits).toEqual([]);

      store.addHabit('  喝水  ', '💧');
      store.addHabit('阅读');
      const habits = useLayoutStore.getState().productivity.habits;
      expect(habits).toHaveLength(2);
      expect(habits[0]).toMatchObject({
        name: '喝水',
        icon: '💧',
        checkIns: [],
      });
      expect(habits[1]).toMatchObject({
        name: '阅读',
        icon: '✨',
        checkIns: [],
      });

      // Toggle default (today: 2026-05-15) and explicit past dates; check sorting & invalid-date guard
      const firstId = habits[0].id;
      store.toggleHabitCheckIn(firstId);
      store.toggleHabitCheckIn(firstId, '2026-05-13');
      store.toggleHabitCheckIn(firstId, '2026-05-14');
      store.toggleHabitCheckIn(firstId, '2026-02-30'); // invalid, ignored
      expect(useLayoutStore.getState().productivity.habits[0].checkIns).toEqual([
        '2026-05-13',
        '2026-05-14',
        '2026-05-15',
      ]);

      // Toggling again removes the date key
      store.toggleHabitCheckIn(firstId, '2026-05-15');
      expect(useLayoutStore.getState().productivity.habits[0].checkIns).toEqual([
        '2026-05-13',
        '2026-05-14',
      ]);

      // Rename ignores blank strings and updates valid names/icons
      store.renameHabit(firstId, '   ');
      expect(useLayoutStore.getState().productivity.habits[0].name).toBe('喝水');
      store.renameHabit(firstId, '  多喝温水  ', '🥤');
      expect(useLayoutStore.getState().productivity.habits[0]).toMatchObject({
        name: '多喝温水',
        icon: '🥤',
      });

      // Remove deletes the target habit
      store.removeHabit(firstId);
      expect(useLayoutStore.getState().productivity.habits).toHaveLength(1);
      expect(useLayoutStore.getState().productivity.habits[0].name).toBe('阅读');
    });
  });
});
