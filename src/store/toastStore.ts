import { create } from 'zustand';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastOptions {
  tone?: ToastItem['tone'];
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastState {
  toasts: ToastItem[];
  push: (message: string, options?: ToastOptions | ToastItem['tone']) => number;
  remove: (id: number) => void;
}

const MAX_TOASTS = 3;
const TOAST_MS = 3000;
const ACTION_TOAST_MS = 6000;

let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function clearToastTimer(id: number) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    globalThis.clearTimeout(timer);
    timers.delete(id);
  }
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (message, options = {}) => {
    const normalized: ToastOptions =
      typeof options === 'string' ? { tone: options } : options;
    const tone = normalized.tone ?? 'info';
    const hasAction = Boolean(normalized.actionLabel && normalized.onAction);
    const durationMs = normalized.durationMs ?? (hasAction ? ACTION_TOAST_MS : TOAST_MS);
    const id = nextId++;

    const nextToast: ToastItem = {
      id,
      message,
      tone,
      ...(hasAction
        ? { actionLabel: normalized.actionLabel, onAction: normalized.onAction }
        : {}),
    };

    set((state) => {
      const combined = [...state.toasts, nextToast];
      const evicted = combined.slice(0, Math.max(0, combined.length - MAX_TOASTS));
      evicted.forEach((item) => clearToastTimer(item.id));
      return { toasts: combined.slice(-MAX_TOASTS) };
    });

    const timer = globalThis.setTimeout(() => {
      timers.delete(id);
      get().remove(id);
    }, durationMs);
    timers.set(id, timer);

    return id;
  },
  remove: (id) => {
    clearToastTimer(id);
    set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
  },
}));

export const toast = (message: string, options: ToastOptions = {}) =>
  useToastStore.getState().push(message, options);
