import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { useLayoutStore } from '../../store/layoutStore';
import {
  MAX_COUNTDOWN_EVENTS,
  type AccentColorId,
  type CountdownEvent,
  type CountdownEventMode,
} from '../../store/migrations';
import { Z_INDEX, useOverlayEscape } from '../../utils/overlayGuard';
import {
  COUNTDOWN_ACCENT_LIST,
  COUNTDOWN_EMOJI_PRESETS,
  formatDisplayDate,
  formatLocalDate,
} from './countdownCalc';

const EMPTY_EVENTS: CountdownEvent[] = [];

function defaultTargetDate(): string {
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  return formatLocalDate(nextWeek);
}

interface FormState {
  editingId: string | null;
  title: string;
  targetDate: string;
  mode: CountdownEventMode;
  repeatYearly: boolean;
  emoji: string;
  accentColor: AccentColorId;
}

function createInitialForm(events: CountdownEvent[], initialEventId?: string): FormState {
  const target = initialEventId ? events.find((e) => e.id === initialEventId) : undefined;
  if (target) {
    return {
      editingId: target.id,
      title: target.title,
      targetDate: target.targetDate,
      mode: target.mode,
      repeatYearly: target.repeatYearly,
      emoji: target.emoji,
      accentColor: target.accentColor,
    };
  }
  return {
    editingId: null,
    title: '',
    targetDate: defaultTargetDate(),
    mode: 'countdown',
    repeatYearly: false,
    emoji: '🎯',
    accentColor: 'indigo',
  };
}

export function CountdownEditorModal() {
  const editingTarget = useLayoutStore((state) => state.editingCountdownTarget);
  const setEditingCountdownTarget = useLayoutStore((state) => state.setEditingCountdownTarget);
  const editItem = useLayoutStore((state) => state.editItem);

  const widgetId = editingTarget?.widgetId ?? null;
  const events = useLayoutStore((state) => {
    if (!widgetId) return EMPTY_EVENTS;
    for (const page of state.pages) {
      const item = page.find((entry) => entry.i === widgetId);
      if (item) {
        return Array.isArray(item.data?.countdownEvents)
          ? item.data.countdownEvents
          : EMPTY_EVENTS;
      }
    }
    return EMPTY_EVENTS;
  });

  const handleClose = () => {
    setEditingCountdownTarget(null);
  };

  useOverlayEscape('countdown-editor-modal', Boolean(editingTarget), handleClose);

  const initialForm = useMemo(
    () => createInitialForm(events, editingTarget?.eventId),
    // Initialize form whenever the modal opens for a different widget/event target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [widgetId, editingTarget?.eventId],
  );

  const [form, setForm] = useState<FormState>(initialForm);
  const [error, setError] = useState<string | null>(null);

  if (!editingTarget || !widgetId) return null;

  const isEditingExisting = form.editingId !== null;
  const atCapacity = events.length >= MAX_COUNTDOWN_EVENTS && !isEditingExisting;

  const saveEvents = (nextEvents: CountdownEvent[]) => {
    editItem(widgetId, { countdownEvents: nextEvents });
  };

  const resetToNew = () => {
    setForm({
      editingId: null,
      title: '',
      targetDate: defaultTargetDate(),
      mode: 'countdown',
      repeatYearly: false,
      emoji: '🎯',
      accentColor: 'indigo',
    });
    setError(null);
  };

  const selectEventForEdit = (ev: CountdownEvent) => {
    setForm({
      editingId: ev.id,
      title: ev.title,
      targetDate: ev.targetDate,
      mode: ev.mode,
      repeatYearly: ev.repeatYearly,
      emoji: ev.emoji,
      accentColor: ev.accentColor,
    });
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      setError('请输入日程名称');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.targetDate)) {
      setError('请选择有效日期');
      return;
    }

    if (form.editingId) {
      const nextEvents = events.map((ev) =>
        ev.id === form.editingId
          ? {
              ...ev,
              title: trimmedTitle.slice(0, 40),
              targetDate: form.targetDate,
              mode: form.mode,
              repeatYearly: form.repeatYearly,
              emoji: form.emoji || '📅',
              accentColor: form.accentColor,
            }
          : ev,
      );
      saveEvents(nextEvents);
      handleClose();
      return;
    }

    if (events.length >= MAX_COUNTDOWN_EVENTS) {
      setError(`最多添加 ${MAX_COUNTDOWN_EVENTS} 条日程`);
      return;
    }

    const newEvent: CountdownEvent = {
      id: `cd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmedTitle.slice(0, 40),
      targetDate: form.targetDate,
      mode: form.mode,
      repeatYearly: form.repeatYearly,
      emoji: form.emoji || '📅',
      accentColor: form.accentColor,
      createdAt: formatLocalDate(new Date()),
    };
    saveEvents([...events, newEvent]);
    handleClose();
  };

  const handleDeleteEvent = (eventId: string) => {
    const nextEvents = events.filter((ev) => ev.id !== eventId);
    saveEvents(nextEvents);
    if (form.editingId === eventId) {
      resetToNew();
    }
  };

  const handleMoveEvent = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= events.length) return;
    const nextEvents = [...events];
    const [moved] = nextEvents.splice(index, 1);
    nextEvents.splice(targetIndex, 0, moved);
    saveEvents(nextEvents);
  };

  return (
    <div
      data-testid="countdown-editor-backdrop"
      onClick={handleClose}
      style={{ zIndex: Z_INDEX.modal }}
      className="fixed inset-0 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditingExisting ? '编辑日程' : '添加日程'}
        data-testid="countdown-editor-modal"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-700/80 dark:bg-zinc-900/95"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {isEditingExisting ? '编辑日程' : '添加日程'}
            </h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium tabular-nums text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              {events.length}/{MAX_COUNTDOWN_EVENTS}
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭"
            onClick={handleClose}
            className="rounded-full p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Existing Events List */}
          {events.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  已保存日程（首条用于 2×2 单日卡片）
                </span>
                <button
                  type="button"
                  data-testid="countdown-new-event-btn"
                  disabled={events.length >= MAX_COUNTDOWN_EVENTS}
                  onClick={resetToNew}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                >
                  <Plus size={13} />
                  <span>添加日程</span>
                </button>
              </div>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
                {events.map((ev, index) => {
                  const selected = form.editingId === ev.id;
                  return (
                    <div
                      key={ev.id}
                      data-testid="countdown-editor-list-item"
                      className={clsx(
                        'flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition-colors',
                        selected
                          ? 'border-indigo-500/60 bg-indigo-50/70 dark:border-indigo-400/50 dark:bg-indigo-500/15'
                          : 'border-zinc-200/70 bg-zinc-50/70 hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-800/50 dark:hover:bg-zinc-800',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectEventForEdit(ev)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="shrink-0 text-sm">{ev.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                            {ev.title}
                          </div>
                          <div className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            {formatDisplayDate(ev.targetDate)} ·{' '}
                            {ev.mode === 'anniversary' ? '纪念日' : '倒数日'}
                            {ev.repeatYearly ? ' · 每年重复' : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          aria-label="上移"
                          disabled={index === 0}
                          onClick={() => handleMoveEvent(index, -1)}
                          className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="下移"
                          disabled={index === events.length - 1}
                          onClick={() => handleMoveEvent(index, 1)}
                          className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="删除"
                          data-testid={`countdown-delete-${ev.id}`}
                          onClick={() => handleDeleteEvent(ev.id)}
                          className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-red-500/15 hover:text-red-500"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Event Form */}
          <form id="countdown-editor-form" onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="countdown-title-input"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-300"
              >
                日程名称
              </label>
              <input
                id="countdown-title-input"
                data-testid="countdown-title-input"
                type="text"
                maxLength={40}
                value={form.title}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, title: e.target.value }));
                  if (error) setError(null);
                }}
                placeholder="例如：期末考试、结婚纪念日"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="countdown-date-input"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-300"
                >
                  目标日期
                </label>
                <input
                  id="countdown-date-input"
                  data-testid="countdown-date-input"
                  type="date"
                  value={form.targetDate}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, targetDate: e.target.value }));
                    if (error) setError(null);
                  }}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  模式
                </span>
                <div className="grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-700 dark:bg-zinc-800">
                  <button
                    type="button"
                    data-testid="countdown-mode-countdown"
                    onClick={() => setForm((prev) => ({ ...prev, mode: 'countdown' }))}
                    className={clsx(
                      'rounded-lg py-1.5 text-xs font-medium transition-all',
                      form.mode === 'countdown'
                        ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200',
                    )}
                  >
                    倒数日
                  </button>
                  <button
                    type="button"
                    data-testid="countdown-mode-anniversary"
                    onClick={() => setForm((prev) => ({ ...prev, mode: 'anniversary' }))}
                    className={clsx(
                      'rounded-lg py-1.5 text-xs font-medium transition-all',
                      form.mode === 'anniversary'
                        ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200',
                    )}
                  >
                    纪念日
                  </button>
                </div>
              </div>
            </div>

            {/* Repeat Yearly */}
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-800/50">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">每年重复</span>
              <input
                type="checkbox"
                data-testid="countdown-repeat-toggle"
                checked={form.repeatYearly}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, repeatYearly: e.target.checked }))
                }
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
              />
            </label>

            {/* Emoji Picker */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                图标
              </span>
              <div className="flex flex-wrap gap-1.5">
                {COUNTDOWN_EMOJI_PRESETS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    data-testid={`countdown-emoji-${emoji}`}
                    onClick={() => setForm((prev) => ({ ...prev, emoji }))}
                    className={clsx(
                      'flex h-8 w-8 items-center justify-center rounded-lg border text-base transition-all',
                      form.emoji === emoji
                        ? 'border-indigo-500 bg-indigo-50 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/20'
                        : 'border-zinc-200/80 bg-white hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700',
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Accent Color Picker */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                强调色
              </span>
              <div className="flex items-center gap-2.5">
                {COUNTDOWN_ACCENT_LIST.map((accent) => (
                  <button
                    key={accent.id}
                    type="button"
                    aria-label={accent.name}
                    title={accent.name}
                    data-testid={`countdown-accent-${accent.id}`}
                    onClick={() => setForm((prev) => ({ ...prev, accentColor: accent.id }))}
                    className={clsx(
                      'h-6 w-6 rounded-full transition-transform hover:scale-110',
                      accent.swatch,
                      form.accentColor === accent.id &&
                        `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 ${accent.ring}`,
                    )}
                  />
                ))}
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-red-500">
                {error}
              </p>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-800/40">
          <div>
            {isEditingExisting && form.editingId && (
              <button
                type="button"
                data-testid="countdown-delete-current-btn"
                onClick={() => handleDeleteEvent(form.editingId!)}
                className="rounded-xl px-3 py-2 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/10"
              >
                删除
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl bg-zinc-200/70 px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-300/70 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-600"
            >
              取消
            </button>
            <button
              type="submit"
              form="countdown-editor-form"
              data-testid="countdown-save-btn"
              disabled={atCapacity}
              className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
